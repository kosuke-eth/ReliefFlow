import type { Client } from "xrpl";

export const CREDENTIAL_LABEL = "RELIEFFLOW_FLOOD_ZONE_A";
export const CREDENTIAL_TYPE = Buffer.from(CREDENTIAL_LABEL, "utf8").toString("hex").toUpperCase();
const LSF_ACCEPTED = 0x00010000;

export interface CredentialOnLedger {
  index: string;
  accepted: boolean;
  expiration: number | null;
}

export async function readCredential(
  client: Client,
  subject: string,
  issuer: string,
): Promise<CredentialOnLedger | null> {
  try {
    const response: { result: unknown } = await client.request({
      command: "ledger_entry",
      credential: { subject, issuer, credential_type: CREDENTIAL_TYPE },
      ledger_index: "validated",
    } as never);
    const result = response.result as { index?: string; node?: { Flags?: number; Expiration?: number } };
    if (!result.index) {
      return null;
    }
    return {
      index: result.index,
      accepted: ((result.node?.Flags ?? 0) & LSF_ACCEPTED) !== 0,
      expiration: result.node?.Expiration ?? null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("entryNotFound") || message.includes("Entry not found")) {
      return null;
    }
    throw error;
  }
}

export async function escrowExists(client: Client, owner: string, sequence: number): Promise<boolean> {
  try {
    await client.request({
      command: "ledger_entry",
      escrow: { owner, seq: sequence },
      ledger_index: "validated",
    } as never);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("entryNotFound") || message.includes("Entry not found")) {
      return false;
    }
    throw error;
  }
}
