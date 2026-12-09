import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const envFile = process.env.RELIEFFLOW_ENV_FILE ?? "data/wallets.env";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (!process.env.XRPL_ISSUER_SEED && !existsSync(envFile)) {
  console.log("First start: creating and funding XRPL Testnet wallets. This takes about a minute.");
  run("node", ["node_modules/tsx/dist/cli.mjs", "scripts/setup.ts"]);
}

run("node", ["node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]);
