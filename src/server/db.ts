import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const globals = globalThis as { reliefflowDb?: DatabaseSync };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS drills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS credentials (
  household_id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  ledger_index TEXT NOT NULL,
  create_hash TEXT,
  accept_hash TEXT,
  verified_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  drill_id INTEGER NOT NULL,
  flood_extent_pct REAL NOT NULL,
  river_gauge_m REAL NOT NULL,
  rainfall_mm REAL NOT NULL,
  rainfall_live INTEGER NOT NULL,
  report_count REAL NOT NULL,
  score INTEGER NOT NULL,
  publish_hash TEXT,
  ledger_time INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS programme_keys (
  drill_id INTEGER NOT NULL,
  programme_id TEXT NOT NULL,
  condition TEXT NOT NULL,
  fulfillment TEXT NOT NULL,
  released_score INTEGER,
  release_hash TEXT,
  released_at TEXT,
  PRIMARY KEY (drill_id, programme_id)
);
CREATE TABLE IF NOT EXISTS escrows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  drill_id INTEGER NOT NULL,
  programme_id TEXT NOT NULL,
  household_id TEXT NOT NULL,
  amount REAL NOT NULL,
  owner TEXT NOT NULL,
  destination TEXT NOT NULL,
  offer_sequence INTEGER,
  finish_after INTEGER,
  cancel_after INTEGER NOT NULL,
  create_hash TEXT,
  status TEXT NOT NULL,
  error TEXT,
  finish_hash TEXT,
  finished_ledger_time INTEGER,
  cancel_hash TEXT,
  donor_before TEXT,
  donor_after TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  drill_id INTEGER NOT NULL,
  household_id TEXT NOT NULL,
  shop_id TEXT NOT NULL,
  amount REAL NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  hash TEXT,
  status TEXT NOT NULL,
  error TEXT,
  payer_after TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  drill_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL,
  hash TEXT
);
`;

export function db(): DatabaseSync {
  if (!globals.reliefflowDb) {
    const directory = path.join(process.cwd(), "data");
    mkdirSync(directory, { recursive: true });
    const database = new DatabaseSync(path.join(directory, "reliefflow.db"));
    database.exec("PRAGMA journal_mode = WAL;");
    database.exec(SCHEMA);
    const drill = database.prepare("SELECT id FROM drills LIMIT 1").get();
    if (!drill) {
      database.prepare("INSERT INTO drills (started_at) VALUES (?)").run(nowIso());
    }
    globals.reliefflowDb = database;
  }
  return globals.reliefflowDb;
}

export function currentDrill(): number {
  const row = db().prepare("SELECT MAX(id) AS id FROM drills").get() as { id: number };
  return Number(row.id);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function plain<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export type AuditKind =
  | "credential-issued"
  | "credential-refused"
  | "identity-failed"
  | "assessed"
  | "locked"
  | "lock-failed"
  | "key-released"
  | "claimed"
  | "claim-refused"
  | "returned"
  | "shop-paid"
  | "shop-refused"
  | "reset";

export function audit(kind: AuditKind, data: Record<string, string | number | null>, hash: string | null = null): void {
  db()
    .prepare("INSERT INTO audit (drill_id, at, kind, data, hash) VALUES (?, ?, ?, ?, ?)")
    .run(currentDrill(), nowIso(), kind, JSON.stringify(data), hash);
}
