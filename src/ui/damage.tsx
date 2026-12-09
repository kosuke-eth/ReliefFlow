"use client";

import { useEffect, useState } from "react";
import { DRILL_INPUT, scoreDamage, type DamageInput, type FactorKey } from "../domain/damage";
import type { RainfallReading } from "../domain/rainfall";
import { Button, Card, PageTitle, TxLink } from "./parts";
import { useRelief } from "./store";
import { t, type TextKey } from "./text";

const FIELDS: Array<{ key: keyof DamageInput; label: TextKey; factor: FactorKey; step: number }> = [
  { key: "floodExtentPct", label: "inputFlood", factor: "flood", step: 1 },
  { key: "riverGaugeM", label: "inputGauge", factor: "gauge", step: 0.1 },
  { key: "rainfallMm", label: "inputRain", factor: "rain", step: 0.1 },
  { key: "reportCount", label: "inputReports", factor: "reports", step: 1 },
];

export function Damage() {
  const { state, lang, act } = useRelief();
  const [input, setInput] = useState<DamageInput>(state.assessment?.input ?? DRILL_INPUT);
  const [rain, setRain] = useState<RainfallReading | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/rainfall", { cache: "no-store" })
      .then((response) => response.json() as Promise<RainfallReading>)
      .then((reading) => {
        if (cancelled) {
          return;
        }
        setRain(reading);
        if (!state.assessment) {
          setInput((current) => ({ ...current, rainfallMm: reading.totalMm }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const preview = scoreDamage(input);
  const published = state.assessment;

  return (
    <div>
      <PageTitle title={t(lang, "damageTitle")} intro={t(lang, "damageIntro")} />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((field) => {
              const factor = preview.factors.find((entry) => entry.key === field.factor)!;
              return (
                <label key={field.key} className="block">
                  <span className="text-sm font-medium text-slate-700">{t(lang, field.label)}</span>
                  <input
                    type="number"
                    step={field.step}
                    value={input[field.key]}
                    onChange={(event) => setInput({ ...input, [field.key]: Number(event.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                  <span className="mt-1 block text-xs text-slate-500">
                    {t(lang, "weight")} {factor.weight} · {factor.normalized} → {factor.points}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="font-medium text-slate-800">{t(lang, "rainSource")}</div>
            <div className="mt-1 text-slate-600">
              {state.rainfallSource.provider} ·{" "}
              <a href={state.rainfallSource.url} target="_blank" rel="noreferrer" className="text-teal-700 underline">
                {state.rainfallSource.place[lang]}
              </a>
            </div>
            {rain ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    rain.live ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {t(lang, rain.live ? "rainLive" : "rainFallback")}
                </span>
                <span className="font-mono text-xs text-slate-600">
                  {rain.days.map((day) => `${day.date}: ${day.mm} mm`).join(" · ")} = {rain.totalMm} mm
                </span>
              </div>
            ) : null}
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-sm text-slate-500">{t(lang, "scorePreview")}</div>
              <div className="font-mono text-5xl font-semibold tabular-nums text-slate-900">{preview.score}</div>
            </div>
            <Button
              id="assess"
              onClick={() => void act("assess", "/api/assess", { ...input, rainfallLive: rain?.live === true && input.rainfallMm === rain.totalMm })}
            >
              {t(lang, "publish")}
            </Button>
          </div>
        </Card>
        <div className="space-y-6">
          <Card title={t(lang, "publishedScore")} aside={<TxLink hash={published?.publishHash} />}>
            <div className="font-mono text-4xl font-semibold tabular-nums text-slate-900">{published ? published.score : "—"}</div>
          </Card>
          <Card title={t(lang, "thresholds")}>
            <ul className="space-y-3">
              {state.programmes.map((programme) => {
                const meets = published !== null && published.score >= programme.minScore;
                return (
                  <li key={programme.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-slate-900">{programme.donor[lang]}</span>
                      <span className="text-xs text-slate-500">{t(lang, "threshold", { min: programme.minScore })}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                      {programme.key.released ? (
                        <span className="font-medium text-emerald-700">
                          {t(lang, "keyReleased", { score: programme.key.releasedScore ?? "" })}
                        </span>
                      ) : meets ? (
                        <span className="text-amber-700">{t(lang, "keyNoGrants")}</span>
                      ) : (
                        <span className="text-slate-500">{t(lang, "keySealed")}</span>
                      )}
                      <TxLink hash={programme.key.releaseHash} />
                    </div>
                    {programme.key.condition ? (
                      <div className="mt-1 truncate font-mono text-[11px] text-slate-400" title={programme.key.condition}>
                        {t(lang, "condition")}: {programme.key.condition}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
