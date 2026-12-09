import { householdById } from "../domain/households";
import { parsePaymentAmount, shopById, type Shop } from "../domain/shops";
import { issuedAmount } from "../ledger/asset";
import { addressFromEnv, getClient, memos, submit, walletFromEnv } from "../ledger/client";
import { readCredential } from "../ledger/credentials";
import { audit, currentDrill, db, nowIso } from "./db";
import { ReliefError, type Params } from "./errors";
import { credentials, loadChain, requireConfigured, serial, shelterReady, tokenBalance, type Notice } from "./relief";

interface PaymentRow {
  id: number;
  household_id: string;
  shop_id: string;
  amount: number;
  hash: string | null;
  status: "paid" | "failed";
  error: string | null;
  payer_after: string | null;
}

export interface PaymentRequest {
  householdId: string;
  shopId: string;
  amount: unknown;
  key: string;
}

function paidNotice(row: PaymentRow, shop: Shop, replayed: boolean): Notice {
  return {
    code: "payment.paid",
    params: {
      id: row.id,
      household: row.household_id,
      shop: shop.id,
      amount: row.amount,
      balance: row.payer_after ?? "",
      hash: row.hash ?? "",
      replayed: replayed ? 1 : 0,
    },
  };
}

/**
 * An evacuee pays a shelter shop from the relief balance they claimed. The Payment is a plain
 * holder-to-holder token transfer on Testnet; the credential check keeps it to verified households.
 * A retried request with the same idempotency key returns the first result instead of paying twice.
 */
export function payAtShop(request: PaymentRequest): Promise<Notice> {
  return serial(async () => {
    requireConfigured();
    if (!shelterReady()) {
      throw new ReliefError("config.missing", { name: "XRPL_SHOP_*_SEED (npm run setup:shelter)" }, 503);
    }
    const key = request.key.trim();
    if (!/^[A-Za-z0-9-]{8,80}$/.test(key)) {
      throw new ReliefError("payment.badKey");
    }
    const shop = shopById(request.shopId);
    if (!shop) {
      throw new ReliefError("payment.unknownShop", {}, 404);
    }
    const household = householdById(request.householdId);
    if (!household) {
      throw new ReliefError("payment.unknownHousehold", {}, 404);
    }
    const amount = parsePaymentAmount(request.amount);
    if (amount === null) {
      throw new ReliefError("payment.badAmount");
    }

    const earlier = db().prepare("SELECT * FROM payments WHERE idempotency_key = ?").get(key) as unknown as
      | PaymentRow
      | undefined;
    if (earlier) {
      if (earlier.household_id !== household.id || earlier.shop_id !== shop.id || earlier.amount !== amount) {
        throw new ReliefError("payment.keyReused", {}, 409);
      }
      if (earlier.status === "paid") {
        return paidNotice(earlier, shop, true);
      }
      throw new ReliefError("payment.failed", { engine: earlier.error ?? "" }, 502);
    }

    const refuse = (code: string, params: Params = {}): never => {
      audit("shop-refused", { ...params, household: household.id, shop: shop.id, amount, reason: code });
      throw new ReliefError(code, params);
    };
    const credential = credentials().get(household.id);
    if (!credential) {
      refuse("payment.noCredential", { household: household.id });
    }
    const client = await getClient();
    const government = addressFromEnv("XRPL_GOVERNMENT_SEED")!;
    const onLedger = await readCredential(client, credential!.subject, government);
    if (!onLedger?.accepted) {
      refuse("payment.noCredential", { household: household.id });
    }
    const payer = walletFromEnv(household.seedEnv);
    const before = Number(await tokenBalance(payer.address));
    if (before < amount) {
      refuse("payment.insufficient", { household: household.id, balance: before });
    }

    const result = await submit(client, payer, {
      TransactionType: "Payment",
      Account: payer.address,
      Destination: addressFromEnv(shop.seedEnv)!,
      Amount: issuedAmount(amount),
      Memos: memos([["reliefflow/shelter", `${shop.id}:${household.id}:drill-${currentDrill()}`]]),
    });
    const ok = result.engine === "tesSUCCESS";
    const after = ok ? await tokenBalance(payer.address) : null;
    const insert = db()
      .prepare(
        `INSERT INTO payments (drill_id, household_id, shop_id, amount, idempotency_key, hash, status, error, payer_after, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(currentDrill(), household.id, shop.id, amount, key, result.hash, ok ? "paid" : "failed", ok ? null : result.engine, after, nowIso());
    if (!ok) {
      audit("shop-refused", { household: household.id, shop: shop.id, amount, reason: "payment.failed", engine: result.engine }, result.hash);
      throw new ReliefError("payment.failed", { engine: result.engine }, 502);
    }
    audit("shop-paid", { household: household.id, shop: shop.id, amount, balance: after }, result.hash);
    await loadChain();
    const row = db().prepare("SELECT * FROM payments WHERE id = ?").get(Number(insert.lastInsertRowid)) as unknown as PaymentRow;
    return paidNotice(row, shop, false);
  });
}
