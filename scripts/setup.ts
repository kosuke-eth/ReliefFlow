import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AccountSetAsfFlags, type Client, type Wallet } from "xrpl";
import { HOUSEHOLDS } from "../src/domain/households";
import { PROGRAMMES } from "../src/domain/rules";
import { CREDENTIAL_TYPE } from "../src/ledger/credentials";
import { closeClient, getClient, submit } from "../src/ledger/client";

const DONOR_FUNDING = "5000";
const ENV_FILE = path.resolve(process.cwd(), process.env.RELIEFFLOW_ENV_FILE ?? ".env.local");
const ENV_NAME = path.relative(process.cwd(), ENV_FILE);

async function fund(client: Client, label: string): Promise<Wallet> {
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

async function must(client: Client, wallet: Wallet, label: string, tx: Parameters<typeof submit>[2]): Promise<void> {
  const result = await submit(client, wallet, tx);
  if (result.engine !== "tesSUCCESS") {
    throw new Error(`${label} failed: ${result.engine}`);
  }
}

async function main(): Promise<void> {
  if (existsSync(ENV_FILE) && !process.argv.includes("--force")) {
    console.log(`${ENV_NAME} already exists. Run \`npm run setup -- --force\` to replace every wallet.`);
    return;
  }
  const client = await getClient();
  try {
    console.log(`Funding Testnet wallets from the faucet. Seeds go to ${ENV_NAME} and are not printed.`);
    const issuer = await fund(client, "issuer");
    const government = await fund(client, "government");
    const oracle = await fund(client, "oracle");
    const keeper = await fund(client, "keeper");
    const donors = new Map<string, Wallet>();
    for (const programme of PROGRAMMES) {
      donors.set(programme.id, await fund(client, programme.id));
    }
    const households = new Map<string, Wallet>();
    for (const household of HOUSEHOLDS) {
      households.set(household.id, await fund(client, household.id));
    }

    await must(client, issuer, "issuer locking flag", {
      TransactionType: "AccountSet",
      Account: issuer.address,
      SetFlag: AccountSetAsfFlags.asfAllowTrustLineLocking,
    });

    const holders = [...donors.values(), ...households.values()];
    await Promise.all(
      holders.map((wallet) =>
        must(client, wallet, `trust line for ${wallet.address}`, {
          TransactionType: "TrustSet",
          Account: wallet.address,
          LimitAmount: { currency: "RFT", issuer: issuer.address, value: "1000000" },
        }),
      ),
    );

    for (const wallet of donors.values()) {
      await must(client, issuer, `fund donor ${wallet.address}`, {
        TransactionType: "Payment",
        Account: issuer.address,
        Destination: wallet.address,
        Amount: { currency: "RFT", issuer: issuer.address, value: DONOR_FUNDING },
      });
    }

    await Promise.all(
      [...households.values()].map(async (wallet) => {
        await must(client, wallet, `deposit auth for ${wallet.address}`, {
          TransactionType: "AccountSet",
          Account: wallet.address,
          SetFlag: AccountSetAsfFlags.asfDepositAuth,
        });
        await must(client, wallet, `credential preauth for ${wallet.address}`, {
          TransactionType: "DepositPreauth",
          Account: wallet.address,
          AuthorizeCredentials: [{ Credential: { Issuer: government.address, CredentialType: CREDENTIAL_TYPE } }],
        });
      }),
    );

    const lines = [
      "# XRPL Testnet only. Written by npm run setup. Never commit this file.",
      `XRPL_TESTNET_WSS=${process.env.XRPL_TESTNET_WSS ?? "wss://s.altnet.rippletest.net:51233"}`,
      `RELIEF_ASSET=${process.env.RELIEF_ASSET ?? "rft"}`,
      `XRPL_ISSUER_SEED=${issuer.seed}`,
      `XRPL_GOVERNMENT_SEED=${government.seed}`,
      `XRPL_ORACLE_SEED=${oracle.seed}`,
      `XRPL_KEEPER_SEED=${keeper.seed}`,
      ...PROGRAMMES.map((programme) => `${programme.seedEnv}=${donors.get(programme.id)?.seed}`),
      ...HOUSEHOLDS.map((household) => `${household.seedEnv}=${households.get(household.id)?.seed}`),
      "",
    ];
    await mkdir(path.dirname(ENV_FILE), { recursive: true });
    await writeFile(ENV_FILE, lines.join("\n"), { encoding: "utf8", mode: 0o600 });
    console.log(`Done. Each donor holds ${DONOR_FUNDING} RFT. Households accept escrow deliveries only from themselves or a holder of the government flood credential.`);
    console.log("Restart `npm run dev` if it is running, so it reads the new .env.local.");
  } finally {
    await closeClient();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
