"use client";

import Link from "next/link";
import { useState } from "react";
import { HOUSEHOLDS } from "../domain/households";
import type { EscrowView, HouseholdView } from "../domain/state";
import { amount, clock } from "./format";
import { AccountLink, Button, Card, PageTitle, StatusPill, TxLink } from "./parts";
import { programme, sortedEscrows } from "./select";
import { useRelief } from "./store";
import { t, type TextKey } from "./text";

function Tags(props: { household: HouseholdView }) {
  const { lang } = useRelief();
  const { household } = props;
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      <span
        className={`rounded-full px-2 py-0.5 font-medium ${
          household.zone === "zone-a" ? "bg-sky-50 text-sky-800" : "bg-slate-100 text-slate-600"
        }`}
      >
        {t(lang, household.zone === "zone-a" ? "zoneA" : "zoneB")}
      </span>
      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
        {t(lang, household.severity as TextKey)}
      </span>
      <span
        className={`rounded-full px-2 py-0.5 font-medium ${
          household.elderly ? "bg-violet-50 text-violet-800" : "bg-slate-100 text-slate-600"
        }`}
      >
        {t(lang, household.elderly ? "elderly" : "age", { age: household.age })}
      </span>
    </div>
  );
}

function Grant(props: { escrow: EscrowView }) {
  const { state, lang, act, now, presenter } = useRelief();
  const { escrow } = props;
  const code = state.asset.code;
  const owner = programme(state, escrow.programmeId);
  const claim = () => void act(`claim-${escrow.id}`, "/api/claim", { escrowId: escrow.id });
  const elapsed =
    escrow.finishedLedgerTime !== null && state.assessment
      ? Math.max(0, escrow.finishedLedgerTime - state.assessment.ledgerTime)
      : null;
  const hideEarlyClaim = presenter && escrow.programmeId === "prefectural";
  return (
    <li className="rounded-lg border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-medium text-slate-900">{owner?.donor[lang]}</div>
          <div className="text-xs text-slate-500">{owner?.name[lang]}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-lg font-semibold tabular-nums text-slate-900">{amount(escrow.amount, code)}</div>
          <StatusPill status={escrow.status} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="space-y-1 text-slate-600">
          {escrow.status === "opens-later" && escrow.finishAfter !== null ? (
            <div className="font-medium text-indigo-700">{t(lang, "opensIn", { time: clock(escrow.finishAfter - now + 1) })}</div>
          ) : null}
          {escrow.status === "claimable" && escrow.cancelAfter - now < 3600 ? (
            <div className={`font-medium ${escrow.cancelAfter - now <= 30 ? "text-rose-600" : "text-amber-700"}`}>
              {t(lang, "closesIn", { time: clock(escrow.cancelAfter - now) })}
            </div>
          ) : null}
          {escrow.status === "paid" && elapsed !== null ? (
            <div className="font-medium text-emerald-700">{t(lang, "paidAfter", { time: clock(elapsed) })}</div>
          ) : null}
          {escrow.status === "returned" && escrow.donorBefore !== null && escrow.donorAfter !== null ? (
            <div className="text-sky-800">
              {t(lang, "balanceAfterReturn", { before: amount(escrow.donorBefore, code), after: amount(escrow.donorAfter, code) })}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <TxLink hash={escrow.createHash} label="EscrowCreate" />
            <TxLink hash={escrow.finishHash} label="EscrowFinish" />
            <TxLink hash={escrow.cancelHash} label="EscrowCancel" />
          </div>
        </div>
        <div className="flex gap-2">
          {escrow.status === "claimable" || escrow.status === "waiting-key" ? (
            <Button id={`claim-${escrow.id}`} onClick={claim}>
              {t(lang, "claim")}
            </Button>
          ) : null}
          {escrow.status === "opens-later" && !hideEarlyClaim ? (
            <Button id={`claim-${escrow.id}`} tone="quiet" onClick={claim}>
              {t(lang, "claimEarly")}
            </Button>
          ) : null}
          {escrow.status === "paid" ? (
            <Button id={`claim-${escrow.id}`} tone="danger" onClick={claim}>
              {t(lang, "claimSecond")}
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function Detail(props: { household: HouseholdView }) {
  const { state, lang, act } = useRelief();
  const { household } = props;
  const [digitalId, setDigitalId] = useState("");
  const mockId = HOUSEHOLDS.find((entry) => entry.id === household.id)?.digitalId ?? "";
  const escrows = sortedEscrows(state.escrows.filter((escrow) => escrow.householdId === household.id));
  const missing = household.allocations.filter(
    (allocation) => allocation.amount === 0 && !escrows.some((escrow) => escrow.programmeId === allocation.programmeId),
  );
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-xs text-slate-500">{household.id}</div>
            <h2 className="text-xl font-semibold text-slate-900">{household.name[lang]}</h2>
            <div className="text-sm text-slate-600">{household.address[lang]}</div>
          </div>
          <Tags household={household} />
        </div>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <span className="text-slate-500">{t(lang, "wallet")}: </span>
            <AccountLink address={household.wallet} />
          </div>
          <div>
            <span className="text-slate-500">{t(lang, "balance")}: </span>
            <span className="font-mono font-semibold tabular-nums">
              {household.balance !== null ? amount(household.balance, state.asset.code) : "—"}
            </span>
            {household.credential && Number(household.balance) > 0 ? (
              <Link
                href={`/shelter?h=${household.id}`}
                className="ml-3 text-sm font-medium text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900"
              >
                {t(lang, "payShelterLink")}
              </Link>
            ) : null}
          </div>
        </div>
      </Card>

      <Card title={household.credential ? t(lang, "credentialOnLedger") : t(lang, "identityTitle")}>
        {household.credential ? (
          <div className="space-y-1 text-sm">
            <div className="font-medium text-emerald-700">
              {state.credentialType} · {t(lang, "issuedBy")}
            </div>
            <div className="truncate font-mono text-xs text-slate-500" title={household.credential.index}>
              {household.credential.index}
            </div>
            <div className="flex gap-3">
              <TxLink hash={household.credential.createHash} label="CredentialCreate" />
              <TxLink hash={household.credential.acceptHash} label="CredentialAccept" />
            </div>
          </div>
        ) : (
          <div>
            <p className="text-sm text-slate-600">{t(lang, "identityHint", { id: mockId })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={digitalId}
                onChange={(event) => setDigitalId(event.target.value)}
                placeholder="JP-SYN-H00…"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono focus:border-teal-600 focus:outline-none"
              />
              <Button
                id={`verify-${household.id}`}
                onClick={() => void act(`verify-${household.id}`, "/api/verify", { householdId: household.id, digitalId })}
              >
                {t(lang, "verify")}
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card title={t(lang, "grantsTitle")}>
        {escrows.length ? (
          <ul className="space-y-3">
            {escrows.map((escrow) => (
              <Grant key={escrow.id} escrow={escrow} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">{t(lang, "noGrants")}</p>
        )}
        {missing.length ? (
          <ul className="mt-3 space-y-1 text-xs text-slate-500">
            {missing.map((allocation) => (
              <li key={allocation.programmeId}>
                {programme(state, allocation.programmeId)?.donor[lang]} ·{" "}
                {t(lang, "notAllocated", { reason: t(lang, `reason.${allocation.reason}` as TextKey) })}
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  );
}

export function Households(props: { selected?: string }) {
  const { state, lang } = useRelief();
  const [selected, setSelected] = useState(
    state.households.some((household) => household.id === props.selected) ? props.selected! : state.households[0]?.id,
  );
  const current = state.households.find((household) => household.id === selected);
  const code = state.asset.code;
  return (
    <div>
      <PageTitle title={t(lang, "householdsTitle")} intro={t(lang, "householdsIntro")} />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card className="h-fit p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">{t(lang, "colHousehold")}</th>
                <th className="px-4 py-3 font-medium">{t(lang, "colCredential")}</th>
                <th className="px-4 py-3 text-right font-medium">{t(lang, "colGrants")}</th>
              </tr>
            </thead>
            <tbody>
              {state.households.map((household) => {
                const escrows = state.escrows.filter((escrow) => escrow.householdId === household.id && escrow.status !== "failed");
                const paid = escrows.filter((escrow) => escrow.status === "paid").reduce((sum, escrow) => sum + escrow.amount, 0);
                const total = escrows.reduce((sum, escrow) => sum + escrow.amount, 0);
                return (
                  <tr
                    key={household.id}
                    onClick={() => setSelected(household.id)}
                    className={`cursor-pointer border-b border-slate-100 last:border-0 ${
                      household.id === selected ? "bg-teal-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        <span className="mr-2 font-mono text-xs text-slate-500">{household.id}</span>
                        {household.name[lang]}
                      </div>
                      <div className="mt-1">
                        <Tags household={household} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {household.credential ? (
                        <span className="text-xs font-medium text-emerald-700">{t(lang, "credentialHeld")}</span>
                      ) : (
                        <span className="text-xs text-slate-400">{t(lang, "credentialNone")}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {total > 0 ? (
                        <>
                          <span className="font-semibold text-emerald-700">{paid}</span>
                          <span className="text-slate-400"> / {amount(total, code)}</span>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        {current ? <Detail key={current.id} household={current} /> : null}
      </div>
    </div>
  );
}
