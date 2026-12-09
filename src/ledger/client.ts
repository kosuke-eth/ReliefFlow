import { Client, Wallet, type SubmittableTransaction, type TxResponse } from "xrpl";
import { env, requireEnv } from "../server/env";
import { ReliefError } from "../server/errors";

export const TESTNET_WSS = "wss://s.altnet.rippletest.net:51233";
export const TESTNET_NETWORK_ID = 1;
export const RIPPLE_EPOCH_OFFSET = 946_684_800;

const globals = globalThis as { reliefflowClient?: Client; reliefflowConnecting?: Promise<Client> };

export interface SubmittedTx {
  hash: string | null;
  engine: string;
  sequence: number | null;
  ledgerIndex: number | null;
  validated: boolean;
}

export function rippleToIso(rippleTime: number): string {
  return new Date((rippleTime + RIPPLE_EPOCH_OFFSET) * 1000).toISOString();
}

export function isoToRipple(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000) - RIPPLE_EPOCH_OFFSET;
}

export function wallClockRippleTime(): number {
  return Math.floor(Date.now() / 1000) - RIPPLE_EPOCH_OFFSET;
}

export function explorerTx(hash: string | null | undefined): string | null {
  return hash ? `https://testnet.xrpl.org/transactions/${hash}` : null;
}

export function explorerAccount(address: string | null | undefined): string | null {
  return address ? `https://testnet.xrpl.org/accounts/${address}` : null;
}

export function memos(entries: Array<[string, string]>): NonNullable<SubmittableTransaction["Memos"]> {
  return entries.map(([type, data]) => ({
    Memo: {
      MemoType: Buffer.from(type, "utf8").toString("hex").toUpperCase(),
      MemoData: Buffer.from(data, "utf8").toString("hex").toUpperCase(),
    },
  }));
}

async function connect(): Promise<Client> {
  const url = env("XRPL_TESTNET_WSS") ?? TESTNET_WSS;
  if (!url.includes("rippletest.net")) {
    throw new ReliefError(`Refusing a websocket that is not XRPL Testnet: ${url}`, 500);
  }
  const client = new Client(url);
  await client.connect();
  const info = await client.request({ command: "server_info" });
  if (info.result.info.network_id !== TESTNET_NETWORK_ID) {
    await client.disconnect();
    throw new ReliefError(`Refusing network_id ${String(info.result.info.network_id)}. Expected Testnet.`, 500);
  }
  return client;
}

export async function getClient(): Promise<Client> {
  if (globals.reliefflowClient?.isConnected()) {
    return globals.reliefflowClient;
  }
  if (!globals.reliefflowConnecting) {
    globals.reliefflowConnecting = connect()
      .then((client) => {
        globals.reliefflowClient = client;
        return client;
      })
      .finally(() => {
        globals.reliefflowConnecting = undefined;
      });
  }
  return globals.reliefflowConnecting;
}

export async function closeClient(): Promise<void> {
  if (globals.reliefflowClient?.isConnected()) {
    await globals.reliefflowClient.disconnect();
  }
  globals.reliefflowClient = undefined;
}

export async function ledgerTime(client: Client): Promise<number> {
  const response = await client.request({ command: "ledger", ledger_index: "validated" });
  const closeTime = response.result.ledger.close_time;
  if (typeof closeTime !== "number") {
    throw new ReliefError("The validated ledger did not include a close time.", 502);
  }
  return closeTime;
}

function readSubmitted(response: TxResponse): SubmittedTx {
  const result = response.result as {
    hash?: string;
    validated?: boolean;
    ledger_index?: number;
    tx_json?: { Sequence?: number };
    Sequence?: number;
    meta?: { TransactionResult?: string } | string;
  };
  const meta = result.meta;
  const sequence = result.tx_json?.Sequence ?? result.Sequence ?? null;
  return {
    hash: result.hash ?? null,
    engine: typeof meta === "object" && meta?.TransactionResult ? meta.TransactionResult : "unknown",
    sequence: typeof sequence === "number" ? sequence : null,
    ledgerIndex: result.ledger_index ?? null,
    validated: result.validated === true,
  };
}

export async function submit(client: Client, wallet: Wallet, transaction: SubmittableTransaction): Promise<SubmittedTx> {
  try {
    return readSubmitted(await client.submitAndWait(transaction, { autofill: true, wallet }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { hash: null, engine: message.slice(0, 280), sequence: null, ledgerIndex: null, validated: false };
  }
}

export function walletFromEnv(name: string): Wallet {
  return Wallet.fromSeed(requireEnv(name));
}

export function addressFromEnv(name: string): string | null {
  const seed = env(name);
  return seed ? Wallet.fromSeed(seed).address : null;
}

export function accountIsGone(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("Account not found") || message.includes("actNotFound");
}
