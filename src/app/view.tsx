import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { ensureKeeper, getState } from "@/server/relief";
import { Shell } from "@/ui/shell";
import { ReliefProvider } from "@/ui/store";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function View(props: { searchParams: SearchParams; children: ReactNode }) {
  const [jar, query] = await Promise.all([cookies(), props.searchParams]);
  const lang = jar.get("rf-lang")?.value === "ja" ? "ja" : "en";
  const present = query.present ?? jar.get("rf-present")?.value;
  ensureKeeper();
  const state = await getState();
  return (
    <ReliefProvider initial={state} lang={lang} presenter={present === "1"}>
      <Shell>{props.children}</Shell>
    </ReliefProvider>
  );
}
