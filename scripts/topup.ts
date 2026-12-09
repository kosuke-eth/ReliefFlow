import { PROGRAMMES } from "../src/domain/rules";
import { asset, issuedAmount } from "../src/ledger/asset";
import { addressFromEnv, closeClient, getClient, submit, walletFromEnv } from "../src/ledger/client";

const TOP_UP = 5000;

/** Each drill keeps the slow tranche locked for a day, so donors run low after several rehearsals. */
async function main(): Promise<void> {
  if (asset().kind !== "rft") {
    throw new Error("Top-up only works for the RFT test token.");
  }
  const client = await getClient();
  try {
    const issuer = walletFromEnv("XRPL_ISSUER_SEED");
    for (const programme of PROGRAMMES) {
      const donor = addressFromEnv(programme.seedEnv)!;
      const result = await submit(client, issuer, {
        TransactionType: "Payment",
        Account: issuer.address,
        Destination: donor,
        Amount: issuedAmount(TOP_UP),
      });
      console.log(`${programme.id.padEnd(11)} +${TOP_UP} RFT  ${result.engine}  ${result.hash}`);
    }
  } finally {
    await closeClient();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
