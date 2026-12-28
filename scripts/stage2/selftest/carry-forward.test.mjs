// RC-PRE-N013 Window 1 carry-forward self-test (SYNTHETIC: scratch git repositories and made-up window folders under the OS temp folder; no real run
// record is read or written). Not part of any Stage 2 plan step (R-2 runs tests/stabilization only).
//   node --test scripts/stage2/selftest/carry-forward.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync, readdirSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyCarryForward, planDifference, ENV_PATH, PLAN_PATH, SUCCESSOR_PLAN_PATH, PINNED_FILES } from "../carryForward.mjs";
import { checkStage2 } from "../stage2Checks.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const stage2Dir = path.resolve(here, "..");
const RECORD = "docs/design/evidence/RC-PRE-N013/carry-forward/W1-test.json";
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const scratch = mkdtempSync(path.join(tmpdir(), "alv-carry-forward-selftest-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));

const PLAN = {
  schema: "selftest", firstWindow: 1,
  steps: [
    { id: "E1", window: 1, env: {} }, { id: "R-5", window: 1, env: { PLAYWRIGHT_JSON_OUTPUT_NAME: "{S}\\reports\\R-5.json" } }, { id: "B01", window: 1, env: {} },
    { id: "E2", window: 2, kind: "exe", cwd: ".", command: "node -e 0", env: {}, capMinutes: 1, check: { type: "log" } },
    { id: "F-chrome", window: 2, kind: "exe", cwd: ".", command: "node -e 0", env: { ALV_E2E_BROWSER: "chrome" }, capMinutes: 1, check: { type: "log" } },
    { cwd: ".", env: {}, graceMinutes: 0, id: "X", window: 2, component: "S2-X", kind: "ps", script: "scripts\\Invoke-AccumulatedChain.ps1", args: ["-RequireNoBlocking"],
      check: { type: "chain", expect: "docs/design/evidence/RC-PRE-N013/expectations/X.json", clientIdentity: "{W1}\\reports\\build-identity.json" }, estimateMinutes: 27, capMinutes: 60 },
  ],
};
const PLAN_TEXT = JSON.stringify(PLAN, null, 1) + "\n";   // the plan generator's layout (one-space indent), as in the real plan
const X_ARGS = '   "args": [\n    "-RequireNoBlocking"\n   ],';
/** The one permitted change, applied to the text (default), or a variant for a negative control. */
const withSkip = (t) => t.replace(X_ARGS, '   "args": [\n    "-RequireNoBlocking",\n    "-SkipBuild"\n   ],');
const planWith = (mutate) => { const p = structuredClone(PLAN); mutate(p); return JSON.stringify(p, null, 1) + "\n"; };
const ENV = { note: "selftest", approvedImplementation: "0".repeat(40), versions: { edge: "159.0.4402.72", chrome: "159.0.8154.112", node: "v24.19.0" } };
const IDENTITY_PARTS = { chainHost: { "a.dll": "1".repeat(64) }, testAssembly: { "t.dll": "2".repeat(64) }, clientDist: { files: 11, buildSha256: "3".repeat(64) } };

let n = 0;
function write(root, rel, text) { const p = path.join(root, ...rel.split("/")); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text); }
function makeRepo() {
  const root = path.join(scratch, `repo${++n}`);
  mkdirSync(root);
  const git = (...a) => execFileSync("git", ["-c", "core.autocrlf=false", ...a], { cwd: root, encoding: "utf8", timeout: 60000 }).trim();
  git("init", "-q"); git("config", "user.email", "selftest@example.invalid"); git("config", "user.name", "selftest");
  write(root, PLAN_PATH, PLAN_TEXT);
  write(root, ENV_PATH, JSON.stringify(ENV, null, 1) + "\n");
  write(root, "src/Alveara.Api/Product.cs", "class Product {}\n");
  write(root, "tests/stabilization/a.test.mjs", "// window 1 test\n");
  write(root, "docs/design/evidence/RC-PRE-N013/expectations/B-list.txt", "Case.A\n");
  cpSync(stage2Dir, path.join(root, "scripts", "stage2"), { recursive: true });
  git("add", "-A"); git("commit", "-q", "-m", "source");
  return { root, git, source: git("rev-parse", "HEAD") };
}
function makeW1(source, { verdict = "PASS", dryRun = false, candidate = source, planSha, stepFail = false, run = `20261221-000000-w1-${String(++n).padStart(8, "0")}` } = {}) {
  const dir = path.join(scratch, run);
  mkdirSync(path.join(dir, "reports"), { recursive: true });
  writeFileSync(path.join(dir, "window.json"), JSON.stringify({ window: 1, run, candidate, planSha256: planSha, dryRun }) + "\n");
  writeFileSync(path.join(dir, "window-verdict.json"), JSON.stringify({ window: 1, run, dryRun, verdict, stoppedAt: verdict === "PASS" ? null : "B01" }) + "\n");
  writeFileSync(path.join(dir, "steps.jsonl"), ["E1", "R-5", "B01"].map((id) => JSON.stringify({ stepId: id, verdict: stepFail && id === "B01" ? "FAIL" : "PASS" })).join("\n") + "\n");
  writeFileSync(path.join(dir, "reports", "environment.json"), "{}\n");
  writeFileSync(path.join(dir, "reports", "build-identity.json"), JSON.stringify({ candidate: source, parts: IDENTITY_PARTS }) + "\n");
  writeFileSync(path.join(dir, "reports", "build-identity-end.json"), JSON.stringify({ candidate: source, parts: IDENTITY_PARTS }) + "\n");
  writeFileSync(path.join(dir, "reports", "leak-start.json"), "{\"databases\":[]}\n");
  writeFileSync(path.join(dir, "reports", "leak-end.json"), "{\"databases\":[]}\n");
  return { dir, run };
}
function pins(dir) { return Object.fromEntries(PINNED_FILES.map((rel) => [rel, sha256(readFileSync(path.join(dir, ...rel.split("/"))))])); }
/** The standard successor: the chrome pin .112 -> .113, the record, and one tooling file; `extra` changes more; `recordPatch` edits the record. */
function makeSuccessor(repo, w1, { extra = () => {}, recordPatch = (r) => r, to = "159.0.8154.113", commitRecord = true, successorPlan = withSkip } = {}) {
  const spText = successorPlan(PLAN_TEXT);
  write(repo.root, SUCCESSOR_PLAN_PATH, spText);
  const env = JSON.parse(readFileSync(path.join(repo.root, ...ENV_PATH.split("/")), "utf8"));
  env.versions.chrome = to;
  write(repo.root, ENV_PATH, JSON.stringify(env, null, 1) + "\n");
  write(repo.root, "scripts/stage2/carryForward.mjs", readFileSync(path.join(repo.root, "scripts", "stage2", "carryForward.mjs"), "utf8") + "// successor\n");
  const planSha = sha256(readFileSync(path.join(repo.root, ...PLAN_PATH.split("/"))));
  const changedByExtra = extra(repo) ?? [];
  const record = recordPatch({
    schema: "alv-rc-stage2-carry-forward/1", sourceLabel: "R04", successorLabel: "R05", sourceCandidate: repo.source, planSha256: planSha,
    successorPlan: { path: SUCCESSOR_PLAN_PATH, sha256: sha256(Buffer.from(spText, "utf8")), step: "X", appendArg: "-SkipBuild" },
    firstWindow: { run: w1.run, sha256: pins(w1.dir) },
    environmentChange: { path: ENV_PATH, versionKey: "chrome", from: "159.0.8154.112", to: "159.0.8154.113" },
    allowedChangedPaths: [ENV_PATH, SUCCESSOR_PLAN_PATH, RECORD, "scripts/stage2/carryForward.mjs", ...changedByExtra],
  });
  write(repo.root, RECORD, JSON.stringify(record, null, 1) + "\n");
  if (commitRecord) repo.git("add", "-A"); else { repo.git("add", "-A"); repo.git("rm", "-q", "--cached", RECORD); }
  repo.git("commit", "-q", "-m", "successor");
  return repo.git("rev-parse", "HEAD");
}
function setup(opts = {}, w1opts = {}) {
  const repo = makeRepo();
  const planSha = sha256(readFileSync(path.join(repo.root, ...PLAN_PATH.split("/"))));
  const w1 = makeW1(repo.source, { planSha, ...w1opts });
  if (opts.beforeSuccessor) opts.beforeSuccessor(w1);
  const successor = makeSuccessor(repo, w1, opts);
  const verify = (over = {}) => verifyCarryForward({ repo: repo.root, recordPath: RECORD, successor, firstWindowFolder: w1.dir, planPath: path.join(repo.root, ...SUCCESSOR_PLAN_PATH.split("/")), ...over });
  return { repo, w1, successor, verify };
}
const refused = (v, pattern) => { assert.equal(v.ok, false, "expected a refusal"); assert.ok(v.problems.some((p) => pattern.test(p)), `no problem matches ${pattern}: ${v.problems.join(" | ")}`); };

test("SYNTHETIC accept: unchanged window 1 inputs, the intact R04 PASS and the authorized chrome .112 -> .113 change", () => {
  const { verify, repo, w1 } = setup();
  const v = verify();
  assert.deepEqual(v.problems, []);
  assert.equal(v.ok, true);
  assert.match(v.summary, new RegExp(`^Window 1 accepted from R04 \\(run ${w1.run} on ${repo.source}\\)$`));
});
test("SYNTHETIC reject: a changed product file", () => {
  const { verify } = setup({ extra: (r) => { write(r.root, "src/Alveara.Api/Product.cs", "class Product { int x; }\n"); return []; } });
  refused(verify(), /not allowed by the record: src\/Alveara\.Api\/Product\.cs/);
});
test("SYNTHETIC reject: a product file even when the record lists it", () => {
  const { verify } = setup({ extra: (r) => { write(r.root, "src/Alveara.Api/Product.cs", "class Product { int x; }\n"); return ["src/Alveara.Api/Product.cs"]; } });
  refused(verify(), /a carry-forward may never change/);
});
test("SYNTHETIC reject: a changed window 1 test source", () => {
  const { verify } = setup({ extra: (r) => { write(r.root, "tests/stabilization/a.test.mjs", "// changed\n"); return []; } });
  refused(verify(), /tests\/stabilization\/a\.test\.mjs/);
});
test("SYNTHETIC reject: a changed expectation", () => {
  const { verify } = setup({ extra: (r) => { write(r.root, "docs/design/evidence/RC-PRE-N013/expectations/B-list.txt", "Case.B\n"); return []; } });
  refused(verify(), /B-list\.txt/);
});
test("SYNTHETIC reject: a changed plan (window 1 commands)", () => {
  const { verify } = setup({ extra: (r) => { write(r.root, PLAN_PATH, JSON.stringify({ ...PLAN, note: "x" }, null, 1) + "\n"); return []; } });
  refused(verify(), /stage2-plan\.json/);
});
// Option A: the one permitted plan difference.
test("SYNTHETIC plan: the exact -SkipBuild change passes as content and bytes", () => {
  assert.deepEqual(planDifference(PLAN_TEXT, withSkip(PLAN_TEXT)), []);
});
const planRefused = (successorPlan, pattern) => refused(setup({ successorPlan }).verify(), pattern);
test("SYNTHETIC reject: a different flag on X", () => planRefused((t) => t.replace(X_ARGS, '   "args": [\n    "-RequireNoBlocking",\n    "-SkipTests"\n   ],'), /must have -SkipBuild exactly once/));
test("SYNTHETIC reject: a duplicate -SkipBuild", () => planRefused((t) => t.replace(X_ARGS, '   "args": [\n    "-RequireNoBlocking",\n    "-SkipBuild",\n    "-SkipBuild"\n   ],'), /exactly once/));
test("SYNTHETIC reject: -SkipBuild not appended last", () => planRefused((t) => t.replace(X_ARGS, '   "args": [\n    "-SkipBuild",\n    "-RequireNoBlocking"\n   ],'), /must be the last argument/));
test("SYNTHETIC reject: a changed X cap", () => planRefused(() => planWith((p) => { const x = p.steps.find((s) => s.id === "X"); x.args.push("-SkipBuild"); x.capMinutes = 90; }), /does not give the original plan's content/));
test("SYNTHETIC reject: a changed X expectation", () => planRefused(() => planWith((p) => { const x = p.steps.find((s) => s.id === "X"); x.args.push("-SkipBuild"); x.check.expect = "docs/design/evidence/RC-PRE-N013/expectations/X2.json"; }), /does not give the original plan's content/));
test("SYNTHETIC reject: a change to another step", () => planRefused((t) => withSkip(t).replace('"id": "F-chrome"', '"id": "F-chrome2"'), /does not give the original plan's content/));
test("SYNTHETIC reject: the same content reformatted (bytes differ)", () => planRefused((t) => JSON.stringify(JSON.parse(withSkip(t)), null, 2) + "\n", /bytes are not the original/));
test("SYNTHETIC reject: no plan change at all (the successor plan equals the original)", () => planRefused((t) => t, /must have -SkipBuild exactly once/));
test("SYNTHETIC reject: a successor plan hash that does not match the record", () => {
  refused(setup({ recordPatch: (r) => ({ ...r, successorPlan: { ...r.successorPlan, sha256: "d".repeat(64) } }) }).verify(), /the successor plan hashes to .*, the record pins d+/);
});
test("SYNTHETIC reject: a record whose successorPlan names another change", () => {
  refused(setup({ recordPatch: (r) => ({ ...r, successorPlan: { ...r.successorPlan, appendArg: "-SkipTests" } }) }).verify(), /must be docs\/design\/evidence\/RC-PRE-N013\/stage2-plan-R05-w2\.json with -SkipBuild appended to step X/);
});
test("SYNTHETIC reject: window 2 run with the original plan instead of the successor plan", () => {
  const s = setup();
  refused(s.verify({ planPath: path.join(s.repo.root, ...PLAN_PATH.split("/")) }), /the plan in use hashes to .*, the record pins the successor plan/);
});
test("SYNTHETIC reject: a mismatched original plan hash in the record", () => {
  refused(setup({ recordPatch: (r) => ({ ...r, planSha256: "c".repeat(64) }) }).verify(), /the source .*stage2-plan\.json hashes to/);
});
test("SYNTHETIC integrated: under a carry-forward window 1 must carry the original plan hash", () => {
  const carry = { ok: true, problems: [], sourceCandidate: A, successorCandidate: B, firstWindowPlanSha256: "p0", summary: "s" };
  const r = checkStage2(plan2, "p", [win(1, A), win(2, B)], carry);
  assert.ok(r.problems.some((p) => /window 1 .*plan p, the frozen plan is p0/.test(p)), r.problems.join(" | "));
});
test("SYNTHETIC reject: an environment change beyond the chrome pin", () => {
  const { verify } = setup({ extra: (r) => { const e = JSON.parse(readFileSync(path.join(r.root, ...ENV_PATH.split("/")), "utf8")); e.versions.edge = "160.0.0.1"; write(r.root, ENV_PATH, JSON.stringify(e, null, 1) + "\n"); return []; } });
  refused(verify(), /differs in more than versions\.chrome/);
});
test("SYNTHETIC reject: an unapproved browser version", () => {
  const { verify } = setup({ to: "159.0.8154.114" });
  refused(verify(), /pins chrome 159\.0\.8154\.114, the record authorizes 159\.0\.8154\.113/);
});
test("SYNTHETIC reject: a version key that is not a browser", () => {
  const { verify } = setup({ recordPatch: (r) => ({ ...r, environmentChange: { ...r.environmentChange, versionKey: "node" } }) });
  refused(verify(), /not a browser pin/);
});
test("SYNTHETIC reject: a failed window 1 run", () => { refused(setup({}, { verdict: "FAIL" }).verify(), /verdict is FAIL/); });
test("SYNTHETIC reject: a dry-run window 1 run", () => { refused(setup({}, { dryRun: true }).verify(), /dry run/); });
test("SYNTHETIC reject: a window 1 run on another candidate", () => { refused(setup({}, { candidate: "f".repeat(40) }).verify(), /not the source/); });
test("SYNTHETIC reject: a window 1 run on another plan", () => { refused(setup({}, { planSha: "e".repeat(64) }).verify(), /used plan/); });
test("SYNTHETIC reject: a window 1 step that did not pass", () => { refused(setup({}, { stepFail: true }).verify(), /step B01 verdict FAIL/); });
test("SYNTHETIC reject: a window 1 build identity edited after the record pinned it", () => {
  const s = setup();
  writeFileSync(path.join(s.w1.dir, "reports", "build-identity.json"), JSON.stringify({ candidate: s.repo.source, parts: { ...IDENTITY_PARTS, clientDist: { files: 11, buildSha256: "4".repeat(64) } } }) + "\n");
  refused(s.verify(), /build-identity\.json hashes to/);
});
test("SYNTHETIC reject: a different window 1 folder than the record's run", () => {
  const s = setup();
  const other = makeW1(s.repo.source, { planSha: s.verify().record.planSha256 });
  refused(s.verify({ firstWindowFolder: other.dir }), /is not the record's run/);
});
test("SYNTHETIC reject: a record that is not committed in the successor", () => { refused(setup({ commitRecord: false }).verify(), /not committed in the successor/); });
test("SYNTHETIC reject: the source itself as successor (its commit has no record)", () => { const s = setup(); refused(s.verify({ successor: s.repo.source }), /not committed in the successor/); });

// The integrated check (stage2Checks.checkStage2) with and without a carry-forward.
const plan2 = { steps: PLAN.steps };
const win = (n, candidate, parts = IDENTITY_PARTS, extra = {}) => ({
  folder: `w${n}`, record: { window: n, run: `run-w${n}`, candidate, planSha256: "p", ...extra }, verdict: { verdict: "PASS", dryRun: false, endedUtc: `2026-12-2${n}T00:00:00Z` },
  steps: PLAN.steps.filter((s) => s.window === n).map((s) => ({ stepId: s.id, verdict: "PASS", startedUtc: `2026-12-2${n}T00:00:00Z` })), identity: { candidate, parts },
});
const A = "a".repeat(40), B = "b".repeat(40);
test("SYNTHETIC integrated: the normal same-candidate path still passes", () => {
  const r = checkStage2(plan2, "p", [win(1, A), win(2, A)]);
  assert.equal(r.ok, true, r.problems.join(" | "));
  assert.match(r.summary, new RegExp(`on ${A}$`));
});
test("SYNTHETIC integrated: a different candidate is refused without a carry-forward", () => {
  const r = checkStage2(plan2, "p", [win(1, A), win(2, B)]);
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => /candidate b+, window 1 ran a+/.test(p)));
});
test("SYNTHETIC integrated: an accepted carry-forward passes and names both runs and their real candidates", () => {
  const carry = { ok: true, problems: [], sourceCandidate: A, successorCandidate: B, firstWindowPlanSha256: "p0", summary: `Window 1 accepted from R04 (run run-w1 on ${A})` };
  const r = checkStage2(plan2, "p", [win(1, A, IDENTITY_PARTS, { planSha256: "p0" }), win(2, B)], carry);
  assert.equal(r.ok, true, r.problems.join(" | "));
  assert.match(r.summary, /Window 1 accepted from R04 \(run run-w1 on a+\); window 2 run run-w2 on b+$/);
});
test("SYNTHETIC integrated: a carry-forward with a changed build artifact is refused", () => {
  const carry = { ok: true, problems: [], sourceCandidate: A, successorCandidate: B, summary: "s" };
  const r = checkStage2(plan2, "p", [win(1, A), win(2, B, { ...IDENTITY_PARTS, chainHost: { "a.dll": "9".repeat(64) } })], carry);
  assert.ok(r.problems.some((p) => /build identity of window 2 differs from window 1/.test(p)));
});
test("SYNTHETIC integrated: a refused carry-forward fails the stage", () => {
  const carry = { ok: false, problems: ["x refused"], sourceCandidate: A, successorCandidate: B, summary: "refused" };
  const r = checkStage2(plan2, "p", [win(1, A), win(2, B)], carry);
  assert.ok(r.problems.includes("carry-forward: x refused"));
});
test("SYNTHETIC integrated: window 2 on a third candidate is refused under a carry-forward", () => {
  const carry = { ok: true, problems: [], sourceCandidate: A, successorCandidate: B, summary: "s" };
  const r = checkStage2(plan2, "p", [win(1, A), win(2, "c".repeat(40))], carry);
  assert.ok(r.problems.some((p) => /the carry-forward expects b+/.test(p)));
});

// The driver (Invoke-Stage2Window.ps1, copied into the scratch repository) in -DryRun mode.
function driver(s, args, planRel = SUCCESSOR_PLAN_PATH) {
  const out = path.join(scratch, `out${++n}`);
  mkdirSync(out);
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(s.repo.root, "scripts", "stage2", "Invoke-Stage2Window.ps1"),
    "-Window", "2", "-Plan", path.join(s.repo.root, ...planRel.split("/")), "-OutRoot", out, "-FirstWindowFolder", s.w1.dir, "-DryRun", ...args], { encoding: "utf8", timeout: 120000 });
  const folders = readdirSync(out);
  const record = folders.length ? JSON.parse(readFileSync(path.join(out, folders[0], "window.json"), "utf8").replace(/^\uFEFF/, "")) : null;
  return { code: r.status, text: `${r.stdout}${r.stderr}`, record };
}
test("SYNTHETIC driver: a different candidate without -CarryForward is refused before anything runs", () => {
  const s = setup();
  const d = driver(s, ["-Candidate", s.successor], PLAN_PATH);
  assert.notEqual(d.code, 0);
  assert.match(d.text, /The first window ran on [0-9a-f]{40}, not on/);
  assert.equal(d.record, null);
});
test("SYNTHETIC driver: -CarryForward with a valid record dry-runs and records what window 1 was accepted from", () => {
  const s = setup();
  const d = driver(s, ["-Candidate", s.successor, "-CarryForward", RECORD]);
  assert.equal(d.code, 0, d.text);
  assert.match(d.text, /PASS carry-forward: Window 1 accepted from R04/);
  assert.equal(d.record.candidate, s.successor);
  assert.equal(d.record.carryForward.sourceCandidate, s.repo.source);
  assert.equal(d.record.carryForward.firstWindowRun, s.w1.run);
  assert.equal(d.record.carryForward.note, "Window 1 accepted from R04");
});
test("SYNTHETIC driver: -CarryForward with a refused record stops before anything runs", () => {
  const s = setup({ to: "159.0.8154.114" });
  const d = driver(s, ["-Candidate", s.successor, "-CarryForward", RECORD]);
  assert.notEqual(d.code, 0);
  assert.match(d.text, /carry-forward .* was refused/);
  assert.equal(d.record, null);
});
test("SYNTHETIC driver: the same candidate without -CarryForward still dry-runs, with no carryForward in window.json", () => {
  const repo = makeRepo();
  const planSha = sha256(readFileSync(path.join(repo.root, ...PLAN_PATH.split("/"))));
  const w1 = makeW1(repo.source, { planSha });
  const d = driver({ repo, w1 }, ["-Candidate", repo.source], PLAN_PATH);
  assert.equal(d.code, 0, d.text);
  assert.equal(d.record.carryForward, undefined);
});
