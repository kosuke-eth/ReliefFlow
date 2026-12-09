"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { clock, rippleClock } from "./format";
import { firstPaidElapsed } from "./select";
import { useRelief } from "./store";
import { noticeText, t, type TextKey } from "./text";

const NAV: Array<{ href: string; key: TextKey }> = [
  { href: "/", key: "navOverview" },
  { href: "/damage", key: "navDamage" },
  { href: "/households", key: "navHouseholds" },
  { href: "/desk", key: "navDesk" },
  { href: "/donors", key: "navDonors" },
  { href: "/shelter", key: "navShelter" },
];

function Elapsed() {
  const { state, lang, now } = useRelief();
  const first = firstPaidElapsed(state);
  if (!state.assessment) {
    return <span className="text-slate-500">{t(lang, "noAssessmentYet")}</span>;
  }
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>
        <span className="font-mono text-base font-semibold tabular-nums text-slate-900">
          {clock(now - state.assessment.ledgerTime)}
        </span>{" "}
        <span className="text-slate-600">{t(lang, "sinceAssessment")}</span>
      </span>
      {first !== null ? (
        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-medium text-emerald-800">
          {t(lang, "firstPaid", { time: clock(first) })}
        </span>
      ) : null}
    </span>
  );
}

function ToastBar() {
  const { toast, dismiss, lang, state } = useRelief();
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(dismiss, 12_000);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);
  if (!toast) {
    return null;
  }
  return (
    <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <div
        role="status"
        className={`flex max-w-2xl items-start gap-4 rounded-xl border px-5 py-3 text-sm shadow-lg ${
          toast.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900"
        }`}
      >
        <span className="font-medium">{noticeText(lang, toast.code, { code: state.asset.code, ...toast.params })}</span>
        <button type="button" onClick={dismiss} className="shrink-0 text-xs underline opacity-70 hover:opacity-100">
          {t(lang, "dismiss")}
        </button>
      </div>
    </div>
  );
}

export function Shell(props: { children: ReactNode }) {
  const { state, lang, setLang, presenter, now } = useRelief();
  const path = usePathname();
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-teal-700 text-sm font-bold text-white">RF</span>
            <span className="text-lg font-semibold text-slate-900">ReliefFlow</span>
          </Link>
          <nav className="flex flex-wrap gap-1">
            {NAV.map((item) => {
              const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                    active ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {t(lang, item.key)}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-900">
              {state.asset.kind === "rft" ? `${t(lang, "testToken")} · ${state.asset.code}` : state.asset.label}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">{t(lang, "testnet")}</span>
            {presenter ? (
              <span className="rounded-full bg-indigo-100 px-2.5 py-1 font-medium text-indigo-800">{t(lang, "presenter")}</span>
            ) : null}
            <div className="flex overflow-hidden rounded-lg border border-slate-300">
              {(["en", "ja"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setLang(option)}
                  className={`px-2.5 py-1 font-medium ${lang === option ? "bg-slate-800 text-white" : "bg-white text-slate-700"}`}
                >
                  {option === "en" ? "EN" : "日本語"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/60">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-2 text-sm">
            <Elapsed />
            <span className="text-slate-500">
              {t(lang, "ledgerTime")}{" "}
              <span className="font-mono tabular-nums text-slate-800">{rippleClock(now, lang)}</span>
            </span>
          </div>
        </div>
      </header>
      {!state.configured ? (
        <div className="bg-rose-50 px-6 py-3 text-center text-sm text-rose-800">{t(lang, "notConfigured")}</div>
      ) : state.chainError ? (
        <div className="bg-rose-50 px-6 py-3 text-center text-sm text-rose-800">
          {t(lang, "chainError")}: {noticeText(lang, state.chainError)}
        </div>
      ) : null}
      <main className="mx-auto max-w-7xl px-6 py-8">{props.children}</main>
      <ToastBar />
    </div>
  );
}
