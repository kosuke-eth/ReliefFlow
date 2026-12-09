import path from "node:path";
import { AccountSetAsfFlags, TrustSetFlags, type Client, type Wallet } from "xrpl";
import { SHOPS } from "../src/domain/shops";
import { submit } from "../src/ledger/client";

export const ENV_FILE = path.resolve(process.cwd(), process.env.RELIEFFLOW_ENV_FILE ?? ".env.local");
export const ENV_NAME = path.relative(process.cwd(), ENV_FILE);

export async function fund(client: Client, label: string): Promise<Wallet> {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const funded = await client.fundWallet();
      console.log(`${label.padEnd(11)} ${funded.wallet.address}`);
      return funded.wallet;
    } catch (error) {
      console.log(`Faucet attempt ${attempt} for ${label} failed: ${error instanceof Error ? error.message : error}`);
      await new Promise((resolve) => setTimeout(resolve, 3_000 * attempt));
    }
  }
  throw new Error(`The Testnet faucet did not fund ${label}.`);
}

export async function must(client: Client, wallet: Wallet, label: string, tx: Parameters<typeof submit>[2]): Promise<void> {
  const result = await submit(client, wallet, tx);
  if (result.engine !== "tesSUCCESS") {
    throw new Error(`${label} failed: ${result.engine}`);
  }
}

/**
 * Token payments between two holders ripple through the issuer, so the issuer must allow it:
 * DefaultRipple for lines created from now on, and NoRipple cleared on the lines that already exist.
 */
export async function allowHolderPayments(client: Client, issuer: Wallet, currency: string, holders: string[]): Promise<void> {
  await must(client, issuer, "issuer default ripple", {
    TransactionType: "AccountSet",
    Account: issuer.address,
    SetFlag: AccountSetAsfFlags.asfDefaultRipple,
  });
  for (const holder of holders) {
    await must(client, issuer, `clear no-ripple for ${holder}`, {
      TransactionType: "TrustSet",
      Account: issuer.address,
      LimitAmount: { currency, issuer: holder, value: "0" },
      Flags: TrustSetFlags.tfClearNoRipple,
    });
  }
}

/** Funds one wallet per shelter shop and opens its trust line. Returns the env lines to store. */
export async function createShopWallets(client: Client, currency: string, issuer: string): Promise<string[]> {
  const shops = new Map<string, Wallet>();
  for (const shop of SHOPS) {
    shops.set(shop.id, await fund(client, shop.id));
  }
  await Promise.all(
    [...shops.values()].map((wallet) =>
      must(client, wallet, `trust line for ${wallet.address}`, {
        TransactionType: "TrustSet",
        Account: wallet.address,
        LimitAmount: { currency, issuer, value: "1000000" },
      }),
    ),
  );
  return SHOPS.map((shop) => `${shop.seedEnv}=${shops.get(shop.id)?.seed}`);
}
