import { NextResponse } from "next/server";
import { ReliefError } from "@/server/errors";
import { ensureKeeper, getState, type Notice } from "@/server/relief";

export async function respond(action?: () => Promise<Notice>): Promise<NextResponse> {
  ensureKeeper();
  try {
    const notice = action ? await action() : null;
    return NextResponse.json({ ok: true, notice, state: await getState({ fresh: Boolean(action) }) });
  } catch (error) {
    const known = error instanceof ReliefError;
    if (!known) {
      console.error(error);
    }
    const state = await getState().catch(() => null);
    return NextResponse.json(
      {
        ok: false,
        error: known
          ? { code: error.code, params: error.params }
          : { code: "raw", params: { text: error instanceof Error ? error.message : String(error) } },
        state,
      },
      { status: known ? error.status : 500 },
    );
  }
}

export async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}
