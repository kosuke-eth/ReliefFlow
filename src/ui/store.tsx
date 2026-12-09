"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppState } from "../domain/state";
import type { Lang } from "./format";

export interface Toast {
  id: number;
  ok: boolean;
  code: string;
  params: Record<string, string | number>;
}

export interface Message {
  code: string;
  params?: Record<string, string | number>;
}

export interface ActResult {
  ok: boolean;
  /** True when no answer came back, so the server may or may not have acted. */
  unreachable: boolean;
  message: Message | null;
}

export interface ActOptions {
  headers?: Record<string, string>;
  quietSuccess?: boolean;
}

interface Store {
  state: AppState;
  lang: Lang;
  setLang: (lang: Lang) => void;
  presenter: boolean;
  now: number;
  busy: string | null;
  toast: Toast | null;
  dismiss: () => void;
  act: (key: string, path: string, body?: unknown, options?: ActOptions) => Promise<ActResult>;
}

const Context = createContext<Store | null>(null);

const NEAR_DEADLINE_SECONDS = 120;
const FAST_POLL_MS = 2_000;
const SLOW_POLL_MS = 8_000;

function nearDeadline(state: AppState, now: number): boolean {
  return state.escrows.some((escrow) => {
    if (escrow.status === "expired") {
      return true;
    }
    if (escrow.status === "paid" || escrow.status === "returned" || escrow.status === "failed") {
      return false;
    }
    const edges = [escrow.cancelAfter, escrow.finishAfter].filter((edge): edge is number => edge !== null);
    return edges.some((edge) => edge - now <= NEAR_DEADLINE_SECONDS && edge - now > -10);
  });
}

function writeCookie(name: string, value: string): void {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function ReliefProvider(props: { initial: AppState; lang: Lang; presenter: boolean; children: ReactNode }) {
  const [state, setState] = useState(props.initial);
  const [lang, setLangState] = useState(props.lang);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const received = useRef({ ledger: props.initial.ledgerNow, at: 0 });
  const [tick, setTick] = useState(0);

  const accept = useCallback((next: AppState) => {
    received.current = { ledger: next.ledgerNow, at: Date.now() };
    setState(next);
  }, []);

  useEffect(() => {
    received.current = { ledger: props.initial.ledgerNow, at: Date.now() };
    const params = new URLSearchParams(window.location.search);
    const present = params.get("present");
    if (present === "1" || present === "0") {
      writeCookie("rf-present", present);
    }
    const timer = setInterval(() => setTick((value) => value + 1), 1_000);
    return () => clearInterval(timer);
  }, [props.initial.ledgerNow]);

  const now = received.current.at
    ? received.current.ledger + Math.floor((Date.now() - received.current.at) / 1000)
    : state.ledgerNow;

  const fast = nearDeadline(state, now);
  useEffect(() => {
    let stopped = false;
    const timer = setInterval(
      async () => {
        if (stopped || document.hidden) {
          return;
        }
        try {
          const response = await fetch("/api/state", { cache: "no-store" });
          const body = (await response.json()) as { state?: AppState | null };
          if (!stopped && body.state) {
            accept(body.state);
          }
        } catch {
          // The next poll retries; the page keeps the last good state.
        }
      },
      fast ? FAST_POLL_MS : SLOW_POLL_MS,
    );
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [fast, accept]);

  const act = useCallback(
    async (key: string, path: string, body?: unknown, options: ActOptions = {}): Promise<ActResult> => {
      setBusy(key);
      try {
        const response = await fetch(path, {
          method: "POST",
          headers: { "content-type": "application/json", ...options.headers },
          body: JSON.stringify(body ?? {}),
        });
        const result = (await response.json()) as {
          ok: boolean;
          notice?: Message | null;
          error?: Message;
          state?: AppState | null;
        };
        if (result.state) {
          accept(result.state);
        }
        const message = (result.ok ? result.notice : result.error) ?? null;
        if (message && !(result.ok && options.quietSuccess)) {
          setToast({ id: Date.now(), ok: result.ok, code: message.code, params: message.params ?? {} });
        }
        return { ok: result.ok, unreachable: false, message };
      } catch (error) {
        const message = { code: "raw", params: { text: String(error) } };
        setToast({ id: Date.now(), ok: false, ...message });
        return { ok: false, unreachable: true, message };
      } finally {
        setBusy(null);
      }
    },
    [accept],
  );

  const setLang = useCallback((next: Lang) => {
    writeCookie("rf-lang", next);
    document.documentElement.lang = next;
    setLangState(next);
  }, []);

  const value = useMemo<Store>(
    () => ({
      state,
      lang,
      setLang,
      presenter: props.presenter,
      now,
      busy,
      toast,
      dismiss: () => setToast(null),
      act,
    }),
    [state, lang, setLang, props.presenter, now, busy, toast, act, tick],
  );

  return <Context.Provider value={value}>{props.children}</Context.Provider>;
}

export function useRelief(): Store {
  const store = useContext(Context);
  if (!store) {
    throw new Error("useRelief must be used inside ReliefProvider");
  }
  return store;
}
