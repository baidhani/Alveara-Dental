// ALV-N028 Stage 1 (F-3): the Stage 2 evaluator's checks, with the negative controls the contract R01 review requires:
// zero matched tests, missing and extra tests, one missing method behind a passing total, a missing report, an abort, a changed named skip, a missing component,
// a lowered walkthrough count, a flaky result, a leak and a non-strict chain.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  methodIdentity, parseListTests, checkTrx, checkVitest, checkPlaywright, checkNodeJunit, checkChain, checkLog, compareLeak, checkWindow, checkStage2,
} from "../../scripts/stage2/stage2Checks.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const trx = readFileSync(new URL("../../docs/design/evidence/ALV-N028/g8/trx/G8R02_backend_G3b.trx", import.meta.url), "utf8");
const trxMethods = [...new Set([...trx.matchAll(/<UnitTestResult [^>]*testName="([^"]*)"/g)].map((m) => methodIdentity(m[1].replace(/&quot;/g, '"'))))].sort();

test("method identity drops the parameter list; list-tests parsing gives unique methods", () => {
  assert.equal(methodIdentity('Ns.C.M(x: "a(b)", y: 2)'), "Ns.C.M");
  const listed = "Build started\nThe following Tests are available:\n    Ns.C.M(x: 1)\n    Ns.C.M(x: 2)\n    Ns.C.N\nnoise\n";
  assert.deepEqual(parseListTests(listed), ["Ns.C.M", "Ns.C.N"]);
  assert.deepEqual(parseListTests("no header here\n    Ns.C.M"), []);
});

test("backend: the real G3b trx passes against its own method set", () => {
  const r = checkTrx(trx, trxMethods);
  assert.equal(r.ok, true, r.problems.join("; "));
  assert.ok(trxMethods.length >= 2);
});

test("backend negative controls: missing report, zero results, missing method behind a passing total, extra method, abort, failure", () => {
  assert.equal(checkTrx("", trxMethods).ok, false);
  const empty = trx.replace(/<UnitTestResult [\s\S]*?<\/UnitTestResult>|<UnitTestResult [^>]*\/>/g, "");
  assert.ok(checkTrx(empty, trxMethods).problems.some((p) => /zero test results/.test(p)));
  // one expected method missing although the run "passed" with as many results as before (a theory row could hide it)
  const r1 = checkTrx(trx, [...trxMethods, "Alveara.Api.Tests.Ghost.Method_that_did_not_run"]);
  assert.equal(r1.ok, false);
  assert.ok(r1.problems.some((p) => /expected method has no result: .*Ghost/.test(p)));
  const r2 = checkTrx(trx, trxMethods.slice(1));
  assert.ok(r2.problems.some((p) => /unexpected method/.test(p)));
  const aborted = trx.replace('<ResultSummary outcome="Completed">', '<ResultSummary outcome="Aborted">');
  assert.ok(checkTrx(aborted, trxMethods).problems.some((p) => /Aborted/.test(p)));
  const failed = trx.replace('outcome="Passed"', 'outcome="Failed"');
  assert.ok(checkTrx(failed, trxMethods).problems.some((p) => /not passed/.test(p)));
});

const vjson = (tests) => ({ success: true, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0, numFailedTestSuites: 0,
  testResults: [{ name: repo + "src/alveara-client/src/a.test.ts", assertionResults: tests.map(([n, s]) => ({ fullName: n, status: s ?? "passed" })) }] });
const vexp = { files: ["src/alveara-client/src/a.test.ts"], tests: [{ file: "src/alveara-client/src/a.test.ts", name: "one" }, { file: "src/alveara-client/src/a.test.ts", name: "two" }] };

test("vitest: exact identities pass; zero tests, a missing test, an extra test, a skip and a missing report fail", () => {
  assert.equal(checkVitest(vjson([["one"], ["two"]]), repo, vexp).ok, true);
  assert.equal(checkVitest(null, repo, vexp).ok, false);
  assert.equal(checkVitest({ ...vjson([]), testResults: [] }, repo, vexp).ok, false);
  assert.ok(checkVitest(vjson([["one"]]), repo, vexp).problems.some((p) => /missing: .* two/.test(p)));
  assert.ok(checkVitest(vjson([["one"], ["two"], ["three"]]), repo, vexp).problems.some((p) => /unexpected: .* three/.test(p)));
  assert.equal(checkVitest(vjson([["one"], ["two", "skipped"]]), repo, vexp).ok, false);
});

const pw = (tests, stats = {}) => ({ stats: { unexpected: 0, flaky: 0, ...stats }, errors: [],
  suites: [{ title: "a.spec.ts", file: "a.spec.ts", specs: tests.map(([title, status, results]) => ({ title, file: "a.spec.ts", tests: [{ projectName: "desktop", status: status === "flaky" ? "flaky" : "expected", results: results ?? [{ status: status === "flaky" ? "passed" : status }] }] })) }] });
const pexp = { tests: [{ project: "desktop", file: "a.spec.ts", title: "shows", status: "passed" }, { project: "desktop", file: "a.spec.ts", title: "capture", status: "skipped" }] };

test("Playwright: exact identities and statuses pass; a changed named skip, a lowered count, a flaky test, a missing report and zero tests fail", () => {
  assert.equal(checkPlaywright(pw([["shows", "passed"], ["capture", "skipped"]]), pexp).ok, true);
  // the named skip changed: the capture test ran, and another test was skipped instead
  assert.equal(checkPlaywright(pw([["shows", "skipped"], ["capture", "passed"]]), pexp).ok, false);
  assert.ok(checkPlaywright(pw([["shows", "passed"]]), pexp).problems.some((p) => /missing: .*capture/.test(p)));
  const flaky = checkPlaywright(pw([["shows", "flaky", [{ status: "failed" }, { status: "passed" }]], ["capture", "skipped"]], { flaky: 1 }), pexp);
  assert.ok(flaky.problems.some((p) => /flaky/.test(p)));
  assert.equal(checkPlaywright(null, pexp).ok, false);
  assert.ok(checkPlaywright(pw([]), pexp).problems.some((p) => /zero tests/.test(p)));
});

test("node junit: exact identities pass; a missing test and a failure fail", () => {
  const xml = (rows) => `<testsuites>${rows.map(([n, body]) => body ? `<testcase name="${n}" file="C:\\r\\tests\\x.test.mjs">${body}</testcase>` : `<testcase name="${n}" file="C:\\r\\tests\\x.test.mjs"/>`).join("")}</testsuites>`;
  const exp = { tests: [{ file: "tests/x.test.mjs", name: "a", status: "passed" }, { file: "tests/x.test.mjs", name: "b", status: "skipped" }] };
  assert.equal(checkNodeJunit(xml([["a"], ["b", "<skipped/>"]]), exp).ok, true);
  assert.equal(checkNodeJunit(xml([["a"]]), exp).ok, false);
  assert.equal(checkNodeJunit(xml([["a", "<failure/>"], ["b", "<skipped/>"]]), exp).ok, false);
  assert.equal(checkNodeJunit("", exp).ok, false);
});

const chainEv = () => ({ label: "FRESH", exitCode: 0, counts: { PASS: 2, FAIL: 0, TRACKED_EXCEPTION: 0, SKIPPED_BLOCKED: 0 },
  manifestCheck: { mode: "FULL", manifestSha256: "m", problems: [] },
  records: [{ stepId: "S00.0010", outcome: "PASS", implementationSha: "c" }, { stepId: "S00.0020", outcome: "PASS", implementationSha: "c" }] });
const chainExp = { counts: { PASS: 2, FAIL: 0, TRACKED_EXCEPTION: 0, SKIPPED_BLOCKED: 0 }, manifestSha256: "m", records: [{ stepId: "S00.0010", outcome: "PASS" }, { stepId: "S00.0020", outcome: "PASS" }] };
const chainIn = (over = {}) => ({ evidence: chainEv(), meta: { resumed: false, onlyStage: [], clockMode: "injected", implementationSha: "c" }, clientBuild: { commit: "c" }, log: "Evidence builder switches: --manifest x --expect-manifest-sha m --require-no-blocking", ...over });

test("chain: a strict FULL run on the candidate passes; non-strict, resumed, partial, other build, missing step all fail", () => {
  assert.equal(checkChain(chainIn(), chainExp, "c").ok, true);
  assert.ok(checkChain(chainIn({ log: "Evidence builder switches: --manifest x" }), chainExp, "c").problems.some((p) => /strict/.test(p)));
  assert.equal(checkChain(chainIn({ meta: { resumed: true, onlyStage: [], clockMode: "injected", implementationSha: "c" } }), chainExp, "c").ok, false);
  assert.equal(checkChain(chainIn({ meta: { resumed: false, onlyStage: [3], clockMode: "injected", implementationSha: "c" } }), chainExp, "c").ok, false);
  assert.equal(checkChain(chainIn({ clientBuild: { commit: "other" } }), chainExp, "c").ok, false);
  const ev = chainEv(); ev.records.pop(); ev.counts.PASS = 1;
  assert.equal(checkChain(chainIn({ evidence: ev }), chainExp, "c").ok, false);
  assert.equal(checkChain(chainIn({ evidence: null }), chainExp, "c").ok, false);
});

test("log: exit code, an abort line and a thrown script fail even with exit 0", () => {
  assert.equal(checkLog("all good", { exitCode: 0 }).ok, true);
  assert.equal(checkLog("all good", { exitCode: 1 }).ok, false);
  assert.equal(checkLog("Passed!\nTest Run Aborted.", { exitCode: 0 }).ok, false);
  assert.equal(checkLog("STEP-THREW: The variable '$TestData' cannot be retrieved", { exitCode: 0 }).ok, false);
});

test("leak: identical inventories pass; a new database, a removed item and an allowed evidence folder are told apart", () => {
  const inv = (dbs, folders = ["walkthrough-output"]) => ({ files: [{ name: "AlveraTemplate_a.bak" }], databases: dbs.map((name) => ({ name })), logins: [], folders, runFolders: [] });
  assert.equal(compareLeak(inv(["AlveraTest_1"]), inv(["AlveraTest_1"])).ok, true);
  assert.ok(compareLeak(inv(["AlveraTest_1"]), inv(["AlveraTest_1", "AlveraWalk_x"])).problems.some((p) => /new database: AlveraWalk_x/.test(p)));
  assert.ok(compareLeak(inv(["AlveraTest_1"]), inv([])).problems.some((p) => /removed/.test(p)));
  assert.equal(compareLeak(inv([]), inv([], ["walkthrough-output", "alv-n028-stage2"]), ["alv-n028-stage2"]).ok, true);
  assert.equal(compareLeak(null, inv([])).ok, false);
});

test("window: a missing component or a failed step fails the window", () => {
  const plan = [{ id: "R-1" }, { id: "C-1" }];
  assert.equal(checkWindow(plan, [{ stepId: "R-1", verdict: "PASS" }, { stepId: "C-1", verdict: "PASS" }]).ok, true);
  assert.ok(checkWindow(plan, [{ stepId: "R-1", verdict: "PASS" }]).problems.some((p) => /C-1 has no record/.test(p)));
  assert.equal(checkWindow(plan, [{ stepId: "R-1", verdict: "PASS" }, { stepId: "C-1", verdict: "FAIL" }]).ok, false);
});

// ---- R02 additions: the secrets scan (S-8), the log-content rules and the integrity of the generated plan.
import { scanText } from "../../scripts/stage2/SecretScan.mjs";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

test("secret scan: every credential shape is found; ordinary run output is not", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9" + "x".repeat(10) + ".eyJzdWIiOiIxMjM0NTY3ODkwIn0";
  const cases = {
    jwt, private_key: "-----BEGIN RSA PRIVATE KEY-----", password_assignment: "Server=.;Password=hunter22;",
    chain_clock_header: "X-Chain-Clock: abcdef0123456789", bearer: "Authorization: Bearer " + "a".repeat(30),
    cookie_header: "Set-Cookie: session=abcdefgh12345678", aspnet_cookie: ".AspNetCore.Identity.Application=" + "A".repeat(20),
    otpauth: "otpauth://totp/Alveara:x?secret=JBSWY3DPEHPK3PXP", token_hex: "token=" + "ab".repeat(32),
    dataprotection_key: '<key id="x" version="1"><descriptor><masterKey p4:requiresEncryption="true"><value>AAAA</value></masterKey></descriptor></key>',
  };
  for (const [kind, text] of Object.entries(cases)) assert.ok(scanText(text).includes(kind), kind);
  assert.deepEqual(scanText("  ok 12 practice time > shows the clinic's day (1.2s)\nRun flags: config playwright.auth.config.ts; clock control off\n" + "f".repeat(64)), []);
});

const plan = JSON.parse(readFileSync(path.join(repo, "docs/design/evidence/ALV-N028/stage1/stage2-plan.json"), "utf8"));
test("plan: current with the contract, unique ids, a cap on every step, every expectation file present (G and R-2 are frozen with the rehearsal)", () => {
  const r = spawnSync(process.execPath, [path.join(repo, "scripts/stage2/BuildStage2Plan.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout);
  const ids = plan.steps.map((s) => `${s.window}:${s.id}`);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of plan.steps) {
    assert.ok(s.capMinutes > 0, s.id);
    if (s.check.expect) assert.ok(existsSync(path.join(repo, s.check.expect)), `${s.id}: ${s.check.expect}`);
    if (s.script) assert.ok(existsSync(path.join(repo, s.script)), `${s.id}: ${s.script}`);
  }
  assert.equal(plan.steps.filter((s) => s.window === 2 && s.component === "S2-W").length, 63);
});

test("plan: builds precede every -SkipBuild run, each run has its own report and output folder, the chain is strict and whole", () => {
  for (const w of [1, 2]) {
    const ws = plan.steps.filter((s) => s.window === w);
    assert.equal(ws[0].id, `E${w}`, "S2-E first");
    assert.equal(ws.at(-1).id, `S${w}`, "secret scan last");
    const firstSkip = ws.findIndex((s) => (s.args ?? []).includes("-SkipBuild"));
    const identityAt = ws.findIndex((s) => s.id === "build-identity");
    if (firstSkip >= 0) assert.ok(identityAt >= 0 && identityAt < firstSkip, `window ${w}: build identity before the first -SkipBuild`);
  }
  const w1 = plan.steps.filter((s) => s.window === 1).map((s) => s.id);
  assert.ok(w1.indexOf("BUILD-1") < w1.indexOf("build-identity") && w1.indexOf("BUILD-2") < w1.indexOf("build-identity"), "host and tests built before use");
  // ALV-N028 two-window order: listing, then every batch, then the union, all after the recorded build in window 1
  const batches = plan.steps.filter((s) => s.check?.type === "trx-batch").map((s) => s.id);
  assert.ok(batches.length >= 1 && batches.every((b) => w1.includes(b)));
  assert.ok(w1.indexOf("build-identity") < w1.indexOf("B-list") && w1.indexOf("B-list") < w1.indexOf(batches[0]) && w1.indexOf(batches.at(-1)) < w1.indexOf("B-union"));
  const w2 = plan.steps.filter((s) => s.window === 2).map((s) => s.id);
  assert.ok(w2.indexOf("build-identity") < w2.indexOf("M") && w2.indexOf("G") < w2.indexOf("X"), "window 2: identity, browsers and walkthroughs, rehearsal, chain");
  const runner = plan.steps.filter((s) => s.script?.endsWith("Invoke-RealBackendWalkthrough.ps1"));
  const reports = runner.map((s) => `${s.window}:${s.args[s.args.indexOf("-JsonReport") + 1]}`);
  const outs = runner.map((s) => `${s.window}:${s.args[s.args.indexOf("-OutputDir") + 1]}`);
  assert.equal(new Set(reports).size, runner.length);
  assert.equal(new Set(outs).size, runner.length);
  const x = plan.steps.find((s) => s.id === "X");
  assert.deepEqual(x.args, ["-RequireNoBlocking"]);
  assert.equal(x.check.type, "chain");
});

test("log content: P-1 passes only with the NuGet answer and no forbidden line; a missing log fails", () => {
  const S = mkdtempSync(path.join(tmpdir(), "alv-stage2-"));
  try {
    mkdirSync(path.join(S, "logs"));
    const evalStep = () => spawnSync(process.execPath, [path.join(repo, "scripts/stage2/Evaluate-Stage2.mjs"), "step", "--plan", path.join(repo, "docs/design/evidence/ALV-N028/stage1/stage2-plan.json"),
      "--step", "P-1a", "--out", S, "--exit", "0", "--candidate", "0".repeat(40)], { encoding: "utf8" });
    let r = evalStep();
    assert.equal(r.status, 1); assert.match(r.stdout, /the step wrote no log/);
    const log = (t) => writeFileSync(path.join(S, "logs", "P-1a.log"), t);
    log("The given project `Alveara.Api` has no vulnerable packages given the current sources.\n");
    r = evalStep(); assert.equal(r.status, 0, r.stdout);
    log("warn : NU1900: Error occurred while getting package vulnerability data\nThe given project `Alveara.Api` has no vulnerable packages given the current sources.\n");
    r = evalStep(); assert.equal(r.status, 1); assert.match(r.stdout, /forbidden "NU1900"/);
    log("Restore complete\n");
    r = evalStep(); assert.equal(r.status, 1); assert.match(r.stdout, /has no vulnerable packages" found 0 times/);
  } finally { rmSync(S, { recursive: true, force: true }); }
});

// ---- R02 3.9, as amended by A-H1 (owner approval 2026-12-15): the serving mode is frozen, not assumed. Every walkthrough run (W, F walkthroughs, V-2) serves
// the production client build window 1 recorded (C-3 builds dist; build-identity hashes it) from the application host itself (ClientBuildPath), checked byte for
// byte at start-up and after every setup restart; the Vite dev server is a developer-only option the plan never selects, and never a fallback. The chain alone
// serves its built client through vite preview of CHAIN_CLIENT_DIST (unchanged). Every runner step requires its exact "Run flags:" line (config, browser,
// database state, clock, clock control, serving) and the client-serving PASS line.
test("walkthrough serving mode and run flags are frozen for every runner step of the plan", () => {
  const plan = JSON.parse(readFileSync(new URL("../../docs/design/evidence/ALV-N028/stage1/stage2-plan.json", import.meta.url), "utf8"));
  const runnerSteps = plan.steps.filter((s) => s.script === "scripts\\Invoke-RealBackendWalkthrough.ps1");
  assert.equal(runnerSteps.length, 63 + 24 + 1, "63 W + 24 F walkthroughs + V-2");
  for (const s of runnerSteps) {
    const cfg = s.args[s.args.indexOf("-Config") + 1];
    assert.equal(s.args[s.args.indexOf("-Serving") + 1], "host", `${s.id}: host serving`);
    assert.equal(s.args[s.args.indexOf("-ClientIdentity") + 1], "{S}\\reports\\build-identity.json", `${s.id}: the recorded build`);
    const pattern = s.check.logRequire?.[0]?.pattern ?? "";
    assert.ok(pattern.startsWith("^Run flags: config " + cfg.replace(/\./g, "\\.") + "; browser "), `${s.id}: run flags required`);
    assert.ok(pattern.includes(`; browser ${s.env.ALV_E2E_BROWSER ?? "chromium"}; `), `${s.id}: browser in run flags`);
    assert.ok(pattern.includes("; serving host; JSON report "), `${s.id}: serving in run flags`);
    assert.match(s.check.logRequire?.[1]?.pattern ?? "", /^\^PASS client serving at start-up: /, `${s.id}: client serving proved`);
    assert.ok(s.check.logForbid.includes("FAIL client serving"), `${s.id}: a failed serving check fails the step`);
  }
  const client = new URL("../../src/alveara-client/", import.meta.url);
  const walkConfigs = readdirSync(client).filter((n) => /^playwright\..+\.config\.ts$/.test(n) && !["playwright.chain.config.ts", "playwright.scan-selftest.config.ts"].includes(n));
  assert.equal(walkConfigs.length, 62, "62 walkthrough configs");
  for (const cfg of walkConfigs) {
    const text = readFileSync(new URL(cfg, client), "utf8");
    assert.match(text, /baseURL: walkthroughBaseURL\(\)/, `${cfg}: shared base URL`);
    assert.match(text, /webServer: walkthroughWebServer\(\)/, `${cfg}: shared server choice`);
    assert.doesNotMatch(text, /npm run dev|5173|localhost/, `${cfg}: no own dev server`);
  }
  const browsers = readFileSync(new URL("playwright.browsers.ts", client), "utf8");
  assert.match(browsers, /HOST_ORIGIN = "http:\/\/127\.0\.0\.1:5072"/);
  assert.match(browsers, /DEV_ORIGIN = "http:\/\/127\.0\.0\.1:5173"/);
  assert.match(browsers, /if \(v === "" \|\| v === "host"\) return "host";/, "unset means host");
  assert.match(browsers, /throw new Error/, "an unknown mode is refused");
  const runner = readFileSync(new URL("../../scripts/Invoke-RealBackendWalkthrough.ps1", import.meta.url), "utf8");
  assert.match(runner, /\[ValidateSet\('host', 'dev'\)\]\[string\]\$Serving = 'host'/);
  assert.match(runner, /ALV_WALKTHROUGH_SERVING -ne \$Serving\) \{ throw/, "an inherited override is refused");
  assert.match(runner, /if \(Test-PortInUse 5173\) \{ throw/, "no dev server beside host serving");
  assert.match(runner, /Assert-ClientServing "after restart \$restarts"/, "checked again after a setup restart");
  const chain = readFileSync(new URL("playwright.chain.config.ts", client), "utf8");
  assert.match(chain, /process\.env\.CHAIN_CLIENT_DIST/);
  assert.match(chain, /preview/);
});

// ---- C1 (contract R02 review): backend case completeness. A missing theory case must fail even when another case of the same method passed.
import { checkCases } from "../../scripts/stage2/stage2Checks.mjs";
const trxNames = (text) => [...text.matchAll(/<UnitTestResult [^>]*testName="([^"]*)"/g)].map((m) => m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'"));
test("C1: the real G3b trx passes against its own cases; dropping one theory case with a sibling still passing fails", () => {
  const cases = trxNames(trx).sort();
  assert.equal(checkTrx(trx, trxMethods, cases).ok, true);
  const victim = cases.find((c) => c.includes("(") && cases.filter((d) => methodIdentity(d) === methodIdentity(c)).length > 1);
  assert.ok(victim, "the G3b trx has a theory with at least two cases");
  const enc = victim.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = trx.split("\n");
  const at = lines.findIndex((l) => l.includes(`testName="${enc}"`));
  assert.ok(at >= 0);
  const cut = lines.filter((_, i) => i !== at).join("\n").replace(/executed="(\d+)"/, (_, n) => `executed="${n - 1}"`).replace(/total="(\d+)"/, (_, n) => `total="${n - 1}"`).replace(/passed="(\d+)"/, (_, n) => `passed="${n - 1}"`);
  assert.equal(checkTrx(cut, trxMethods).ok, true, "the method-only check cannot see it (the gap C1 closes)");
  const r = checkTrx(cut, trxMethods, cases);
  assert.equal(r.ok, false);
  assert.match(r.problems.join("\n"), /missing case \(0 of 1 results\)/);
});
test("C1: case multiplicity, exact facts, run-time theory expansion and undiscovered cases", () => {
  const dup = 'N.C.M(code: "x", input: [1, 2, ···])';
  assert.deepEqual(checkCases([dup, dup, "N.C.F"], [dup, dup, "N.C.F"]), []);
  assert.match(checkCases([dup, "N.C.F"], [dup, dup, "N.C.F"]).join(), /missing case \(1 of 2/);
  assert.match(checkCases([dup, dup, "N.C.F", "N.C.F"], [dup, dup, "N.C.F"]).join(), /case reported 2 times, discovered 1: N\.C\.F/);
  assert.match(checkCases([dup, dup], [dup, dup, "N.C.F"]).join(), /missing case \(0 of 1 results\): N\.C\.F/);
  assert.deepEqual(checkCases(["N.C.T(a: 1)", "N.C.T(a: 2)", "N.C.T(a: 3)"], ["N.C.T"]), [], "a bare-discovered theory may expand at run time");
  assert.match(checkCases(["N.C.U(a: 1)"], ["N.C.T"]).join(), /undiscovered case: N\.C\.U/);
  assert.match(checkCases(["N.C.M(code: \"y\")"], [dup]).join(), /undiscovered case/);
});
test("C1: the frozen backend inventory holds all 7,665 discovered cases and the 4,755 methods they reduce to (owner approval 2026-12-16: +21, -0; R24: +2, -0)", () => {
  const b = JSON.parse(readFileSync(new URL("../../docs/design/evidence/ALV-N028/stage1/expectations/B.json", import.meta.url), "utf8"));
  assert.equal(b.cases.length, 7665); assert.equal(b.listedEntries, 7665); assert.equal(b.methods.length, 4755);
  assert.deepEqual([...new Set(b.cases.map(methodIdentity))].sort(), b.methods);
  assert.deepEqual(checkCases(b.cases, b.cases), []);
});

// C3 (Stage 1 R02 review): the final integrated check over the three window runs, with its negative controls.
test("C3: the integrated Stage 2 check passes two complete windows and refuses every broken provenance", () => {
  const plan = JSON.parse(readFileSync(new URL("../../docs/design/evidence/ALV-N028/stage1/stage2-plan.json", import.meta.url), "utf8"));
  const sha = "a".repeat(64), cand = "b".repeat(40);
  const ident = { candidate: cand, parts: { chainHost: { "x.dll": "1" }, testAssembly: { "t.dll": "2" }, clientDist: { files: 3, sha256: "c" } } };
  const make = () => [1, 2].map((n) => ({
    folder: `W${n}`,
    record: { window: n, candidate: cand, planSha256: sha },
    verdict: { window: n, dryRun: false, stoppedAt: null, verdict: "PASS", endedUtc: `2026-12-1${4 + n}T23:00:00Z` },
    steps: plan.steps.filter((s) => s.window === n).map((s) => ({ stepId: s.id, verdict: "PASS", startedUtc: `2026-12-1${4 + n}T01:00:00Z` })),
    identity: structuredClone(ident),
  }));
  const ok = checkStage2(plan, sha, make());
  assert.equal(ok.ok, true, ok.problems.join("\n"));
  assert.match(ok.summary, /135 of 135 steps \(34\/101\)/);
  const bad = (mutate, pattern) => { const w = make(); const r = mutate(w) ?? w; const v = checkStage2(plan, sha, r); assert.equal(v.ok, false); assert.ok(v.problems.some((p) => pattern.test(p)), v.problems.join("\n")); };
  bad((w) => { w[1].verdict.dryRun = true; }, /dry run/);
  bad((w) => w.slice(0, 1), /window 2: no run/);
  bad((w) => { w[1].record.planSha256 = "f".repeat(64); }, /the frozen plan is/);
  bad((w) => { w[1].record.candidate = "c".repeat(40); }, /candidate c+/);
  bad((w) => { w[1].steps.pop(); }, /expected the 101 planned steps/);
  bad((w) => { w[1].steps.reverse(); }, /in plan order/);
  bad((w) => { w[0].steps[10].verdict = "INCOMPLETE"; w[0].verdict.verdict = "FAIL"; }, /verdict INCOMPLETE/);
  bad((w) => [w[1], w[0]], /expected window 1 in this position/);
  bad((w) => { w[0].identity.parts.testAssembly = {}; }, /testAssembly is empty/);
  bad((w) => { w[1].identity = null; }, /chainHost is empty or missing/);
  bad((w) => { w[1].identity.parts.chainHost["x.dll"] = "9"; }, /differs from window 1/);
  // ALV-N028 two-window plan: a plan without the union step is refused, whatever the windows recorded
  { const p2 = structuredClone(plan); p2.steps = p2.steps.filter((x) => x.id !== "B-union"); const v = checkStage2(p2, sha, make()); assert.ok(v.problems.some((x) => /^plan: /.test(x)), v.problems.join("\n")); }
  bad((w) => { w[0].steps.find((x) => x.stepId === "B03").verdict = "FAIL"; w[0].verdict.verdict = "FAIL"; }, /step B03 verdict FAIL/);
  bad((w) => { w[1].steps[0].startedUtc = "2026-12-14T00:00:00Z"; }, /before the previous window ended/);
});
