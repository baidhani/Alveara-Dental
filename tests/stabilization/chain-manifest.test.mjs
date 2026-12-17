// ALV-N028 preflight G9 (brief R02, review G9-BRIEF-R02): the expected-step manifest and the complete-chain gate.
// Each refusal the brief lists has a negative control here, on synthetic reports (no chain run needed), plus the
// same-source-id collision the review asked for (several 3.12 tests with distinct step ids).

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { canonicalSha256, checkHarnessImports, checkRun, checkSpecs, loadManifest, specTests, summarize, validateManifest } from "../../scripts/chain/ChainManifest.mjs";
import { run } from "../../scripts/chain/Build-ChainEvidence.mjs";
import { loadTrackedExceptions, dispositionFindingIds } from "../../scripts/stabilization/trackedExceptions.mjs";

const step = (stepId, sourceId, file, extra = {}) => ({ stepId, stage: Number(stepId.slice(1, 3)), sourceId, file, titlePrefix: `[${stepId}] ${sourceId}`,
  status: "EXISTS_VERIFY", sourceRows: [], findingIds: [], titleFindingIds: [], ...extra });
const withSummary = (m) => ({ ...m, summary: summarize(m) });
const mini = () => withSummary({
  schema: "alveara.chain-manifest/1", blockingFindings: ["F-155"],
  steps: [
    step("S00.0010", "S-09a", "stage-00.spec.ts"),
    step("S02.0010", "2.02", "stage-02.spec.ts"),
    step("S04.0020", "3.12", "stage-04.spec.ts"),
    step("S04.0030", "3.12", "stage-04.spec.ts", { findingIds: ["F-155"], titleFindingIds: ["F-155"], findingAssertions: { "F-155": { state: "IN_PLACE" } } }),
    step("S10.0010", "8.01", "stage-10.spec.ts"),
  ],
  requirements: [],
});
const title = (s, rest = "does it") => `${s.titlePrefix} ${rest}${s.titleFindingIds.length ? ` (${s.titleFindingIds.join(", ")})` : ""}`;
/** A Playwright JSON report: one suite per file; tests start one second apart in the given order. */
function report(entries) {
  const suites = new Map();
  entries.forEach((e, i) => {
    if (!suites.has(e.file)) suites.set(e.file, { title: e.file, file: e.file, specs: [] });
    const results = e.noResult ? [] : [{ status: e.last ?? "passed", startTime: new Date(Date.UTC(2030, 0, 1, 9, 0, i)).toISOString() }];
    suites.get(e.file).specs.push({ title: e.title, file: e.file, tests: [{ status: e.status ?? "expected", expectedStatus: e.expectedStatus ?? "passed", results }] });
  });
  return { suites: [...suites.values()] };
}
const all = (m) => m.steps.map((s) => ({ file: s.file, title: title(s) }));
const full = { onlyStage: [], resumed: false };
const problems = (m, entries, meta = full, opts = {}) => checkRun(m, report(entries), meta, { runnerSteps: [], ...opts }).problems;

test("a complete run in manifest order passes", () => {
  const m = mini();
  assert.deepEqual(problems(m, all(m)), []);
  assert.equal(checkRun(m, report(all(m)), full).mode, "FULL");
});

test("negative controls: every incomplete, unordered or unexecuted run is refused", () => {
  const m = mini();
  const e = all(m);
  const has = (entries, re, meta, opts) => assert.ok(problems(m, entries, meta, opts).some((p) => re.test(p)), `expected ${re}: ${JSON.stringify(problems(m, entries, meta, opts))}`);
  has(e.filter((_, i) => i !== 2), /S04\.0020: expected but missing/);                                      // missing
  has([...e, e[1]], /S02\.0010: present 2 times/);                                                           // duplicate
  has([e[0], e[1], e[3], e[2], e[4]], /^order:/);                                                            // two steps swapped
  has([e[0], e[4], e[1], e[2], e[3]], /^order:/);                                                            // stage-10 before stage-02
  has(e.map((x, i) => (i === 1 ? { ...x, status: "skipped", noResult: true } : x)), /S02\.0010: not executed/); // skipped
  has(e.map((x, i) => (i === 1 ? { ...x, noResult: true } : x)), /S02\.0010: not executed/);                  // no result at all
  has(e.map((x, i) => (i === 1 ? { ...x, last: "interrupted" } : x)), /S02\.0010: interrupted/);              // interrupted
  has(e.map((x, i) => (i === 1 ? { ...x, expectedStatus: "failed" } : x)), /expected status 'failed'/);      // test.fail()
  has([], /the report is empty/);                                                                            // empty
  has(e.slice(0, 2), /expected but missing/);                                                                // partial report offered as FULL
  has([...e, { file: "stage-04.spec.ts", title: "3.12 a test with no step id" }], /no stable step id/);        // unidentified
  has([...e, { file: "stage-04.spec.ts", title: "[S04.0099] 3.12 unknown" }], /S04\.0099: not an expected step/); // extra
  has(e.map((x, i) => (i === 1 ? { ...x, file: "stage-03.spec.ts" } : x)), /S02\.0010: runs from stage-03/);  // wrong file
  has(e.map((x, i) => (i === 3 ? { ...x, title: "[S04.0030] 3.12 does it" } : x)), /blocking finding ids in the title \[\]/); // tag removed
  has(e.map((x, i) => (i === 2 ? { ...x, title: "[S04.0020] 3.12 does it (F-155)" } : x)), /S04\.0020: blocking finding ids/); // tag claimed, not proven
  has(e, /resumed run/, { onlyStage: [], resumed: true });                                                   // resumed
});

test("same source id, distinct stable ids: two 3.12 tests that swap or share an id are refused", () => {
  const m = mini();
  const e = all(m);
  const swapped = e.map((x, i) => (i === 2 ? { ...x, title: "[S04.0030] 3.12 does it (F-155)" } : i === 3 ? { ...x, title: "[S04.0020] 3.12 does it" } : x));
  assert.ok(problems(m, swapped).some((p) => /^order:/.test(p)));
  const shared = e.map((x, i) => (i === 3 ? { ...x, title: "[S04.0020] 3.12 does it" } : x));
  const p = problems(m, shared);
  assert.ok(p.some((x) => /S04\.0020: present 2 times/.test(x)) && p.some((x) => /S04\.0030: expected but missing/.test(x)), JSON.stringify(p));
});

test("a PARTIAL run expects only the built steps of its selected stages and is never certifiable", () => {
  const m = mini();
  m.steps[1].status = "TO_BUILD";
  const stage04 = all(m).filter((x) => x.file === "stage-04.spec.ts");
  const partial = { onlyStage: [0, 2, 4], resumed: false };
  // G9 R01: a selection that holds a TO_BUILD step is refused, so a partial run cannot hide it; leaving its stage out is the only way round it
  assert.ok(problems(m, [all(m)[0], ...stage04], partial).some((p) => /selected stages hold 1 TO_BUILD step\(s\): S02\.0010/.test(p)));
  assert.deepEqual(problems(m, [all(m)[0], ...stage04], { onlyStage: [0, 4], resumed: false }), []);
  assert.equal(checkRun(m, report([all(m)[0], ...stage04]), partial, { runnerSteps: [] }).mode, "PARTIAL");
  assert.ok(problems(m, [all(m)[0], ...stage04], partial, { strict: true, manifestSha256: "a", expectedManifestSha256: "a" }).some((p) => /strict certification needs a FULL run/.test(p)));
  assert.ok(problems(m, all(m).filter((_, i) => i !== 1)).some((p) => /1 are TO_BUILD/.test(p)), "a FULL run with an unbuilt step");
});

test("a strict run refuses a manifest that was not pinned or changed during the run", () => {
  const m = mini();
  assert.ok(problems(m, all(m), full, { strict: true, manifestSha256: "b", expectedManifestSha256: "a" }).some((p) => /manifest changed during the run/.test(p)));
  assert.ok(problems(m, all(m), full, { strict: true, manifestSha256: "b" }).some((p) => /not pinned/.test(p)));
  assert.deepEqual(problems(m, all(m), full, { strict: true, manifestSha256: "a", expectedManifestSha256: "a" }), []);
});

test("validateManifest refuses duplicate ids, unordered stages, dangling rows and untagged blocking findings", () => {
  const dup = mini(); dup.steps.push({ ...dup.steps[0] });
  assert.ok(validateManifest(dup).some((p) => /duplicate id/.test(p)));
  const unordered = mini(); unordered.steps.reverse();
  assert.ok(validateManifest(unordered).some((p) => /numeric order/.test(p)));
  const dangling = mini(); dangling.requirements.push({ rowId: "6.1:9.99", kind: "CHAIN", disposition: "CONSOLIDATED", consolidatedInto: ["9.99"] });
  assert.ok(validateManifest(dangling).some((p) => /consolidated into 9\.99/.test(p)));
  const untagged = mini(); untagged.steps[3].findingIds = [];
  assert.ok(validateManifest(untagged).some((p) => /F-155: no tagged step/.test(p)));
  const claimed = mini(); claimed.steps[2].titleFindingIds = ["F-155"];
  assert.ok(validateManifest(claimed).some((p) => /not IN_PLACE/.test(p)));
  assert.deepEqual(validateManifest(mini()), []);
});

test("checkSpecs refuses a built test whose manifest step still says TO_BUILD", () => {
  const m = mini(); m.steps[1].status = "TO_BUILD";
  const tests = all(m);
  assert.ok(checkSpecs(m, tests).some((p) => /S02\.0010: built in stage-02\.spec\.ts but the manifest still says TO_BUILD/.test(p)));
});

test("the committed manifest is valid, agrees with the register's blocking findings, and matches the committed chain specs", () => {
  const { manifest } = loadManifest();
  const register = loadTrackedExceptions(undefined, dispositionFindingIds());
  // G7 closure (2026-12-13): the manifest keeps covering every release-blocking finding, OPEN or CLOSED, because the strict Stage 2 chain must prove each one again.
  const blocking = register.entries.filter((e) => e.blocking).map((e) => e.findingId).sort();
  assert.deepEqual([...manifest.blockingFindings].sort(), blocking);
  assert.deepEqual(validateManifest(manifest, { blockingFindingIds: blocking }), []);
  assert.deepEqual(checkSpecs(manifest, specTests()), []);
  assert.equal(manifest.steps.length, new Set(manifest.steps.map((s) => s.stepId)).size);
});

test("the canonical hash ignores line endings", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "alv-manifest-"));
  try {
    writeFileSync(path.join(dir, "lf.json"), '{\n "a": 1\n}\n');
    writeFileSync(path.join(dir, "crlf.json"), '{\r\n "a": 1\r\n}\r\n');
    assert.equal(canonicalSha256(path.join(dir, "lf.json")), canonicalSha256(path.join(dir, "crlf.json")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the evidence builder turns manifest problems red, labels partial runs, and refuses strict mode without a manifest", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "alv-manifest-run-"));
  try {
    const w = (name, v) => { const f = path.join(dir, name); writeFileSync(f, JSON.stringify(v)); return f; };
    const m = mini();
    const manifest = w("manifest.json", m);
    const meta = { runId: "r", stage: 0, implementationSha: "x", schemaVersion: "1", resumed: false, clockMode: "injected", onlyStage: [] };
    const base = ["--runner", w("r.json", []), "--out", path.join(dir, "e.json")];   // the committed register (F-155 is an OPEN blocking entry there)
    const lines = [];
    const missing = run(["--playwright", w("p.json", report(all(m).slice(0, 3))), "--meta", w("m.json", meta), "--manifest", manifest, ...base], (l) => lines.push(l));
    assert.equal(missing, 1, lines.join("\n"));
    assert.ok(lines.some((l) => /^MANIFEST\s+S04\.0030: expected but missing/.test(l)), lines.join("\n"));
    const ok = run(["--playwright", w("p2.json", report(all(m))), "--meta", w("m2.json", meta), "--manifest", manifest, ...base], () => {});
    assert.equal(ok, 0);
    const pl = [];
    run(["--playwright", w("p3.json", report(all(m).filter((x) => x.file === "stage-00.spec.ts"))), "--meta", w("m3.json", { ...meta, onlyStage: [0] }), "--manifest", manifest, ...base], (l) => pl.push(l));
    assert.ok(pl.some((l) => /^PARTIAL run/.test(l)), pl.join("\n"));
    const sl = [];
    assert.equal(run(["--playwright", w("p4.json", report(all(m))), "--meta", w("m4.json", meta), "--require-no-blocking", ...base], (l) => sl.push(l)), 2);
    assert.ok(sl.some((l) => /--manifest is missing/.test(l)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// G9 readiness review R01 (2026-12-13): runner-proved steps, the summary, and the harness imports.
const runnerStep = (stepId, sourceId, runnerEvidence, requiredStages) => step(stepId, sourceId, null, { kind: "RUNNER", status: "BUILT", runnerEvidence, requiredStages, approval: "test" });
const withRunner = () => {
  const m = mini();
  m.steps.splice(1, 0, runnerStep("S00.0080", "S-01 to S-08", ["SCRIPTS", "CREATE", "CLEAN"], [0]), runnerStep("S00.0090", "E10", ["CHECKPOINT", "RESTORE", "E10"], [9, 14]));
  return withSummary(m);
};
const playwrightOnly = (m) => all(m).filter((x) => x.file !== null);
const ev = (...ids) => ids.map((stepId) => ({ stepId, title: `${stepId} done`, passed: true }));

test("runner-proved steps: a run carrying every named runner step passes; its browser tests are not expected for them", () => {
  const m = withRunner();
  assert.deepEqual(validateManifest(m), []);
  assert.deepEqual(problems(m, playwrightOnly(m), full, { runnerSteps: ev("SCRIPTS", "CREATE", "CHECKPOINT", "RESTORE", "E10", "CLEAN") }), []);
});

test("negative controls: missing, duplicated or absent runner evidence is refused", () => {
  const m = withRunner();
  const all6 = ["SCRIPTS", "CREATE", "CHECKPOINT", "RESTORE", "E10", "CLEAN"];
  for (const gone of all6) {
    const p = problems(m, playwrightOnly(m), full, { runnerSteps: ev(...all6.filter((x) => x !== gone)) });
    assert.ok(p.some((x) => x.includes(`runner evidence ${gone} is missing`)), `without ${gone}: ${p.join(" | ")}`);
  }
  assert.ok(problems(m, playwrightOnly(m), full, { runnerSteps: ev(...all6, "E10") }).some((x) => /runner evidence E10 is present 2 times/.test(x)));
  assert.ok(checkRun(m, report(playwrightOnly(m)), full).problems.some((x) => /runner-steps\.json\) were not given/.test(x)));
  // a PARTIAL run needs the evidence only when every stage it depends on is selected: stage 0 alone needs SCRIPTS/CREATE/CLEAN, not E10
  const stage0 = playwrightOnly(m).filter((x) => x.file === "stage-00.spec.ts");
  assert.deepEqual(problems(m, stage0, { onlyStage: [0], resumed: false }, { runnerSteps: ev("SCRIPTS", "CREATE", "CLEAN") }), []);
  assert.ok(problems(m, stage0, { onlyStage: [0], resumed: false }, { runnerSteps: ev("CREATE", "CLEAN") }).some((x) => /SCRIPTS is missing/.test(x)));
  // a browser test claiming a runner step's id is refused, and a runner step must not name a spec file
  assert.ok(checkSpecs(m, [...playwrightOnly(m), { file: "stage-00.spec.ts", title: "[S00.0090] E10 a dummy browser step" }]).some((x) => /is proved by the runner/.test(x)));
  const filed = withRunner(); filed.steps[1].file = "stage-00.spec.ts";
  assert.ok(validateManifest(filed).some((x) => /RUNNER step has no spec file/.test(x)));
  const bare = withRunner(); delete bare.steps[1].runnerEvidence; delete bare.steps[2].approval;
  assert.ok(validateManifest(bare).some((x) => /needs runnerEvidence/.test(x)));
  assert.ok(validateManifest(bare).some((x) => /must cite its approval/.test(x)));
});

test("negative control: a summary that does not match the steps is refused (it said 184 when there were 195)", () => {
  const m = withRunner();
  m.summary.steps = 184;
  assert.ok(validateManifest(m).some((x) => /summary\.steps: says 184, the manifest has 7/.test(x)));
  const status = withRunner(); status.steps[0].status = "TO_BUILD";
  assert.ok(validateManifest(status).some((x) => /summary\.stepsByStatus/.test(x)));
});

test("negative control: a stage spec that takes test from @playwright/test bypasses 14.e / 14.f and is refused", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "harness-imports-"));
  try {
    writeFileSync(path.join(dir, "stage-00.spec.ts"), 'import { test, expect } from "./harness";\ntest("[S00.0010] S-09a x", async () => {});\n');
    writeFileSync(path.join(dir, "stage-01.spec.ts"), 'import { test, expect } from "@playwright/test";\ntest("[S01.0010] 1.01 x", async () => {});\n');
    const p = checkHarnessImports(dir);
    assert.ok(p.some((x) => /stage-01\.spec\.ts: does not import test from \.\/harness/.test(x)));
    assert.ok(p.some((x) => /stage-01\.spec\.ts: imports test from @playwright\/test/.test(x)));
    assert.ok(!p.some((x) => x.startsWith("stage-00")));
    assert.deepEqual(checkHarnessImports(), [], "the committed specs all use the harness");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
