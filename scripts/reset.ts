import { closeClient } from "../src/ledger/client";
import { ReliefError } from "../src/server/errors";
import { resetDrill } from "../src/server/relief";

async function main(): Promise<void> {
  try {
    const notice = await resetDrill();
    console.log(`New drill started. Credentials deleted on the ledger. Earlier grants still locked: ${notice.params?.stillLocked ?? 0}.`);
  } finally {
    await closeClient();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ReliefError ? `${error.code} ${JSON.stringify(error.params)}` : error);
  process.exitCode = 1;
});
