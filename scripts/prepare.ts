import { closeClient } from "../src/ledger/client";
import { ReliefError } from "../src/server/errors";
import { resetDrill } from "../src/server/relief";

/** Starts a clean drill for a recording: no credentials, no escrows, no score. Everything after this happens on camera. */
async function main(): Promise<void> {
  try {
    const notice = await resetDrill();
    console.log(`Clean drill ready. Grants from earlier drills still locked on the ledger: ${notice.params?.stillLocked ?? 0}.`);
    console.log("Open http://localhost:3000/desk and press Issue credentials.");
  } finally {
    await closeClient();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ReliefError ? `${error.code} ${JSON.stringify(error.params)}` : error);
  process.exitCode = 1;
});
