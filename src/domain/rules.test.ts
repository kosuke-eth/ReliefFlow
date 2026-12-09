import assert from "node:assert/strict";
import { test } from "node:test";
import { DRILL_INPUT, scoreDamage } from "./damage";
import { checkIdentity, householdById, HOUSEHOLDS } from "./households";
import { allocate, keyShouldOpen, programmeById, PROGRAMMES } from "./rules";

const municipal = programmeById("municipal")!;
const prefectural = programmeById("prefectural")!;
const ngo = programmeById("ngo")!;
const household = (id: string) => householdById(id)!;

test("drill inputs, including the Open-Meteo rainfall, score 89", () => {
  assert.equal(scoreDamage(DRILL_INPUT).score, 89);
});

test("inputs are clamped to 0..100", () => {
  assert.equal(scoreDamage({ floodExtentPct: 400, riverGaugeM: 99, rainfallMm: 9999, reportCount: 500 }).score, 100);
  assert.equal(scoreDamage({ floodExtentPct: -5, riverGaugeM: -1, rainfallMm: Number.NaN, reportCount: -3 }).score, 0);
});

test("severity tiers and the elderly top-up set the city amount", () => {
  assert.equal(allocate(municipal, household("H-003"), true).amount, 50);
  assert.equal(allocate(municipal, household("H-001"), true).amount, 100);
  assert.equal(allocate(municipal, household("H-005"), true).amount, 150);
  assert.equal(allocate(municipal, household("H-004"), true).amount, 150);
  assert.equal(allocate(municipal, household("H-002"), true).amount, 200);
});

test("the prefectural tranche skips minor damage", () => {
  assert.deepEqual(allocate(prefectural, household("H-003"), true), {
    programmeId: "prefectural",
    householdId: "H-003",
    amount: 0,
    reason: "not-in-category",
  });
  assert.equal(allocate(prefectural, household("H-002"), true).amount, 300);
});

test("the NGO window only covers elderly or destroyed homes", () => {
  assert.equal(allocate(ngo, household("H-001"), true).reason, "not-in-category");
  assert.equal(allocate(ngo, household("H-004"), true).amount, 100);
  assert.equal(allocate(ngo, household("H-005"), true).amount, 100);
});

test("unverified and out-of-zone households get nothing", () => {
  assert.equal(allocate(municipal, household("H-001"), false).reason, "not-verified");
  assert.equal(allocate(municipal, household("H-006"), true).reason, "out-of-zone");
});

test("drill totals per donor", () => {
  const totals = PROGRAMMES.map((programme) =>
    HOUSEHOLDS.reduce((sum, entry) => sum + allocate(programme, entry, true).amount, 0),
  );
  assert.deepEqual(totals, [650, 1000, 300]);
});

test("keys open only at or above each threshold", () => {
  assert.equal(keyShouldOpen(municipal, 40), true);
  assert.equal(keyShouldOpen(prefectural, 69), false);
  assert.equal(keyShouldOpen(ngo, 79), false);
  assert.equal(keyShouldOpen(ngo, null), false);
});

test("identity: one ID per household, Zone A only", () => {
  assert.deepEqual(checkIdentity("H-001", "jp-syn-h001"), { ok: true });
  assert.deepEqual(checkIdentity("H-003", "JP-SYN-H001"), { ok: false, reason: "id-belongs-to-other", other: "H-001" });
  assert.deepEqual(checkIdentity("H-001", "WRONG"), { ok: false, reason: "id-mismatch" });
  assert.deepEqual(checkIdentity("H-006", "JP-SYN-H006"), { ok: false, reason: "out-of-zone" });
});
