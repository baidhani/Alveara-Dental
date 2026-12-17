// ALV-N028 (owner order 2026-12-16): controls for the backend batches. The partition proof must reject a filter that selects another class's
// cases and a class it cannot prove exact; a batch report must be rejected when a case is missing, duplicated, unexpected, failed or the run
// aborted, or when the report itself is missing; the union must reject a missing batch, a case run in two batches and a case run in none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { listedCases, buildPartition, verifyPartition, checkTrxBatch, checkTrxUnion, checkListed, checkBatchIdentity, checkBatchPlan } from "../../scripts/stage2/backendBatches.mjs";

const NS = "Alveara.Api.Tests.";
const inventory = [
  `${NS}Alpha.One`, `${NS}Alpha.Two(x: 1)`, `${NS}Alpha.Two(x: 2)`,
  `${NS}AlphaBeta.Three`,                                   // a class whose name starts with another's: the trailing dot keeps the filters apart
  `${NS}Gamma.Four`, `${NS}Gamma.Five`,
];
const partition = () => buildPartition(inventory, { maxWeight: 4 });

const esc = (s) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function trx(results, { outcome = "Completed", counters } = {}) {
  const failed = results.filter(([, o]) => o !== "Passed").length;
  const c = counters ?? `total="${results.length}" executed="${results.length}" passed="${results.length - failed}" failed="${failed}" error="0" timeout="0" aborted="0" inconclusive="0" passedButRunAborted="0" notRunnable="0" notExecuted="0" disconnected="0"`;
  return `<TestRun><Results>${results.map(([n, o]) => `<UnitTestResult testName="${esc(n)}" outcome="${o ?? "Passed"}" />`).join("")}</Results>` +
    `<ResultSummary outcome="${outcome}"><Counters ${c} /></ResultSummary></TestRun>`;
}
const passed = (cases) => trx(cases.map((c) => [c, "Passed"]));

test("list-tests parsing keeps every listed case, in order, duplicates included", () => {
  assert.deepEqual(listedCases("x\nThe following Tests are available:\n    A.B.C\n    A.B.C\n    A.B.D(x: 1)\nnoise"), ["A.B.C", "A.B.C", "A.B.D(x: 1)"]);
});

test("the partition keeps classes whole, is proved exact, and its filters do not cross Alpha and AlphaBeta", () => {
  const p = partition();
  assert.deepEqual(verifyPartition(p, inventory), []);
  assert.equal(p.batches.flatMap((b) => b.classes).length, 3);
  const alpha = p.batches.find((b) => b.classes.includes(`${NS}Alpha`));
  assert.ok(alpha.filter.includes(`FullyQualifiedName~${NS}Alpha.`));
  assert.ok(!alpha.cases.includes(`${NS}AlphaBeta.Three`) || alpha.classes.includes(`${NS}AlphaBeta`));
});

test("control: a filter that also selects another batch's class is rejected", () => {
  const p = partition();
  p.batches[0].filter += `|FullyQualifiedName~${NS}Gamma.`;
  assert.ok(verifyPartition(p, inventory).some((x) => x.includes("filter")));
});

test("control: a filter without the trailing dot (Alpha would select AlphaBeta) is rejected", () => {
  const p = buildPartition(inventory, { maxWeight: 3 });
  const b = p.batches.find((x) => x.classes.includes(`${NS}Alpha`) && !x.classes.includes(`${NS}AlphaBeta`));
  assert.ok(b, "Alpha and AlphaBeta are in different batches at this size");
  b.filter = `FullyQualifiedName~${NS}Alpha`;
  assert.ok(verifyPartition(p, inventory).some((x) => x.includes(`${b.id} filter`)));
});

test("control: a nested or sub-namespace class cannot be proved exact; a changed inventory is detected", () => {
  const odd = [...inventory, `${NS}Outer+Inner.Six`];
  assert.ok(verifyPartition(buildPartition(odd, { maxWeight: 4 }), odd).some((x) => x.includes("not a top-level class")));
  assert.ok(verifyPartition(partition(), [...inventory, `${NS}Gamma.Seven`]).some((x) => x.includes("different inventory")));
});

test("a batch report with exactly its cases, all passed, passes", () => {
  const p = partition();
  for (const b of p.batches) assert.equal(checkTrxBatch(passed(b.cases), p, b.id).ok, true, b.id);
});

test("controls: a batch report is rejected when a case is missing, duplicated, unexpected or failed, the run aborted, or the report is missing", () => {
  const p = partition();
  const b = p.batches[0];
  const cases = b.cases;
  const other = p.batches[1].cases[0];
  const bad = {
    missing: passed(cases.slice(1)),
    duplicate: passed([...cases, cases[0]]),
    unexpected: passed([...cases, other]),
    failed: trx(cases.map((c, i) => [c, i === 0 ? "Failed" : "Passed"])),
    aborted: trx(cases.map((c) => [c, "Passed"]), { outcome: "Aborted" }),
    abortedCounter: trx(cases.map((c) => [c, "Passed"]), { counters: `total="${cases.length}" executed="${cases.length}" passed="${cases.length}" failed="0" aborted="1"` }),
    noReport: null,
  };
  for (const [name, text] of Object.entries(bad)) assert.equal(checkTrxBatch(text, p, b.id).ok, false, name);
  assert.equal(checkTrxBatch(passed(cases), p, "B99").ok, false, "unknown batch");
});

test("the union passes when every batch reports exactly its cases", () => {
  const p = partition();
  const r = checkTrxUnion(Object.fromEntries(p.batches.map((b) => [b.id, passed(b.cases)])), p);
  assert.equal(r.ok, true, r.problems.join("; "));
});

test("controls: the union rejects a missing batch, a case run in two batches, a case run in none, a failure and an aborted batch", () => {
  const p = partition();
  const good = () => Object.fromEntries(p.batches.map((b) => [b.id, passed(b.cases)]));
  const [b1, b2] = p.batches;
  const variants = {
    missingBatch: { ...good(), [b2.id]: null },
    twice: { ...good(), [b2.id]: passed([...b2.cases, b1.cases[0]]) },
    none: { ...good(), [b1.id]: passed(b1.cases.slice(1)) },
    failed: { ...good(), [b1.id]: trx(b1.cases.map((c, i) => [c, i === 0 ? "Failed" : "Passed"])) },
    aborted: { ...good(), [b2.id]: trx(b2.cases.map((c) => [c, "Passed"]), { outcome: "Aborted" }) },
  };
  for (const [name, reports] of Object.entries(variants)) assert.equal(checkTrxUnion(reports, p).ok, false, name);
});

const listing = (cases) => "Build started\nThe following Tests are available:\n" + cases.map((c) => "    " + c).join("\n") + "\n";

test("B-list: the discovered tests equal the frozen inventory; a missing case or a new class is rejected", () => {
  const p = partition();
  assert.equal(checkListed(listing(inventory), p).ok, true);
  assert.equal(checkListed(listing(inventory.slice(1)), p).ok, false, "missing");
  assert.equal(checkListed(listing([...inventory, `${NS}Delta.New`]), p).ok, false, "a class no filter selects");
  assert.equal(checkListed("no listing", p).ok, false, "empty");
});

const SHA = "a".repeat(40);
const build = { parts: { testAssembly: { "Alveara.Api.Tests.dll": "11", "Alveara.Api.dll": "22" } } };
const record = (over = {}) => ({ batch: "B01", candidate: SHA, headBefore: SHA, headAfter: SHA, recordedTestAssembly: build.parts.testAssembly,
  before: build.parts.testAssembly, after: build.parts.testAssembly, ...over });

test("batch identity: the candidate and the recorded test build before and after pass", () => {
  assert.equal(checkBatchIdentity(record(), build, SHA).ok, true);
});

test("controls: batch identity rejects a missing record, a refusal, another candidate, a moved HEAD and a changed build before or after", () => {
  const other = { "Alveara.Api.Tests.dll": "99", "Alveara.Api.dll": "22" };
  const bad = {
    noRecord: [null, build, SHA],
    refused: [record({ refused: ["the test assemblies differ"] }), build, SHA],
    otherCandidate: [record({ candidate: "b".repeat(40) }), build, SHA],
    headMoved: [record({ headAfter: "c".repeat(40) }), build, SHA],
    buildBefore: [record({ before: other }), build, SHA],
    buildAfter: [record({ after: other }), build, SHA],
    otherRecorded: [record({ recordedTestAssembly: other }), build, SHA],
    noWindowIdentity: [record(), { parts: {} }, SHA],
  };
  for (const [name, args] of Object.entries(bad)) assert.equal(checkBatchIdentity(...args).ok, false, name);
});

test("plan structure: batches before one union in the same window with a listing step; controls for each break", () => {
  const step = (id, window, type, expect = "P") => ({ id, window, check: { type, expect } });
  const good = [step("B-list", 1, "list-tests"), step("B01", 1, "trx-batch"), step("B02", 1, "trx-batch"), step("B-union", 1, "trx-union")];
  assert.equal(checkBatchPlan(good).ok, true);
  assert.equal(checkBatchPlan([good[0], good[1], good[3], good[2]]).ok, false, "batch after the union");
  assert.equal(checkBatchPlan([good[0], good[1], step("B02", 2, "trx-batch"), good[3]]).ok, false, "batch in another window");
  assert.equal(checkBatchPlan(good.slice(1)).ok, false, "no listing step");
  assert.equal(checkBatchPlan(good.slice(0, 3)).ok, false, "no union");
  assert.equal(checkBatchPlan([good[0], step("B01", 1, "trx-batch", "Q"), good[2], good[3]]).ok, false, "another partition");
});
