export interface RainfallSource {
  provider: string;
  place: { en: string; ja: string };
  latitude: number;
  longitude: number;
  startDate: string;
  endDate: string;
  url: string;
}

/** Kuma River flood, 3–4 July 2020, Hitoyoshi, Kumamoto. */
export const RAINFALL_SOURCE: RainfallSource = {
  provider: "Open-Meteo historical weather API",
  place: { en: "Hitoyoshi, Kumamoto — Kuma River flood, 3–4 Jul 2020", ja: "熊本県人吉市 — 球磨川の氾濫、2020年7月3〜4日" },
  latitude: 32.21,
  longitude: 130.76,
  startDate: "2020-07-03",
  endDate: "2020-07-04",
  url:
    "https://archive-api.open-meteo.com/v1/archive?latitude=32.21&longitude=130.76" +
    "&start_date=2020-07-03&end_date=2020-07-04&daily=precipitation_sum&timezone=Asia%2FTokyo",
};

export interface RainfallReading {
  totalMm: number;
  days: Array<{ date: string; mm: number }>;
  fetchedAt: string;
  live: boolean;
}

export function parseRainfall(body: unknown, fetchedAt: string): RainfallReading {
  const daily = (body as { daily?: { time?: unknown; precipitation_sum?: unknown } }).daily;
  const dates = Array.isArray(daily?.time) ? daily.time : [];
  const values = Array.isArray(daily?.precipitation_sum) ? daily.precipitation_sum : [];
  const days = dates.map((date, index) => ({ date: String(date), mm: Number(values[index] ?? 0) }));
  if (days.length === 0 || days.some((day) => !Number.isFinite(day.mm))) {
    throw new Error("Open-Meteo returned no daily precipitation.");
  }
  const totalMm = Math.round(days.reduce((sum, day) => sum + day.mm, 0) * 10) / 10;
  return { totalMm, days, fetchedAt, live: true };
}
