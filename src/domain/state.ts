import type { DamageFactor, DamageInput } from "./damage";
import type { Severity, ZoneId } from "./households";
import type { RainfallSource } from "./rainfall";
import type { ProgrammeId, Reason } from "./rules";
import type { ShopId, ShopItem } from "./shops";

export type EscrowStatus = "waiting-key" | "opens-later" | "claimable" | "paid" | "expired" | "returned" | "failed";

export interface EscrowView {
  id: number;
  programmeId: ProgrammeId;
  householdId: string;
  amount: number;
  owner: string;
  destination: string;
  finishAfter: number | null;
  cancelAfter: number;
  status: EscrowStatus;
  keyReleased: boolean;
  createHash: string | null;
  finishHash: string | null;
  cancelHash: string | null;
  finishedLedgerTime: number | null;
  donorBefore: string | null;
  donorAfter: string | null;
  error: string | null;
}

export interface CredentialView {
  index: string;
  createHash: string | null;
  acceptHash: string | null;
  verifiedAt: string;
}

export interface HouseholdView {
  id: string;
  name: { en: string; ja: string };
  address: { en: string; ja: string };
  zone: ZoneId;
  age: number;
  elderly: boolean;
  severity: Severity;
  wallet: string | null;
  balance: string | null;
  credential: CredentialView | null;
  allocations: Array<{ programmeId: ProgrammeId; amount: number; reason: Reason }>;
}

export interface ProgrammeTotals {
  allocated: number;
  paid: number;
  locked: number;
  expired: number;
  returned: number;
}

export interface ProgrammeView {
  id: ProgrammeId;
  donor: { en: string; ja: string };
  name: { en: string; ja: string };
  minScore: number;
  claimDelaySeconds: number;
  windowSeconds: number;
  wallet: string | null;
  balance: string | null;
  key: { condition: string | null; released: boolean; releasedScore: number | null; releaseHash: string | null };
  totals: ProgrammeTotals;
}

export interface AssessmentView {
  score: number;
  factors: DamageFactor[];
  input: DamageInput;
  rainfallLive: boolean;
  publishHash: string | null;
  ledgerTime: number;
  createdAt: string;
}

export interface AuditView {
  id: number;
  at: string;
  kind: string;
  data: Record<string, string | number | null>;
  hash: string | null;
}

export interface ShopView {
  id: ShopId;
  name: { en: string; ja: string };
  place: { en: string; ja: string };
  qr: string;
  items: ShopItem[];
  wallet: string | null;
  balance: string | null;
}

export interface PaymentView {
  id: number;
  householdId: string;
  shopId: ShopId;
  amount: number;
  hash: string | null;
  status: "paid" | "failed";
  error: string | null;
  payerAfter: string | null;
  createdAt: string;
}

export interface AppState {
  configured: boolean;
  asset: { kind: "rft" | "rlusd"; code: string; label: string; issuer: string | null };
  accounts: { government: string | null; oracle: string | null; keeper: string | null };
  credentialType: string;
  ledgerNow: number;
  serverNowMs: number;
  households: HouseholdView[];
  programmes: ProgrammeView[];
  escrows: EscrowView[];
  shelterReady: boolean;
  shops: ShopView[];
  payments: PaymentView[];
  assessment: AssessmentView | null;
  rainfallSource: RainfallSource;
  audit: AuditView[];
  earlierLocked: number;
  chainError: string | null;
}
