import { isElderly, type Household, type Severity } from "./households";

export type ProgrammeId = "municipal" | "prefectural" | "ngo";

export interface Programme {
  id: ProgrammeId;
  donor: { en: string; ja: string };
  name: { en: string; ja: string };
  seedEnv: string;
  minScore: number;
  amounts: Record<Severity, number>;
  elderlyTopUp: number;
  onlyVulnerable: boolean;
  claimDelaySeconds: number;
  windowSeconds: number;
}

/**
 * Demo timings stand in for real ones: the prefectural delay of 3 minutes stands for days,
 * and the NGO window of 2 minutes is short so a judge can watch unclaimed money return.
 * The NGO is listed last so its escrows are created last and its countdown is the freshest.
 */
export const PROGRAMMES: readonly Programme[] = [
  {
    id: "municipal",
    donor: { en: "City A Municipal Government", ja: "A市" },
    name: { en: "Fast emergency grant", ja: "すぐ届く緊急支援金" },
    seedEnv: "XRPL_MUNICIPAL_SEED",
    minScore: 40,
    amounts: { minor: 50, major: 100, destroyed: 150 },
    elderlyTopUp: 50,
    onlyVulnerable: false,
    claimDelaySeconds: 0,
    windowSeconds: 86_400,
  },
  {
    id: "prefectural",
    donor: { en: "Prefectural Disaster Authority", ja: "県災害対策局" },
    name: { en: "Slow rebuilding tranche", ja: "後から届く再建支援金" },
    seedEnv: "XRPL_PREFECTURAL_SEED",
    minScore: 70,
    amounts: { minor: 0, major: 200, destroyed: 300 },
    elderlyTopUp: 0,
    onlyVulnerable: false,
    claimDelaySeconds: 180,
    windowSeconds: 86_400,
  },
  {
    id: "ngo",
    donor: { en: "International Relief NGO", ja: "国際支援NGO" },
    name: { en: "Two-minute window for vulnerable households", ja: "支援が必要な世帯への2分間の窓口" },
    seedEnv: "XRPL_NGO_SEED",
    minScore: 80,
    amounts: { minor: 100, major: 100, destroyed: 100 },
    elderlyTopUp: 0,
    onlyVulnerable: true,
    claimDelaySeconds: 0,
    windowSeconds: 120,
  },
];

export function programmeById(id: string): Programme | undefined {
  return PROGRAMMES.find((programme) => programme.id === id);
}

export type Reason = "eligible" | "not-verified" | "out-of-zone" | "not-in-category";

export interface Allocation {
  programmeId: ProgrammeId;
  householdId: string;
  amount: number;
  reason: Reason;
}

export function isVulnerable(household: Household): boolean {
  return isElderly(household) || household.severity === "destroyed";
}

/**
 * What a donor may pre-position for one household. The damage score is not used here:
 * it only decides, later, whether the oracle releases the key that opens these escrows.
 */
export function allocate(programme: Programme, household: Household, verified: boolean): Allocation {
  const base = { programmeId: programme.id, householdId: household.id };
  if (household.zone !== "zone-a") {
    return { ...base, amount: 0, reason: "out-of-zone" };
  }
  if (!verified) {
    return { ...base, amount: 0, reason: "not-verified" };
  }
  const severityAmount = programme.amounts[household.severity];
  if (severityAmount <= 0 || (programme.onlyVulnerable && !isVulnerable(household))) {
    return { ...base, amount: 0, reason: "not-in-category" };
  }
  const topUp = isElderly(household) ? programme.elderlyTopUp : 0;
  return { ...base, amount: severityAmount + topUp, reason: "eligible" };
}

export function keyShouldOpen(programme: Programme, score: number | null): boolean {
  return score !== null && score >= programme.minScore;
}
