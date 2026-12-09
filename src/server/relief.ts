import { scoreDamage, type DamageInput } from "../domain/damage";
import { checkIdentity, householdById, HOUSEHOLDS, isElderly, type Household } from "../domain/households";
import { RAINFALL_SOURCE } from "../domain/rainfall";
import { allocate, keyShouldOpen, programmeById, PROGRAMMES, type Programme, type ProgrammeId } from "../domain/rules";
import { shopQrPayload, SHOPS } from "../domain/shops";
import type { AppState, AuditView, EscrowStatus, EscrowView, PaymentView, ProgrammeTotals } from "../domain/state";
import { asset, issuedAmount } from "../ledger/asset";
import {
  accountIsGone,
  addressFromEnv,
  getClient,
  ledgerTime,
  memos,
  submit,
  wallClockRippleTime,
  walletFromEnv,
} from "../ledger/client";
import { newConditionKey } from "../ledger/condition";
import { CREDENTIAL_LABEL, CREDENTIAL_TYPE, escrowExists, readCredential } from "../ledger/credentials";
import { audit, currentDrill, db, nowIso, plain } from "./db";
import { env } from "./env";
import { ReliefError, type Params } from "./errors";

const CREDENTIAL_LIFETIME_SECONDS = 30 * 24 * 60 * 60;
const CHAIN_TTL_MS = 10_000;

export interface Notice {
  code: string;
  params?: Params;
}

interface EscrowRow {
  id: number;
  drill_id: number;
  programme_id: ProgrammeId;
  household_id: string;
  amount: number;
  owner: string;
  destination: string;
  offer_sequence: number | null;
  finish_after: number | null;
  cancel_after: number;
  create_hash: string | null;
  status: "escrowed" | "claimed" | "cancelled" | "failed";
  error: string | null;
  finish_hash: string | null;
  finished_ledger_time: number | null;
  cancel_hash: string | null;
  donor_before: string | null;
  donor_after: string | null;
}

interface KeyRow {
  programme_id: ProgrammeId;
  condition: string;
  fulfillment: string;
  released_score: number | null;
  release_hash: string | null;
  released_at: string | null;
}

export interface CredentialRow {
  household_id: string;
  subject: string;
  ledger_index: string;
  create_hash: string | null;
  accept_hash: string | null;
  verified_at: string;
}

interface AssessmentRow {
  id: number;
  flood_extent_pct: number;
  river_gauge_m: number;
  rainfall_mm: number;
  rainfall_live: number;
  report_count: number;
  score: number;
  publish_hash: string | null;
  ledger_time: number;
  created_at: string;
}

interface ChainCache {
  ledgerNow: number;
  measuredAt: number;
  offsets: number[];
  balances: Record<string, string>;
  error: string | null;
}

const globals = globalThis as {
  reliefflowChain?: ChainCache;
  reliefflowChainLoading?: Promise<void>;
  reliefflowQueue?: Promise<unknown>;
  reliefflowKeeper?: ReturnType<typeof setInterval>;
  reliefflowKeeperBusy?: boolean;
};

/** Ledger-writing actions run one at a time, so account sequences never collide. */
export function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = (globals.reliefflowQueue ?? Promise.resolve()).then(task, task);
  globals.reliefflowQueue = run.catch(() => undefined);
  return run;
}

export function configured(): boolean {
  return [
    "XRPL_ISSUER_SEED",
    "XRPL_GOVERNMENT_SEED",
    "XRPL_ORACLE_SEED",
    "XRPL_KEEPER_SEED",
    ...PROGRAMMES.map((programme) => programme.seedEnv),
    ...HOUSEHOLDS.map((household) => household.seedEnv),
  ].every((name) => Boolean(env(name)));
}

/** Shop wallets come from npm run setup:shelter, so a deployment made before Shelter Pay can still run the drill. */
export function shelterReady(): boolean {
  return SHOPS.every((shop) => Boolean(env(shop.seedEnv)));
}

export function requireConfigured(): void {
  if (!configured()) {
    throw new ReliefError("config.missing", { name: ".env.local" }, 503);
  }
}

function errorText(error: unknown): string {
  if (error instanceof ReliefError) {
    return error.code;
  }
  return error instanceof Error ? error.message : String(error);
}

export function credentials(): Map<string, CredentialRow> {
  const rows = db().prepare("SELECT * FROM credentials").all() as unknown as CredentialRow[];
  return new Map(rows.map((row) => [row.household_id, row]));
}

function escrowRows(drill = currentDrill()): EscrowRow[] {
  return db().prepare("SELECT * FROM escrows WHERE drill_id = ? ORDER BY id").all(drill) as unknown as EscrowRow[];
}

function keyRows(drill = currentDrill()): Map<string, KeyRow> {
  const rows = db().prepare("SELECT * FROM programme_keys WHERE drill_id = ?").all(drill) as unknown as KeyRow[];
  return new Map(rows.map((row) => [row.programme_id, row]));
}

function latestAssessment(): AssessmentRow | null {
  const row = db()
    .prepare("SELECT * FROM assessments WHERE drill_id = ? ORDER BY id DESC LIMIT 1")
    .get(currentDrill()) as unknown as AssessmentRow | undefined;
  return row ?? null;
}

export async function tokenBalance(address: string): Promise<string> {
  const current = asset();
  if (!current.issuer) {
    return "0";
  }
  const client = await getClient();
  const response = await client.request({
    command: "account_lines",
    account: address,
    peer: current.issuer,
    ledger_index: "validated",
  });
  const line = response.result.lines.find((entry) => entry.currency === current.currency);
  return line?.balance ?? "0";
}

function trackedAccounts(): string[] {
  return [
    ...PROGRAMMES.map((programme) => addressFromEnv(programme.seedEnv)),
    ...HOUSEHOLDS.map((household) => addressFromEnv(household.seedEnv)),
    ...SHOPS.map((shop) => addressFromEnv(shop.seedEnv)),
  ].filter((address): address is string => Boolean(address));
}

export async function loadChain(): Promise<void> {
  if (!globals.reliefflowChainLoading) {
    globals.reliefflowChainLoading = (async () => {
      try {
        const client = await getClient();
        const now = await ledgerTime(client);
        const accounts = trackedAccounts();
        const values = await Promise.all(accounts.map((address) => tokenBalance(address)));
        const offsets = [...(globals.reliefflowChain?.offsets ?? []), now - wallClockRippleTime()].slice(-12);
        globals.reliefflowChain = {
          ledgerNow: now,
          measuredAt: Date.now(),
          offsets,
          balances: Object.fromEntries(accounts.map((address, index) => [address, values[index]])),
          error: null,
        };
      } catch (error) {
        globals.reliefflowChain = {
          ledgerNow: globals.reliefflowChain?.ledgerNow ?? wallClockRippleTime(),
          measuredAt: globals.reliefflowChain?.measuredAt ?? Date.now(),
          offsets: globals.reliefflowChain?.offsets ?? [],
          balances: globals.reliefflowChain?.balances ?? {},
          error: accountIsGone(error) ? "config.accountGone" : errorText(error),
        };
      }
    })().finally(() => {
      globals.reliefflowChainLoading = undefined;
    });
  }
  return globals.reliefflowChainLoading;
}

/**
 * Validated close times are rounded to about 10 seconds and lag the wall clock, so a single read jumps.
 * The largest recent ledger-minus-wall-clock offset gives a steady clock for countdowns.
 */
function estimatedLedgerNow(): number {
  const offsets = globals.reliefflowChain?.offsets ?? [];
  return wallClockRippleTime() + (offsets.length ? Math.max(...offsets) : -5);
}

function escrowStatus(row: EscrowRow, key: KeyRow | undefined, now: number): EscrowStatus {
  if (row.status === "claimed") {
    return "paid";
  }
  if (row.status === "cancelled") {
    return "returned";
  }
  if (row.status === "failed") {
    return "failed";
  }
  if (now >= row.cancel_after) {
    return "expired";
  }
  if (!key?.release_hash) {
    return "waiting-key";
  }
  if (row.finish_after !== null && now <= row.finish_after) {
    return "opens-later";
  }
  return "claimable";
}

function emptyTotals(): ProgrammeTotals {
  return { allocated: 0, paid: 0, locked: 0, expired: 0, returned: 0 };
}

export async function getState(options: { fresh?: boolean } = {}): Promise<AppState> {
  const ready = configured();
  if (ready) {
    const stale = !globals.reliefflowChain || Date.now() - globals.reliefflowChain.measuredAt > CHAIN_TTL_MS;
    if (options.fresh || !globals.reliefflowChain) {
      await loadChain();
    } else if (stale) {
      void loadChain();
    }
  }
  const cache = globals.reliefflowChain;
  const now = estimatedLedgerNow();
  const creds = credentials();
  const keys = keyRows();
  const rows = escrowRows();
  const assessment = latestAssessment();
  const balance = (address: string | null) => (address && cache ? (cache.balances[address] ?? null) : null);

  const escrows: EscrowView[] = rows.map((row) => {
    const key = keys.get(row.programme_id);
    return {
      id: row.id,
      programmeId: row.programme_id,
      householdId: row.household_id,
      amount: row.amount,
      owner: row.owner,
      destination: row.destination,
      finishAfter: row.finish_after,
      cancelAfter: row.cancel_after,
      status: escrowStatus(row, key, now),
      keyReleased: Boolean(key?.release_hash),
      createHash: row.create_hash,
      finishHash: row.finish_hash,
      cancelHash: row.cancel_hash,
      finishedLedgerTime: row.finished_ledger_time,
      donorBefore: row.donor_before,
      donorAfter: row.donor_after,
      error: row.error,
    };
  });

  const programmes = PROGRAMMES.map((programme) => {
    const wallet = addressFromEnv(programme.seedEnv);
    const key = keys.get(programme.id);
    const totals = escrows
      .filter((escrow) => escrow.programmeId === programme.id && escrow.status !== "failed")
      .reduce((sum, escrow) => {
        sum.allocated += escrow.amount;
        if (escrow.status === "paid") sum.paid += escrow.amount;
        else if (escrow.status === "returned") sum.returned += escrow.amount;
        else if (escrow.status === "expired") sum.expired += escrow.amount;
        else sum.locked += escrow.amount;
        return sum;
      }, emptyTotals());
    return {
      id: programme.id,
      donor: programme.donor,
      name: programme.name,
      minScore: programme.minScore,
      claimDelaySeconds: programme.claimDelaySeconds,
      windowSeconds: programme.windowSeconds,
      wallet,
      balance: balance(wallet),
      key: {
        condition: key?.condition ?? null,
        released: Boolean(key?.release_hash),
        releasedScore: key?.released_score ?? null,
        releaseHash: key?.release_hash ?? null,
      },
      totals,
    };
  });

  const households = HOUSEHOLDS.map((household) => {
    const wallet = addressFromEnv(household.seedEnv);
    const credential = creds.get(household.id);
    return {
      id: household.id,
      name: household.name,
      address: household.address,
      zone: household.zone,
      age: household.age,
      elderly: isElderly(household),
      severity: household.severity,
      wallet,
      balance: balance(wallet),
      credential: credential
        ? {
            index: credential.ledger_index,
            createHash: credential.create_hash,
            acceptHash: credential.accept_hash,
            verifiedAt: credential.verified_at,
          }
        : null,
      allocations: PROGRAMMES.map((programme) => {
        const allocation = allocate(programme, household, Boolean(credential));
        return { programmeId: programme.id, amount: allocation.amount, reason: allocation.reason };
      }),
    };
  });

  const shops = SHOPS.map((shop) => {
    const wallet = addressFromEnv(shop.seedEnv);
    return {
      id: shop.id,
      name: shop.name,
      place: shop.place,
      qr: shopQrPayload(shop.id),
      items: shop.items,
      wallet,
      balance: balance(wallet),
    };
  });

  const payments = db()
    .prepare(
      `SELECT id, household_id AS householdId, shop_id AS shopId, amount, hash, status, error, payer_after AS payerAfter,
         created_at AS createdAt
       FROM payments WHERE drill_id = ? ORDER BY id DESC LIMIT 40`,
    )
    .all(currentDrill()) as unknown as PaymentView[];

  const auditRows = db()
    .prepare("SELECT id, at, kind, data, hash FROM audit WHERE drill_id = ? ORDER BY id DESC LIMIT 80")
    .all(currentDrill()) as unknown as Array<Omit<AuditView, "data"> & { data: string }>;
  const earlier = db()
    .prepare("SELECT COUNT(*) AS count FROM escrows WHERE drill_id < ? AND status = 'escrowed'")
    .get(currentDrill()) as { count: number };
  const current = asset();

  return plain<AppState>({
    configured: ready,
    asset: { kind: current.kind, code: current.code, label: current.label, issuer: current.issuer },
    accounts: {
      government: addressFromEnv("XRPL_GOVERNMENT_SEED"),
      oracle: addressFromEnv("XRPL_ORACLE_SEED"),
      keeper: addressFromEnv("XRPL_KEEPER_SEED"),
    },
    credentialType: CREDENTIAL_LABEL,
    ledgerNow: now,
    serverNowMs: Date.now(),
    households,
    programmes,
    escrows,
    shelterReady: shelterReady(),
    shops,
    payments,
    assessment: assessment
      ? {
          score: assessment.score,
          factors: scoreDamage({
            floodExtentPct: assessment.flood_extent_pct,
            riverGaugeM: assessment.river_gauge_m,
            rainfallMm: assessment.rainfall_mm,
            reportCount: assessment.report_count,
          }).factors,
          input: {
            floodExtentPct: assessment.flood_extent_pct,
            riverGaugeM: assessment.river_gauge_m,
            rainfallMm: assessment.rainfall_mm,
            reportCount: assessment.report_count,
          },
          rainfallLive: assessment.rainfall_live === 1,
          publishHash: assessment.publish_hash,
          ledgerTime: assessment.ledger_time,
          createdAt: assessment.created_at,
        }
      : null,
    rainfallSource: RAINFALL_SOURCE,
    audit: auditRows.map((row) => ({ ...row, data: JSON.parse(row.data) as AuditView["data"] })),
    earlierLocked: Number(earlier.count),
    chainError: cache?.error ?? null,
  });
}

interface PendingCredential {
  household: Household;
  createHash: string | null;
}

/** Government side. Every create comes from one account, so these run one at a time. */
async function createCredential(household: Household): Promise<PendingCredential | "already"> {
  const existing = credentials().get(household.id);
  const client = await getClient();
  const government = walletFromEnv("XRPL_GOVERNMENT_SEED");
  const subject = walletFromEnv(household.seedEnv);
  const onLedger = await readCredential(client, subject.address, government.address);
  if (existing && onLedger?.accepted) {
    return "already";
  }
  let createHash: string | null = existing?.create_hash ?? null;
  if (!onLedger) {
    const created = await submit(client, government, {
      TransactionType: "CredentialCreate",
      Account: government.address,
      Subject: subject.address,
      CredentialType: CREDENTIAL_TYPE,
      Expiration: (await ledgerTime(client)) + CREDENTIAL_LIFETIME_SECONDS,
    });
    if (created.engine !== "tesSUCCESS") {
      throw new ReliefError("ledger.rejected", { engine: created.engine, step: "CredentialCreate" }, 502);
    }
    createHash = created.hash;
  }
  return { household, createHash };
}

/** Household side. Each household signs its own accept, so these can run together. */
async function acceptCredential({ household, createHash }: PendingCredential): Promise<void> {
  const existing = credentials().get(household.id);
  const client = await getClient();
  const government = walletFromEnv("XRPL_GOVERNMENT_SEED");
  const subject = walletFromEnv(household.seedEnv);
  let acceptHash: string | null = existing?.accept_hash ?? null;
  let onLedger = await readCredential(client, subject.address, government.address);
  if (onLedger && !onLedger.accepted) {
    const accepted = await submit(client, subject, {
      TransactionType: "CredentialAccept",
      Account: subject.address,
      Issuer: government.address,
      CredentialType: CREDENTIAL_TYPE,
    });
    if (accepted.engine !== "tesSUCCESS") {
      throw new ReliefError("ledger.rejected", { engine: accepted.engine, step: "CredentialAccept" }, 502);
    }
    acceptHash = accepted.hash;
    onLedger = await readCredential(client, subject.address, government.address);
  }
  if (!onLedger?.accepted) {
    throw new ReliefError("ledger.rejected", { engine: "credential not accepted", step: "CredentialAccept" }, 502);
  }
  db()
    .prepare(
      `INSERT OR REPLACE INTO credentials (household_id, subject, ledger_index, create_hash, accept_hash, verified_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(household.id, subject.address, onLedger.index, createHash, acceptHash, nowIso());
  audit("credential-issued", { household: household.id, credential: onLedger.index }, acceptHash ?? createHash);
}

async function issueCredential(household: Household): Promise<"issued" | "already"> {
  const pending = await createCredential(household);
  if (pending === "already") {
    return "already";
  }
  await acceptCredential(pending);
  return "issued";
}

export function verifyHousehold(householdId: string, digitalId: string): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    const check = checkIdentity(householdId, digitalId);
    if (!check.ok) {
      audit(check.reason === "out-of-zone" ? "credential-refused" : "identity-failed", {
        household: householdId,
        reason: check.reason,
        presented: digitalId.trim().slice(0, 24),
        other: check.other ?? null,
      });
      throw new ReliefError(`identity.${check.reason}`, { household: householdId, other: check.other ?? "" });
    }
    const household = householdById(householdId)!;
    const result = await issueCredential(household);
    await loadChain();
    return { code: result === "already" ? "identity.already" : "identity.verified", params: { household: householdId } };
  });
}

export function verifyAll(): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    const pending: PendingCredential[] = [];
    for (const household of HOUSEHOLDS) {
      const check = checkIdentity(household.id, household.digitalId);
      if (!check.ok) {
        audit("credential-refused", { household: household.id, reason: check.reason, presented: household.digitalId, other: null });
        continue;
      }
      const created = await createCredential(household);
      if (created !== "already") {
        pending.push(created);
      }
    }
    await Promise.all(pending.map((entry) => acceptCredential(entry)));
    await loadChain();
    return { code: "identity.batch", params: { issued: pending.length } };
  });
}

function ensureKey(programmeId: ProgrammeId): KeyRow {
  const drill = currentDrill();
  const existing = keyRows(drill).get(programmeId);
  if (existing) {
    return existing;
  }
  const key = newConditionKey();
  db()
    .prepare("INSERT INTO programme_keys (drill_id, programme_id, condition, fulfillment) VALUES (?, ?, ?, ?)")
    .run(drill, programmeId, key.condition, key.fulfillment);
  return keyRows(drill).get(programmeId)!;
}

async function lockProgramme(programme: Programme, verified: Map<string, CredentialRow>): Promise<number> {
  const client = await getClient();
  const government = walletFromEnv("XRPL_GOVERNMENT_SEED");
  const donor = walletFromEnv(programme.seedEnv);
  const key = ensureKey(programme.id);
  const drill = currentDrill();
  let created = 0;
  for (const household of HOUSEHOLDS) {
    const credential = verified.get(household.id);
    const allocation = allocate(programme, household, Boolean(credential));
    if (allocation.amount <= 0 || !credential) {
      continue;
    }
    const existing = db()
      .prepare("SELECT id FROM escrows WHERE drill_id = ? AND programme_id = ? AND household_id = ? AND status != 'failed'")
      .get(drill, programme.id, household.id);
    if (existing) {
      continue;
    }
    const onLedger = await readCredential(client, credential.subject, government.address);
    if (!onLedger?.accepted) {
      audit("lock-failed", { programme: programme.id, household: household.id, reason: "no-credential" });
      continue;
    }
    const now = await ledgerTime(client);
    const finishAfter = programme.claimDelaySeconds > 0 ? now + programme.claimDelaySeconds : null;
    const cancelAfter = now + programme.claimDelaySeconds + programme.windowSeconds;
    const result = await submit(client, donor, {
      TransactionType: "EscrowCreate",
      Account: donor.address,
      Destination: credential.subject,
      Amount: issuedAmount(allocation.amount),
      Condition: key.condition,
      CancelAfter: cancelAfter,
      ...(finishAfter !== null ? { FinishAfter: finishAfter } : {}),
      Memos: memos([["reliefflow/grant", `${programme.id}:${household.id}:drill-${drill}`]]),
    });
    const ok = result.engine === "tesSUCCESS" && result.sequence !== null;
    db()
      .prepare(
        `INSERT INTO escrows (drill_id, programme_id, household_id, amount, owner, destination, offer_sequence,
           finish_after, cancel_after, create_hash, status, error, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        drill,
        programme.id,
        household.id,
        allocation.amount,
        donor.address,
        credential.subject,
        result.sequence,
        finishAfter,
        cancelAfter,
        result.hash,
        ok ? "escrowed" : "failed",
        ok ? null : result.engine,
        nowIso(),
      );
    if (ok) {
      created += 1;
      audit("locked", { programme: programme.id, household: household.id, amount: allocation.amount }, result.hash);
    } else {
      audit("lock-failed", { programme: programme.id, household: household.id, reason: result.engine }, result.hash);
    }
  }
  return created;
}

export function lockGrants(): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    const verified = credentials();
    if (verified.size === 0) {
      throw new ReliefError("lock.noCredentials");
    }
    const current = asset();
    const client = await getClient();
    if (!current.issuer) {
      throw new ReliefError("config.missing", { name: "XRPL_ISSUER_SEED" }, 503);
    }
    const issuer = await client.request({ command: "account_info", account: current.issuer, ledger_index: "validated" });
    if ((issuer.result.account_data.Flags & 0x40000000) === 0) {
      throw new ReliefError("lock.issuerBlocked", { asset: current.code }, 503);
    }
    const counts = await Promise.all(PROGRAMMES.map((programme) => lockProgramme(programme, verified)));
    const created = counts.reduce((sum, count) => sum + count, 0);
    const released = await releaseKeys(null);
    await loadChain();
    if (created === 0) {
      return { code: "lock.nothing" };
    }
    return { code: released > 0 ? "lock.doneReleased" : "lock.done", params: { count: created, keys: released } };
  });
}

/** The oracle publishes the score and, for each programme whose threshold it meets, that programme's key. */
async function releaseKeys(assessmentId: number | null): Promise<number> {
  const assessment = latestAssessment();
  if (!assessment) {
    return 0;
  }
  const keys = keyRows();
  const pending = PROGRAMMES.filter((programme) => {
    const key = keys.get(programme.id);
    const hasLocked = escrowRows().some((row) => row.programme_id === programme.id && row.status === "escrowed");
    return key && !key.release_hash && hasLocked && keyShouldOpen(programme, assessment.score);
  });
  if (pending.length === 0 && assessmentId === null) {
    return 0;
  }
  const client = await getClient();
  const oracle = walletFromEnv("XRPL_ORACLE_SEED");
  const result = await submit(client, oracle, {
    TransactionType: "AccountSet",
    Account: oracle.address,
    Memos: memos([
      ["reliefflow/score", `zone-a:${assessment.score}:drill-${currentDrill()}`],
      ...pending.map((programme): [string, string] => [`reliefflow/key/${programme.id}`, keys.get(programme.id)!.fulfillment]),
    ]),
  });
  if (result.engine !== "tesSUCCESS") {
    throw new ReliefError("ledger.rejected", { engine: result.engine, step: "oracle AccountSet" }, 502);
  }
  if (assessmentId !== null) {
    db()
      .prepare("UPDATE assessments SET publish_hash = ?, ledger_time = ? WHERE id = ?")
      .run(result.hash, await ledgerTime(client), assessmentId);
  }
  for (const programme of pending) {
    db()
      .prepare(
        "UPDATE programme_keys SET released_score = ?, release_hash = ?, released_at = ? WHERE drill_id = ? AND programme_id = ?",
      )
      .run(assessment.score, result.hash, nowIso(), currentDrill(), programme.id);
    audit("key-released", { programme: programme.id, score: assessment.score, threshold: programme.minScore }, result.hash);
  }
  return pending.length;
}

export function assess(input: DamageInput, rainfallLive: boolean): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    const { score } = scoreDamage(input);
    const insert = db()
      .prepare(
        `INSERT INTO assessments (drill_id, flood_extent_pct, river_gauge_m, rainfall_mm, rainfall_live, report_count,
           score, ledger_time, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        currentDrill(),
        input.floodExtentPct,
        input.riverGaugeM,
        input.rainfallMm,
        rainfallLive ? 1 : 0,
        input.reportCount,
        score,
        estimatedLedgerNow(),
        nowIso(),
      );
    const assessmentId = Number(insert.lastInsertRowid);
    const released = await releaseKeys(assessmentId);
    const published = latestAssessment();
    audit("assessed", { score, rainfall: input.rainfallMm, live: rainfallLive ? 1 : 0 }, published?.publish_hash ?? null);
    await loadChain();
    return { code: released > 0 ? "assess.released" : "assess.done", params: { score, keys: released } };
  });
}

export function claim(escrowId: number): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    const row = db().prepare("SELECT * FROM escrows WHERE id = ?").get(escrowId) as unknown as EscrowRow | undefined;
    if (!row) {
      throw new ReliefError("claim.unknown", {}, 404);
    }
    const client = await getClient();
    const refuse = (code: string, params: Params = {}): never => {
      audit("claim-refused", { ...params, programme: row.programme_id, household: row.household_id, reason: code });
      throw new ReliefError(code, params);
    };
    if (row.status === "claimed" || row.status === "cancelled") {
      const stillThere = row.offer_sequence !== null && (await escrowExists(client, row.owner, row.offer_sequence));
      refuse(row.status === "claimed" ? "claim.duplicate" : "claim.alreadyReturned", {
        hash: (row.finish_hash ?? row.cancel_hash ?? "").slice(0, 8),
        onLedger: stillThere ? 1 : 0,
      });
    }
    if (row.status !== "escrowed" || row.offer_sequence === null) {
      refuse("claim.failed");
    }
    const key = keyRows(row.drill_id).get(row.programme_id);
    if (!key?.release_hash) {
      refuse("claim.noKey");
    }
    const credential = credentials().get(row.household_id);
    if (!credential) {
      refuse("claim.noCredential");
    }
    const now = await ledgerTime(client);
    if (row.finish_after !== null && now <= row.finish_after) {
      refuse("claim.notYet", { seconds: row.finish_after - now + 1 });
    }
    if (now >= row.cancel_after) {
      refuse("claim.expired");
    }
    if (!(await escrowExists(client, row.owner, row.offer_sequence!))) {
      refuse("claim.duplicate", { hash: "", onLedger: 0 });
    }
    const household = householdById(row.household_id)!;
    const wallet = walletFromEnv(household.seedEnv);
    const result = await submit(client, wallet, {
      TransactionType: "EscrowFinish",
      Account: wallet.address,
      Owner: row.owner,
      OfferSequence: row.offer_sequence!,
      Condition: key!.condition,
      Fulfillment: key!.fulfillment,
      CredentialIDs: [credential!.ledger_index],
    });
    if (result.engine === "tecNO_TARGET") {
      refuse("claim.duplicate", { hash: "", onLedger: 0 });
    }
    if (result.engine !== "tesSUCCESS") {
      throw new ReliefError("ledger.rejected", { engine: result.engine, step: "EscrowFinish" }, 502);
    }
    const finishedAt = await ledgerTime(client);
    db()
      .prepare("UPDATE escrows SET status = 'claimed', finish_hash = ?, finished_ledger_time = ? WHERE id = ?")
      .run(result.hash, finishedAt, row.id);
    const assessment = latestAssessment();
    const elapsed = assessment ? Math.max(0, finishedAt - assessment.ledger_time) : null;
    audit(
      "claimed",
      { programme: row.programme_id, household: row.household_id, amount: row.amount, elapsed },
      result.hash,
    );
    await loadChain();
    return { code: "claim.paid", params: { amount: row.amount, household: row.household_id } };
  });
}

export async function runKeeper(): Promise<Notice> {
  requireConfigured();
  const client = await getClient();
  const now = await ledgerTime(client);
  const keeper = walletFromEnv("XRPL_KEEPER_SEED");
  const due = db()
    .prepare("SELECT * FROM escrows WHERE status = 'escrowed' AND offer_sequence IS NOT NULL AND cancel_after < ? ORDER BY id")
    .all(now) as unknown as EscrowRow[];
  let returned = 0;
  for (const row of due) {
    const before = await tokenBalance(row.owner);
    const result = await submit(client, keeper, {
      TransactionType: "EscrowCancel",
      Account: keeper.address,
      Owner: row.owner,
      OfferSequence: row.offer_sequence!,
    });
    if (result.engine !== "tesSUCCESS") {
      db().prepare("UPDATE escrows SET error = ? WHERE id = ?").run(result.engine, row.id);
      continue;
    }
    const after = await tokenBalance(row.owner);
    db()
      .prepare("UPDATE escrows SET status = 'cancelled', cancel_hash = ?, donor_before = ?, donor_after = ? WHERE id = ?")
      .run(result.hash, before, after, row.id);
    if (row.drill_id === currentDrill()) {
      audit(
        "returned",
        { programme: row.programme_id, household: row.household_id, amount: row.amount, before, after },
        result.hash,
      );
    }
    returned += 1;
  }
  if (returned > 0) {
    await loadChain();
  }
  return returned > 0 ? { code: "keeper.returned", params: { count: returned } } : { code: "keeper.nothing" };
}

export function sendBackExpired(): Promise<Notice> {
  return serial(runKeeper);
}

export function resetDrill(): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    await runKeeper();
    const client = await getClient();
    const government = walletFromEnv("XRPL_GOVERNMENT_SEED");
    for (const row of credentials().values()) {
      const result = await submit(client, government, {
        TransactionType: "CredentialDelete",
        Account: government.address,
        Subject: row.subject,
        CredentialType: CREDENTIAL_TYPE,
      });
      if (result.engine !== "tesSUCCESS" && result.engine !== "tecNO_ENTRY") {
        throw new ReliefError("ledger.rejected", { engine: result.engine, step: "CredentialDelete" }, 502);
      }
    }
    db().exec("DELETE FROM credentials");
    db().prepare("INSERT INTO drills (started_at) VALUES (?)").run(nowIso());
    const open = db().prepare("SELECT COUNT(*) AS count FROM escrows WHERE status = 'escrowed'").get() as { count: number };
    audit("reset", { stillLocked: Number(open.count) });
    await loadChain();
    return { code: "reset.done", params: { stillLocked: Number(open.count) } };
  });
}

/** Returns expired grants within a few seconds of their deadline, without waiting for a button press. */
export function ensureKeeper(): void {
  if (globals.reliefflowKeeper || !configured()) {
    return;
  }
  globals.reliefflowKeeper = setInterval(() => {
    if (globals.reliefflowKeeperBusy) {
      return;
    }
    const due = db()
      .prepare("SELECT COUNT(*) AS count FROM escrows WHERE status = 'escrowed' AND cancel_after < ?")
      .get(estimatedLedgerNow()) as { count: number };
    const stale = !globals.reliefflowChain || Date.now() - globals.reliefflowChain.measuredAt > CHAIN_TTL_MS;
    if (Number(due.count) === 0) {
      if (stale) {
        void loadChain();
      }
      return;
    }
    globals.reliefflowKeeperBusy = true;
    void serial(runKeeper)
      .catch((error: unknown) => console.error("keeper:", errorText(error)))
      .finally(() => {
        globals.reliefflowKeeperBusy = false;
      });
  }, 2_000);
  globals.reliefflowKeeper.unref?.();
}
