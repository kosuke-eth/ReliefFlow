"use client";

import Link from "next/link";
import type { EscrowView } from "../domain/state";
import { amount, clock } from "./format";
import { Card } from "./parts";
import { ngoWindow, sortedEscrows } from "./select";
import { useRelief } from "./store";
import { t } from "./text";

function Layers() {
  const { state, lang } = useRelief();
  const code = state.asset.code;
  const zoneA = state.households.filter((household) => household.zone === "zone-a");
  const issued = state.households.filter((household) => household.credential).length;
  const live = state.escrows.filter((escrow) => escrow.status !== "failed");
  const total = live.reduce((sum, escrow) => sum + escrow.amount, 0);
  const keys = state.programmes.filter((programme) => programme.key.released).length;
  const paid = state.programmes.reduce((sum, programme) => sum + programme.totals.paid, 0);
  const returned = state.programmes.reduce((sum, programme) => sum + programme.totals.returned, 0);
  const spent = state.payments.filter((payment) => payment.status === "paid");
  const spentTotal = spent.reduce((sum, payment) => sum + payment.amount, 0);
  const layers: Array<{ title: string; body: string; done: boolean; href?: string }> = [
    {
      title: t(lang, "layerEligibility"),
      body: t(lang, "layerEligibilityBody", {
        issued,
        total: state.households.length,
        refused: state.households.length - zoneA.length,
      }),
      done: issued === zoneA.length,
    },
    { title: t(lang, "layerLock"), body: t(lang, "layerLockBody", { count: live.length, total: amount(total, code) }), done: live.length > 0 },
    {
      title: t(lang, "layerOracle"),
      body: t(lang, "layerOracleBody", { score: state.assessment?.score ?? null, keys }),
      done: keys > 0,
    },
    {
      title: t(lang, "layerClaim"),
      body: t(lang, "layerClaimBody", { paid: amount(paid, code), returned: amount(returned, code) }),
      done: paid > 0,
    },
    {
      title: t(lang, "layerShelter"),
      body: t(lang, "layerShelterBody", { count: spent.length, total: amount(spentTotal, code) }),
      done: spent.length > 0,
      href: "/shelter",
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {layers.map((layer) => {
        const className = `block rounded-xl border p-4 ${layer.done ? "border-teal-200 bg-teal-50/60" : "border-slate-200 bg-white"}`;
        const content = (
          <>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">{layer.title}</h3>
              <span className={`size-2.5 rounded-full ${layer.done ? "bg-teal-600" : "bg-slate-300"}`} />
            </div>
            <p className="mt-2 text-sm text-slate-700">{layer.body}</p>
          </>
        );
        return layer.href ? (
          <Link key={layer.title} href={layer.href} className={`${className} hover:border-teal-400`}>
            {content}
          </Link>
        ) : (
          <div key={layer.title} className={className}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

const CHIP: Record<string, string> = {
  locked: "border-amber-200 bg-amber-50 text-amber-900",
  expired: "border-rose-200 bg-rose-50 text-rose-800",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-900",
  returned: "border-sky-200 bg-sky-50 text-sky-900",
};

function Chip(props: { escrow: EscrowView; tone: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs ${CHIP[props.tone]}`}>
      {props.escrow.householdId}
      <span className="font-semibold">{props.escrow.amount}</span>
    </span>
  );
}

function MoneyFlow() {
  const { state, lang } = useRelief();
  const code = state.asset.code;
  const columns = [
    { key: "flowLocked" as const, tone: "locked", test: (escrow: EscrowView) => !["paid", "returned", "failed"].includes(escrow.status) },
    { key: "flowPaid" as const, tone: "paid", test: (escrow: EscrowView) => escrow.status === "paid" },
    { key: "flowReturned" as const, tone: "returned", test: (escrow: EscrowView) => escrow.status === "returned" },
  ];
  return (
    <Card title={t(lang, "flowTitle")}>
      <div className="overflow-x-auto">
        <div className="grid min-w-[760px] grid-cols-[1.3fr_2fr_2fr_2fr] gap-3 text-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{t(lang, "flowDonor")}</div>
          {columns.map((column) => (
            <div key={column.key} className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t(lang, column.key)}
            </div>
          ))}
          {state.programmes.map((programme) => {
            const escrows = sortedEscrows(state.escrows.filter((escrow) => escrow.programmeId === programme.id));
            return (
              <div key={programme.id} className="contents">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="font-semibold text-slate-900">{programme.donor[lang]}</div>
                  <div className="text-xs text-slate-500">{programme.name[lang]}</div>
                  <div className="mt-1 font-mono text-xs text-slate-600">
                    {programme.balance !== null ? amount(programme.balance, code) : "—"}
                  </div>
                </div>
                {columns.map((column) => {
                  const inColumn = escrows.filter(column.test);
                  const sum = inColumn.reduce((total, escrow) => total + escrow.amount, 0);
                  return (
                    <div
                      key={column.key}
                      className={`rounded-lg border border-dashed p-3 transition-colors ${
                        inColumn.length ? "border-slate-300 bg-white" : "border-slate-200 bg-slate-50/50"
                      }`}
                    >
                      <div className="mb-2 font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {sum > 0 ? amount(sum, code) : "—"}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {inColumn.map((escrow) => (
                          <Chip
                            key={escrow.id}
                            escrow={escrow}
                            tone={column.tone === "locked" && escrow.status === "expired" ? "expired" : column.tone}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {state.escrows.length === 0 ? <p className="mt-3 text-sm text-slate-500">{t(lang, "flowEmpty")}</p> : null}
    </Card>
  );
}

export function NgoCountdown() {
  const { state, lang, now } = useRelief();
  const code = state.asset.code;
  const ngo = ngoWindow(state, now);
  const length = state.programmes.find((programme) => programme.id === "ngo")?.windowSeconds ?? 120;
  const left = ngo.closesAt !== null ? Math.max(0, ngo.closesAt - now) : length;
  const share = ngo.phase === "open" ? Math.min(100, (left / length) * 100) : ngo.phase === "idle" ? 100 : 0;
  const urgent = ngo.phase === "open" && left <= 30;
  const message =
    ngo.phase === "idle"
      ? t(lang, "countdownIdle")
      : ngo.phase === "open"
        ? t(lang, "countdownOpen", { time: clock(left), amount: amount(ngo.open, code) })
        : ngo.phase === "expired"
          ? t(lang, "countdownExpired", { amount: amount(ngo.open, code) })
          : t(lang, "countdownDone", { returned: amount(ngo.returned, code), paid: amount(ngo.paid, code) });
  return (
    <Card
      title={t(lang, "countdownTitle")}
      aside={
        ngo.phase === "open" ? (
          <span className={`font-mono text-3xl font-semibold tabular-nums ${urgent ? "text-rose-600" : "text-slate-900"}`}>
            {clock(left)}
          </span>
        ) : null
      }
    >
      <div className="h-3 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
            ngo.phase === "idle" ? "bg-slate-200" : urgent ? "bg-rose-500" : "bg-amber-500"
          }`}
          style={{ width: `${share}%` }}
        />
      </div>
      <p className={`mt-3 text-sm ${ngo.phase === "expired" ? "font-medium text-rose-700" : "text-slate-700"}`}>{message}</p>
    </Card>
  );
}

export function Overview() {
  const { state, lang } = useRelief();
  return (
    <div className="space-y-6">
      <p className="max-w-4xl text-lg text-slate-700">{t(lang, "tagline")}</p>
      <NgoCountdown />
      <Layers />
      <MoneyFlow />
      {state.earlierLocked > 0 ? (
        <p className="text-sm text-slate-500">{t(lang, "earlierLocked", { count: state.earlierLocked })}</p>
      ) : null}
    </div>
  );
}
