import { Wallet } from "xrpl";
import { env } from "../server/env";

export const OFFICIAL_RLUSD_ISSUER = "rQhWct2fv4Vc4KRjRgMrxa8xPN9Zx9iLKV";
export const OFFICIAL_RLUSD_CURRENCY = "524C555344000000000000000000000000000000";

export interface Asset {
  kind: "rft" | "rlusd";
  code: string;
  currency: string;
  issuer: string | null;
  label: string;
}

export function asset(): Asset {
  if (env("RELIEF_ASSET") === "rlusd") {
    return {
      kind: "rlusd",
      code: "RLUSD",
      currency: OFFICIAL_RLUSD_CURRENCY,
      issuer: OFFICIAL_RLUSD_ISSUER,
      label: "Ripple USD (RLUSD)",
    };
  }
  const seed = env("XRPL_ISSUER_SEED");
  return {
    kind: "rft",
    code: "RFT",
    currency: "RFT",
    issuer: seed ? Wallet.fromSeed(seed).address : null,
    label: "ReliefFlow Test USD (RFT)",
  };
}

export function issuedAmount(value: number): { currency: string; issuer: string; value: string } {
  const current = asset();
  if (!current.issuer) {
    throw new Error("The asset issuer is not configured. Run npm run setup.");
  }
  return { currency: current.currency, issuer: current.issuer, value: String(value) };
}
