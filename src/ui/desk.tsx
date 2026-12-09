"use client";

import { isoClock } from "./format";
import { AccountLink, Button, Card, PageTitle, TxLink } from "./parts";
import { donorName } from "./select";
import { useRelief } from "./store";
import { auditText, t } from "./text";

const KIND_TONE: Record<string, string> = {
  "credential-issued": "bg-emerald-500",
  "credential-refused": "bg-rose-500",
  "identity-failed": "bg-rose-500",
  assessed: "bg-indigo-500",
  locked: "bg-amber-500",
  "lock-failed": "bg-rose-500",
  "key-released": "bg-indigo-500",
  claimed: "bg-emerald-500",
  "claim-refused": "bg-rose-500",
  returned: "bg-sky-500",
  reset: "bg-slate-400",
};

export function Desk() {
  const { state, lang, act, presenter } = useRelief();
  const steps = [
    { id: "verify-all", title: t(lang, "stepCredentials"), body: t(lang, "stepCredentialsBody"), path: "/api/verify", payload: { all: true } },
    { id: "lock", title: t(lang, "stepLock"), body: t(lang, "stepLockBody"), path: "/api/lock", payload: {} },
    { id: "keeper", title: t(lang, "stepReturn"), body: t(lang, "stepReturnBody"), path: "/api/keeper", payload: {} },
  ];
  const accounts = [
    { label: t(lang, "government"), address: state.accounts.government },
    { label: t(lang, "oracle"), address: state.accounts.oracle },
    { label: t(lang, "keeper"), address: state.accounts.keeper },
    { label: t(lang, "issuer"), address: state.asset.issuer },
  ];
  const reset = () => {
    if (window.confirm(t(lang, "startOverConfirm"))) {
      void act("reset", "/api/reset");
    }
  };
  return (
    <div>
      <PageTitle title={t(lang, "deskTitle")} intro={t(lang, "deskIntro")} />
      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step, index) => (
          <Card key={step.id}>
            <div className="text-xs font-medium uppercase tracking-wide text-teal-700">{index + 1}</div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">{step.title}</h2>
            <p className="mt-1 min-h-16 text-sm text-slate-600">{step.body}</p>
            <div className="mt-4">
              <Button id={step.id} tone={step.id === "keeper" ? "quiet" : "primary"} onClick={() => void act(step.id, step.path, step.payload)}>
                {step.title}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card title={t(lang, "logTitle")}>
          {state.audit.length ? (
            <ol className="max-h-[560px] space-y-2 overflow-y-auto pr-2">
              {state.audit.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 text-sm">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${KIND_TONE[entry.kind] ?? "bg-slate-400"}`} />
                  <span className="w-20 shrink-0 font-mono text-xs tabular-nums text-slate-500">{isoClock(entry.at, lang)}</span>
                  <span className="flex-1 text-slate-800">
                    {auditText(lang, entry, (id) => donorName(state, id, lang), state.asset.code)}
                  </span>
                  <TxLink hash={entry.hash} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-500">{t(lang, "logEmpty")}</p>
          )}
        </Card>
        <div className="space-y-6">
          <Card title={t(lang, "accounts")}>
            <dl className="space-y-3 text-sm">
              {accounts.map((account) => (
                <div key={account.label}>
                  <dt className="text-slate-500">{account.label}</dt>
                  <dd>
                    <AccountLink address={account.address} />
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          {!presenter ? (
            <Card>
              <Button id="reset" tone="danger" onClick={reset}>
                {t(lang, "startOver")}
              </Button>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
