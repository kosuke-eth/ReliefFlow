export type Severity = "minor" | "major" | "destroyed";
export type ZoneId = "zone-a" | "zone-b";

export interface Household {
  id: string;
  name: { en: string; ja: string };
  address: { en: string; ja: string };
  zone: ZoneId;
  digitalId: string;
  age: number;
  severity: Severity;
  seedEnv: string;
}

export const ELDERLY_AGE = 65;

export const HOUSEHOLDS: readonly Household[] = [
  {
    id: "H-001",
    name: { en: "Aoi Sato", ja: "佐藤 葵" },
    address: { en: "1-2-3 Riverside, Zone A", ja: "A地区 川岸1-2-3" },
    zone: "zone-a",
    digitalId: "JP-SYN-H001",
    age: 34,
    severity: "major",
    seedEnv: "XRPL_HOUSEHOLD_H001_SEED",
  },
  {
    id: "H-002",
    name: { en: "Kenji Tanaka", ja: "田中 健二" },
    address: { en: "2-4-1 Riverside, Zone A", ja: "A地区 川岸2-4-1" },
    zone: "zone-a",
    digitalId: "JP-SYN-H002",
    age: 79,
    severity: "destroyed",
    seedEnv: "XRPL_HOUSEHOLD_H002_SEED",
  },
  {
    id: "H-003",
    name: { en: "Yui Suzuki", ja: "鈴木 結衣" },
    address: { en: "3-1-8 Riverside, Zone A", ja: "A地区 川岸3-1-8" },
    zone: "zone-a",
    digitalId: "JP-SYN-H003",
    age: 28,
    severity: "minor",
    seedEnv: "XRPL_HOUSEHOLD_H003_SEED",
  },
  {
    id: "H-004",
    name: { en: "Hana Ito", ja: "伊藤 花" },
    address: { en: "4-6-2 Riverside, Zone A", ja: "A地区 川岸4-6-2" },
    zone: "zone-a",
    digitalId: "JP-SYN-H004",
    age: 72,
    severity: "major",
    seedEnv: "XRPL_HOUSEHOLD_H004_SEED",
  },
  {
    id: "H-005",
    name: { en: "Ren Watanabe", ja: "渡辺 蓮" },
    address: { en: "5-2-9 Riverside, Zone A", ja: "A地区 川岸5-2-9" },
    zone: "zone-a",
    digitalId: "JP-SYN-H005",
    age: 45,
    severity: "destroyed",
    seedEnv: "XRPL_HOUSEHOLD_H005_SEED",
  },
  {
    id: "H-006",
    name: { en: "Sora Kobayashi", ja: "小林 空" },
    address: { en: "9-9-1 Hillside, Zone B", ja: "B地区 高台9-9-1" },
    zone: "zone-b",
    digitalId: "JP-SYN-H006",
    age: 51,
    severity: "major",
    seedEnv: "XRPL_HOUSEHOLD_H006_SEED",
  },
];

export function householdById(id: string): Household | undefined {
  return HOUSEHOLDS.find((household) => household.id === id);
}

export function isElderly(household: Household): boolean {
  return household.age >= ELDERLY_AGE;
}

export type IdentityCheck =
  | { ok: true }
  | { ok: false; reason: "unknown-household" | "id-mismatch" | "id-belongs-to-other" | "out-of-zone"; other?: string };

/** Mock national digital ID check: one ID, one household, and only Zone A gets a flood credential. */
export function checkIdentity(householdId: string, digitalId: string): IdentityCheck {
  const household = householdById(householdId);
  if (!household) {
    return { ok: false, reason: "unknown-household" };
  }
  const presented = digitalId.trim().toUpperCase();
  if (presented !== household.digitalId) {
    const owner = HOUSEHOLDS.find((entry) => entry.digitalId === presented);
    return owner
      ? { ok: false, reason: "id-belongs-to-other", other: owner.id }
      : { ok: false, reason: "id-mismatch" };
  }
  if (household.zone !== "zone-a") {
    return { ok: false, reason: "out-of-zone" };
  }
  return { ok: true };
}
