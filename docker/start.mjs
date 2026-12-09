import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const envFile = process.env.RELIEFFLOW_ENV_FILE ?? "data/wallets.env";

function run(command, args, { required = true } = {}) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0 && required) {
    process.exit(result.status ?? 1);
  }
}

if (!process.env.XRPL_ISSUER_SEED && !existsSync(envFile)) {
  console.log("First start: creating and funding XRPL Testnet wallets. This takes about a minute.");
  run("node", ["node_modules/tsx/dist/cli.mjs", "scripts/setup.ts"]);
}

// Volumes created before Shelter Pay get the shop wallets added; the drill still runs if this fails.
run("node", ["node_modules/tsx/dist/cli.mjs", "scripts/setup-shelter.ts"], { required: false });

run("node", ["node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]);
