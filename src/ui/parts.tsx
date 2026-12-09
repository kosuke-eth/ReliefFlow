"use client";

import type { ReactNode } from "react";
import type { EscrowStatus } from "../domain/state";
import { accountUrl, short, txUrl } from "./format";
import { useRelief } from "./store";
import { statusText, t } from "./text";

export function Card(props: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${props.className ?? ""}`}>
      {props.title ? (
        <header className="mb-4 flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">{props.title}</h2>
          {props.aside}
        </header>
      ) : null}
      {props.children}
    </section>
  );
}

export function PageTitle(props: { title: string; intro?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{props.title}</h1>
      {props.intro ? <p className="mt-1 max-w-3xl text-slate-600">{props.intro}</p> : null}
    </div>
  );
}

export function Button(props: {
  id: string;
  onClick: () => void;
  children: ReactNode;
  tone?: "primary" | "quiet" | "danger";
  disabled?: boolean;
}) {
  const { busy, lang } = useRelief();
  const tone = props.tone ?? "primary";
  const styles = {
    primary: "bg-teal-700 text-white hover:bg-teal-800 disabled:bg-slate-300",
    quiet: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:text-slate-400",
    danger: "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 disabled:text-slate-400",
  }[tone];
  const running = busy === props.id;
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled || busy !== null}
      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${styles}`}
    >
      {running ? <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {running ? t(lang, "working") : props.children}
    </button>
  );
}

export function TxLink(props: { hash: string | null | undefined; label?: string }) {
  if (!props.hash) {
    return null;
  }
  return (
    <a
      href={txUrl(props.hash)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900"
      title={props.hash}
    >
      {props.label ?? short(props.hash, 8, 4)}
    </a>
  );
}

export function AccountLink(props: { address: string | null | undefined }) {
  if (!props.address) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <a
      href={accountUrl(props.address)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900"
      title={props.address}
    >
      {short(props.address, 8, 4)}
    </a>
  );
}

const STATUS_STYLE: Record<EscrowStatus, string> = {
  "waiting-key": "bg-slate-100 text-slate-700",
  "opens-later": "bg-indigo-50 text-indigo-700",
  claimable: "bg-amber-50 text-amber-800",
  paid: "bg-emerald-50 text-emerald-800",
  expired: "bg-rose-50 text-rose-700",
  returned: "bg-sky-50 text-sky-800",
  failed: "bg-rose-50 text-rose-700",
};

export function StatusPill(props: { status: EscrowStatus }) {
  const { lang } = useRelief();
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[props.status]}`}>
      {statusText(lang, props.status)}
    </span>
  );
}

export function Stat(props: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-500">{props.label}</div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${props.tone ?? "text-slate-900"}`}>{props.value}</div>
    </div>
  );
}
