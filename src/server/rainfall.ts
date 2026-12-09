import { DRILL_INPUT } from "../domain/damage";
import { parseRainfall, RAINFALL_SOURCE, type RainfallReading } from "../domain/rainfall";
import { nowIso } from "./db";

const globals = globalThis as { reliefflowRain?: RainfallReading };

/** Reads the archive once and keeps it; falls back to the recorded total if the API cannot be reached. */
export async function rainfall(): Promise<RainfallReading> {
  if (globals.reliefflowRain?.live) {
    return globals.reliefflowRain;
  }
  try {
    const response = await fetch(RAINFALL_SOURCE.url, { signal: AbortSignal.timeout(6_000), cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Open-Meteo answered ${response.status}`);
    }
    globals.reliefflowRain = parseRainfall(await response.json(), nowIso());
  } catch {
    globals.reliefflowRain = {
      totalMm: DRILL_INPUT.rainfallMm,
      days: [
        { date: RAINFALL_SOURCE.startDate, mm: 136.5 },
        { date: RAINFALL_SOURCE.endDate, mm: 78.1 },
      ],
      fetchedAt: nowIso(),
      live: false,
    };
  }
  return globals.reliefflowRain;
}
