import type { AppState, EscrowView, ProgrammeView } from "../domain/state";
import type { ProgrammeId } from "../domain/rules";
import type { Lang } from "./format";

export function programme(state: AppState, id: ProgrammeId | string): ProgrammeView | undefined {
  return state.programmes.find((entry) => entry.id === id);
}

export function donorName(state: AppState, id: string, lang: Lang): string {
  return programme(state, id)?.donor[lang] ?? id;
}

const ORDER: Record<ProgrammeId, number> = { municipal: 0, prefectural: 1, ngo: 2 };

export function sortedEscrows(escrows: EscrowView[]): EscrowView[] {
  return [...escrows].sort(
    (a, b) => ORDER[a.programmeId] - ORDER[b.programmeId] || a.householdId.localeCompare(b.householdId),
  );
}

export function firstPaidElapsed(state: AppState): number | null {
  if (!state.assessment) {
    return null;
  }
  const paid = state.escrows
    .map((escrow) => escrow.finishedLedgerTime)
    .filter((time): time is number => time !== null && time >= state.assessment!.ledgerTime);
  return paid.length ? Math.min(...paid) - state.assessment.ledgerTime : null;
}

export interface WindowSummary {
  phase: "idle" | "open" | "expired" | "done";
  closesAt: number | null;
  opensAt: number | null;
  open: number;
  paid: number;
  returned: number;
}

export function ngoWindow(state: AppState, now: number): WindowSummary {
  const escrows = state.escrows.filter((escrow) => escrow.programmeId === "ngo" && escrow.status !== "failed");
  const sum = (filter: (escrow: EscrowView) => boolean) =>
    escrows.filter(filter).reduce((total, escrow) => total + escrow.amount, 0);
  const summary = {
    closesAt: escrows.length ? Math.max(...escrows.map((escrow) => escrow.cancelAfter)) : null,
    opensAt: escrows.length ? Math.min(...escrows.map((escrow) => escrow.cancelAfter - (programme(state, "ngo")?.windowSeconds ?? 0))) : null,
    open: sum((escrow) => !["paid", "returned"].includes(escrow.status)),
    paid: sum((escrow) => escrow.status === "paid"),
    returned: sum((escrow) => escrow.status === "returned"),
  };
  if (!escrows.length) {
    return { phase: "idle", ...summary };
  }
  if (summary.open === 0) {
    return { phase: "done", ...summary };
  }
  if (summary.closesAt !== null && now >= summary.closesAt) {
    return { phase: "expired", ...summary };
  }
  return { phase: "open", ...summary };
}
