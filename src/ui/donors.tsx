"use client";

import type { ProgrammeTotals } from "../domain/state";
import { amount } from "./format";
import { AccountLink, Card, PageTitle, StatusPill, TxLink } from "./parts";
import { sortedEscrows } from "./select";
import { useRelief } from "./store";
import { t, type TextKey } from "./text";

const COLUMNS: Array<{ key: keyof ProgrammeTotals; label: TextKey; tone: string }> = [
  { key: "allocated", label: "colAllocated", tone: "text-slate-900" },
  { key: "paid", label: "colReleased", tone: "text-emerald-700" },
  { key: "locked", label: "colLocked", tone: "text-amber-700" },
  { key: "expired", label: "colExpired", tone: "text-rose-700" },
  { key: "returned", label: "colReturned", tone: "text-sky-700" },
];

const RULES: Record<string, TextKey> = { municipal: "ruleMunicipal", prefectural: "rulePrefectural", ngo: "ruleNgo" };

export function Donors() {
  const { state, lang } = useRelief();
  const code = state.asset.code;
  const total = COLUMNS.reduce(
    (sum, column) => ({ ...sum, [column.key]: state.programmes.reduce((acc, programme) => acc + programme.totals[column.key], 0) }),
    {} as ProgrammeTotals,
  );
  return (
    <div className="space-y-6">
      <PageTitle title={t(lang, "donorsTitle")} intro={t(lang, "donorsIntro")} />
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3 font-medium">{t(lang, "colDonor")}</th>
              {COLUMNS.map((column) => (
                <th key={column.key} className="px-5 py-3 text-right font-medium">
                  {t(lang, column.label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {state.programmes.map((programme) => (
              <tr key={programme.id} className="border-b border-slate-100">
                <td className="px-5 py-3">
                  <div className="font-medium text-slate-900">{programme.donor[lang]}</div>
                  <div className="text-xs text-slate-500">{programme.name[lang]}</div>
                </td>
                {COLUMNS.map((column) => (
                  <td key={column.key} className={`px-5 py-3 text-right font-mono tabular-nums ${programme.totals[column.key] ? column.tone : "text-slate-300"}`}>
                    {amount(programme.totals[column.key], code)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-slate-50 font-semibold">
              <td className="px-5 py-3 text-slate-900">{t(lang, "total")}</td>
              {COLUMNS.map((column) => (
                <td key={column.key} className={`px-5 py-3 text-right font-mono tabular-nums ${total[column.key] ? column.tone : "text-slate-300"}`}>
                  {amount(total[column.key], code)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {state.programmes.map((programme) => {
          const escrows = sortedEscrows(state.escrows.filter((escrow) => escrow.programmeId === programme.id));
          return (
            <Card key={programme.id} title={programme.donor[lang]} aside={<AccountLink address={programme.wallet} />}>
              <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-800">{t(lang, "rule")}: </span>
                {t(lang, RULES[programme.id])}
              </p>
              <div className="mt-3 text-sm">
                <span className="text-slate-500">{t(lang, "balance")}: </span>
                <span className="font-mono font-semibold tabular-nums">
                  {programme.balance !== null ? amount(programme.balance, code) : "—"}
                </span>
              </div>
              <h3 className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-500">{t(lang, "history")}</h3>
              {escrows.length ? (
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                  {escrows.map((escrow) => (
                    <li key={escrow.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="font-mono text-xs text-slate-600">{escrow.householdId}</span>
                      <span className="font-mono tabular-nums">{escrow.amount}</span>
                      <StatusPill status={escrow.status} />
                      <TxLink hash={escrow.cancelHash ?? escrow.finishHash ?? escrow.createHash} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">{t(lang, "flowEmpty")}</p>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
