import { appendFile } from "node:fs/promises";
import { HOUSEHOLDS } from "../src/domain/households";
import { PROGRAMMES } from "../src/domain/rules";
import { SHOPS } from "../src/domain/shops";
import { asset } from "../src/ledger/asset";
import { addressFromEnv, closeClient, getClient, walletFromEnv } from "../src/ledger/client";
import { env } from "../src/server/env";
import { allowHolderPayments, createShopWallets, ENV_FILE, ENV_NAME } from "./wallets";

/** Adds the shelter shops to wallets made before Shelter Pay existed. Does nothing if they are already there. */
async function main(): Promise<void> {
  if (SHOPS.every((shop) => env(shop.seedEnv))) {
    console.log("Shelter shop wallets already exist.");
    return;
  }
  const current = asset();
  if (current.kind !== "rft" || !current.issuer) {
    throw new Error("Shelter setup needs the RFT test token. Run npm run setup first.");
  }
  const client = await getClient();
  try {
    console.log(`Adding shelter shop wallets. Seeds are appended to ${ENV_NAME} and not printed.`);
    const holders = [...HOUSEHOLDS.map((household) => household.seedEnv), ...PROGRAMMES.map((programme) => programme.seedEnv)]
      .map((name) => addressFromEnv(name))
      .filter((address): address is string => Boolean(address));
    await allowHolderPayments(client, walletFromEnv("XRPL_ISSUER_SEED"), current.currency, holders);
    const lines = await createShopWallets(client, current.currency, current.issuer);
    await appendFile(ENV_FILE, `\n${lines.join("\n")}\n`, "utf8");
    console.log("Done. Restart the app so it reads the shop wallets.");
  } finally {
    await closeClient();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
