import type { DamageInput } from "@/domain/damage";
import { assess } from "@/server/relief";
import { body, respond } from "../http";

export async function POST(request: Request) {
  const input = await body<Partial<DamageInput> & { rainfallLive?: boolean }>(request);
  const numbers: DamageInput = {
    floodExtentPct: Number(input.floodExtentPct),
    riverGaugeM: Number(input.riverGaugeM),
    rainfallMm: Number(input.rainfallMm),
    reportCount: Number(input.reportCount),
  };
  return respond(() => assess(numbers, input.rainfallLive === true));
}
