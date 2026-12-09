import { DRILL_INPUT } from "../src/domain/damage";
import { closeClient } from "../src/ledger/client";
import { ReliefError } from "../src/server/errors";
import { rainfall } from "../src/server/rainfall";
import { assess, claim, getState, lockGrants, resetDrill, runKeeper, verifyAll, verifyHousehold } from "../src/server/relief";

function log(label: string, value: unknown): void {
  console.log(`${label}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
}

async function expectRefusal(label: string, task: () => Promise<unknown>, code: string): Promise<void> {
  try {
    await task();
  } catch (error) {
    if (error instanceof ReliefError && error.code === code) {
      log(label, `refused as expected (${code})`);
      return;
    }
    throw error;
  }
  throw new Error(`${label} was not refused`);
}

async function escrowFor(programme: string, household: string) {
  const state = await getState({ fresh: true });
  const escrow = state.escrows.find((entry) => entry.programmeId === programme && entry.householdId === household);
  if (!escrow) {
    throw new Error(`No ${programme} escrow for ${household}`);
  }
  return { escrow, state };
}

async function main(): Promise<void> {
  try {
    log("reset", await resetDrill());
    log("credentials", await verifyAll());
    await expectRefusal("duplicate ID", () => verifyHousehold("H-003", "JP-SYN-H001"), "identity.id-belongs-to-other");
    await expectRefusal("out of zone", () => verifyHousehold("H-006", "JP-SYN-H006"), "identity.out-of-zone");
    log("lock", await lockGrants());

    const first = await escrowFor("municipal", "H-001");
    await expectRefusal("claim before the oracle key", () => claim(first.escrow.id), "claim.noKey");

    const rain = await rainfall();
    log("rainfall", { totalMm: rain.totalMm, live: rain.live });
    log("assess", await assess({ ...DRILL_INPUT, rainfallMm: rain.totalMm }, rain.live));

    log("claim", await claim(first.escrow.id));
    await expectRefusal("second claim", () => claim(first.escrow.id), "claim.duplicate");
    const tranche = await escrowFor("prefectural", "H-001");
    await expectRefusal("prefectural before it opens", () => claim(tranche.escrow.id), "claim.notYet");

    const ngo = (await getState({ fresh: true })).escrows.filter((entry) => entry.programmeId === "ngo");
    const lastDeadline = Math.max(...ngo.map((entry) => entry.cancelAfter));
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const state = await getState({ fresh: true });
      if (state.ledgerNow > lastDeadline + 2) {
        break;
      }
      console.log(`waiting for the NGO window to close (${lastDeadline - state.ledgerNow}s)`);
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
    log("keeper", await runKeeper());

    const state = await getState({ fresh: true });
    console.log(
      JSON.stringify(
        {
          score: state.assessment?.score,
          keys: state.programmes.map((programme) => [programme.id, programme.key.released]),
          totals: state.programmes.map((programme) => ({ id: programme.id, ...programme.totals, wallet: programme.balance })),
          escrows: state.escrows.map((entry) => `${entry.programmeId}/${entry.householdId}/${entry.amount}/${entry.status}`),
        },
        null,
        2,
      ),
    );
  } finally {
    await closeClient();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ReliefError ? `${error.code} ${JSON.stringify(error.params)}` : error);
  process.exitCode = 1;
});
