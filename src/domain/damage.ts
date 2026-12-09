export interface DamageInput {
  floodExtentPct: number;
  riverGaugeM: number;
  rainfallMm: number;
  reportCount: number;
}

export type FactorKey = "flood" | "gauge" | "rain" | "reports";

export interface DamageFactor {
  key: FactorKey;
  weight: number;
  normalized: number;
  points: number;
}

export interface DamageScore {
  score: number;
  factors: DamageFactor[];
}

export const WEIGHTS: Record<FactorKey, number> = { flood: 0.4, gauge: 0.25, rain: 0.2, reports: 0.15 };
export const FULL_SCALE = { gaugeM: 8, rainfallMm: 200, reports: 20 } as const;

export const DRILL_INPUT: DamageInput = {
  floodExtentPct: 90,
  riverGaugeM: 6.4,
  rainfallMm: 214.6,
  reportCount: 17,
};

function clamp(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function scoreDamage(input: DamageInput): DamageScore {
  const normalized: Record<FactorKey, number> = {
    flood: clamp(input.floodExtentPct),
    gauge: clamp((input.riverGaugeM / FULL_SCALE.gaugeM) * 100),
    rain: clamp((input.rainfallMm / FULL_SCALE.rainfallMm) * 100),
    reports: clamp((input.reportCount / FULL_SCALE.reports) * 100),
  };
  const factors = (Object.keys(WEIGHTS) as FactorKey[]).map((key) => ({
    key,
    weight: WEIGHTS[key],
    normalized: round(normalized[key]),
    points: round(normalized[key] * WEIGHTS[key]),
  }));
  const total = factors.reduce((sum, factor) => sum + factor.normalized * factor.weight, 0);
  return { score: Math.round(total), factors };
}
