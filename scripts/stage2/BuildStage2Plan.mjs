// ALV-N028 Stage 1 R02 (contract F-3): generate the frozen Stage 2 plan, docs/design/evidence/ALV-N028/stage1/stage2-plan.json, from the contract.
//   node scripts/stage2/BuildStage2Plan.mjs [--check] [options for a later candidate: see DEFAULTS below]
// The walkthrough runs (W01-W63) are read from the contract's section 3.9 table, so the contract stays the one source of every run's arguments.
// Every step: id, window, component, kind (exe | ps), cwd (repo-relative), command or script + args, env, check, capMinutes, graceMinutes, estimateMinutes.
// Tokens filled in by the driver: {S} the window folder, {CANDIDATE}, {RUN}, {W1} the passed window 1 folder (windows 2 and 3).
// --check: exit 1 when the committed plan differs from what the contract generates now (the plan is frozen with the contract).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CONTRACT = "docs/design/ALV-N028_STAGE1_CONTRACT.md";
// RC-PRE-N013 (owner decision FR-2, Option B): a later candidate keeps its own plan, expectations and window folder; the defaults below stay the
// ALV-N028 R26 ones, and with no option the generated plan is byte-identical to before. Every non-default option is repeated in R-7, so R-7 checks the same plan.
//   node scripts/stage2/BuildStage2Plan.mjs [--check] [--out <plan.json>] [--expectations <dir>] [--coverage <script.py>] [--window-root-name <name>]
// Paths are repo-relative with forward slashes. A non-default plan must name its own --out: it can never overwrite the R26 plan.
const DEFAULTS = {
  out: "docs/design/evidence/ALV-N028/stage1/stage2-plan.json",
  expectations: "docs/design/evidence/ALV-N028/stage1/expectations",
  coverage: "docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py",
  "window-root-name": "alv-n028-stage2",
};
const argv = process.argv.slice(2);
const given = {};
for (const name of Object.keys(DEFAULTS)) {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) continue;
  const value = argv[i + 1];
  if (!value || value.startsWith("--")) throw new Error(`--${name} needs a value`);
  given[name] = value;
}
const opts = { ...DEFAULTS, ...given };
for (const name of ["out", "expectations", "coverage"]) {
  const v = opts[name];
  if (path.isAbsolute(v) || v.includes("\\") || v.split("/").includes("..")) throw new Error(`--${name} must be a repo-relative path with forward slashes: ${v}`);
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(opts["window-root-name"])) throw new Error(`--window-root-name must be lower-case letters, digits and hyphens: ${opts["window-root-name"]}`);
if (!existsSync(path.join(repo, opts.expectations))) throw new Error(`the expectations folder ${opts.expectations} does not exist`);
if (!existsSync(path.join(repo, opts.coverage))) throw new Error(`the coverage script ${opts.coverage} does not exist`);
const custom = Object.keys(given).filter((k) => given[k] !== DEFAULTS[k]);
if (custom.length && opts.out === DEFAULTS.out) throw new Error(`a plan with ${custom.map((k) => "--" + k).join(", ")} must name its own --out; ${DEFAULTS.out} is the R26 plan`);
const OUT = opts.out;
const EXP = opts.expectations;
const COVERAGE = opts.coverage;
// The options R-7 repeats (only the non-default ones, so the default plan's R-7 command is unchanged).
const PLAN_OPTIONS = custom.map((k) => ` --${k} ${given[k]}`).join("");
const CLIENT = "src/alveara-client";
const RUNNER = "scripts\\Invoke-RealBackendWalkthrough.ps1";
const LEAK_ALLOWED = [opts["window-root-name"], "chain-output/"];   // the window folders themselves and the one chain run folder (contract 3.2)
const ABORT_FORBID = ["\\bAborted\\b", "Test Run Aborted"];
// ALV-N028 backend batches: the frozen partition (scripts/stage2/BuildBackendBatches.mjs); each batch carries its estimate and cap (freeze-readiness record).
const PARTITION = `${EXP}/backend-partition.json`;

const contract = readFileSync(path.join(repo, CONTRACT), "utf8");
const partition = JSON.parse(readFileSync(path.join(repo, PARTITION), "utf8"));
const rows = [...contract.matchAll(/^\| (W\d{2}) \| `([^`]+)` \| (\d+) \| (\d+) \|/gm)].map((m) => ({ id: m[1], args: m[2], passed: +m[3], skipped: +m[4] }));
if (rows.length !== 63) throw new Error(`the contract's walkthrough table has ${rows.length} rows, expected 63`);

/** Contract argument text -> argument array with the output folder under {S}\out and the JSON report under {S}\reports. Every run uses -SkipBuild (the window builds first). */
function runnerArgs(text, id) {
  const tokens = text.match(/"[^"]*"|\S+/g).map((t) => t.replace(/^"|"$/g, ""));
  const args = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === "-OutputDir") { args.push("-OutputDir", `{S}\\out\\${id}`); i++; continue; }
    if (tokens[i] === "-SkipBuild") continue;
    args.push(tokens[i]);
  }
  return [...args, "-SkipBuild", ...HOST_SERVING, "-JsonReport", `{S}\\reports\\${id}.json`];
}
// ALV-N028 Amendment A-H1 (owner approval 2026-12-15): every runner step serves the client from the application host, from the build window 1 recorded
// (C-3 built it; build-identity hashed it). Never the development server, and no fallback to it.
const HOST_SERVING = ["-Serving", "host", "-ClientIdentity", "{S}\\reports\\build-identity.json"];
const configOf = (text) => /-Config (\S+)/.exec(text)[1];

const steps = [];
const add = (s) => steps.push({ cwd: ".", env: {}, graceMinutes: 0, ...s });
const exe = (window, id, component, command, check, estimateMinutes, capMinutes, extra = {}) => add({ id, window, component, kind: "exe", command, check, estimateMinutes, capMinutes, ...extra });
const ps = (window, id, component, script, args, check, estimateMinutes, capMinutes, extra = {}) => add({ id, window, component, kind: "ps", script, args, check, estimateMinutes, capMinutes, ...extra });
const log = (more = {}) => ({ type: "log", logForbid: ABORT_FORBID, ...more });
const pw = (id) => ({ type: "playwright", report: `{S}\\reports\\${id}.json`, expect: `${EXP}/${id}.json`, logForbid: ABORT_FORBID });
const reEscape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A walkthrough-runner step: besides its report, its log must carry the runner's "Run flags:" line with exactly the config, browser, database state, clock and
 *  clock control this step asks for (contract R02 3.9: the selected flags are logged and machine-checked, not assumed). */
function runnerCheck(id, args, browser) {
  const v = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
  if (v("-Serving") !== "host") throw new Error(`${id}: a Stage 2 runner step must use -Serving host (A-H1), not ${v("-Serving")}`);
  const line = `Run flags: config ${v("-Config")}; browser ${browser}; database state ${v("-DatabaseState", "SetUp")}; clock ${v("-InjectedClockUtc", "real")}; clock control ${args.includes("-ClockControl") ? "on" : "off"}; serving ${v("-Serving")}; JSON report `;
  return { ...pw(id), logForbid: [...ABORT_FORBID, "FAIL client serving"],
    logRequire: [{ pattern: "^" + reEscape(line) }, { pattern: "^PASS client serving at start-up: \\d+ of \\d+ files match build [0-9a-f]{16} at http://127\\.0\\.0\\.1:5072 \\(recorded identity\\)$" }] };
}

function windowStart(w) {
  exe(w, `E${w}`, "S2-E", `node scripts\\stage2\\CheckEnvironment.mjs --candidate {CANDIDATE} --pins ${EXP}/environment.json${COVERAGE === DEFAULTS.coverage ? "" : ` --coverage ${COVERAGE}`} --out {S}\\reports\\environment.json`, log(), 1, 5);
  ps(w, `L${w}-start`, "S2-L", "scripts\\stage2\\LeakInventory.ps1", ["-Out", "{S}\\reports\\leak-start.json"],
    w === 1 ? log() : { type: "leak", report: "{S}\\reports\\leak-start.json", allowed: LEAK_ALLOWED }, 0.5, 3);
}
function windowEnd(w) {
  ps(w, `L${w}-end`, "S2-L", "scripts\\stage2\\LeakInventory.ps1", ["-Out", "{S}\\reports\\leak-end.json"],
    { type: "leak", report: "{S}\\reports\\leak-end.json", compare: "{S}\\reports\\leak-start.json", allowed: LEAK_ALLOWED }, 0.5, 3);
  exe(w, `S${w}`, "S-8", "node scripts\\stage2\\SecretScan.mjs {S} --out {S}\\reports\\secret-scan.json", log(), 1, 5);
}
const identity = (w, id, compare) => exe(w, id, "build identity",
  `node scripts\\stage2\\RecordBuildIdentity.mjs --candidate {CANDIDATE} --out {S}\\reports\\${id}.json${compare ? ` --compare ${compare}` : ""}`, log(), 0.2, 2);

// ---- Window 1: environment, repository, packages, client, builds, then the backend suite in class batches.
windowStart(1);
exe(1, "R-1", "S2-R", "node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination={S}\\reports\\R-1.xml tests/*.test.mjs",
  { type: "junit", report: "{S}\\reports\\R-1.xml", expect: `${EXP}/R-1.json` }, 0.5, 5);
exe(1, "R-2", "S2-R", "node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination={S}\\reports\\R-2.xml tests/stabilization/*.mjs",
  { type: "junit", report: "{S}\\reports\\R-2.xml", expect: `${EXP}/R-2.json` }, 2.5, 8);   // measured 139 s (representative window, 2026-12-14)
exe(1, "R-3", "S2-R", "node scripts\\chain\\ChainManifest.mjs --check-specs", log(), 0.2, 2);
exe(1, "R-4", "S2-R", "node scripts\\AuditCodeCatalogue.mjs --check", log(), 0.2, 2);
exe(1, "R-5", "S2-R", "npx playwright test --config=playwright.scan-selftest.config.ts --reporter=list,json", pw("R-5"), 0.5, 5,
  { cwd: CLIENT, env: { PLAYWRIGHT_JSON_OUTPUT_NAME: "{S}\\reports\\R-5.json" } });
exe(1, "R-6", "S2-R", `python -I ${COVERAGE} --check`, log({ logRequire: [{ pattern: "coverage map current" }] }), 0.2, 2);
exe(1, "R-7", "S2-R", `node scripts\\stage2\\BuildStage2Plan.mjs --check${PLAN_OPTIONS}`, log({ logRequire: [{ pattern: "^PASS plan current" }] }), 0.1, 2);
const nugetRules = { logRequire: [{ pattern: "has no vulnerable packages", min: 1 }], logForbid: [...ABORT_FORBID, "has the following vulnerable packages", "NU1900", "Unable to load the service index", "error"] };
exe(1, "P-1a", "S2-P", "dotnet list src\\Alveara.Api\\Alveara.Api.csproj package --vulnerable --include-transitive", log(nugetRules), 0.5, 5);
exe(1, "P-1b", "S2-P", "dotnet list src\\Alveara.Api.Tests\\Alveara.Api.Tests.csproj package --vulnerable --include-transitive", log(nugetRules), 0.5, 5);
exe(1, "P-2", "S2-P", "npm audit --omit=dev --audit-level=high", log({ logRequire: [{ pattern: "found 0 vulnerabilities" }] }), 0.3, 3, { cwd: CLIENT });
exe(1, "P-3a", "S2-P", "dotnet publish src\\Alveara.Api -c Release -o {S}\\out\\publish --nologo -v q -nr:false", log(), 1.5, 8);
exe(1, "P-3b", "S2-P", "node scripts\\stage2\\RecordBuildIdentity.mjs --inventory {S}\\out\\publish --out {S}\\reports\\publish-inventory.json", log(), 0.1, 2);
exe(1, "C-1", "S2-C", "npx tsc -b", log(), 1, 5, { cwd: CLIENT });
exe(1, "C-2", "S2-C", "npx tsc -p tsconfig.app.json --noEmit", log(), 1, 5, { cwd: CLIENT });
exe(1, "C-3", "S2-C", "npx vite build", log(), 0.5, 5, { cwd: CLIENT });
// C-4 only (owner Option c2, 2026-12-14): --format default prints source snippets, and the client code contains `controller.signal.aborted`,
// so the abort check is narrowed to a real abort message: "Test Run Aborted" anywhere, or a line that starts with "Aborted". Every other step keeps ABORT_FORBID.
const C4_ABORT_FORBID = ["Test Run Aborted", "^\\s*Aborted\\b"];
exe(1, "C-4", "S2-C", "npx oxlint --format default", { type: "log", logForbid: C4_ABORT_FORBID, logRequire: [{ pattern: "Found \\d+ warnings? and 0 errors" }] }, 0.2, 3, { cwd: CLIENT });
exe(1, "C-5", "S2-C", "npx vitest run --reporter=default --reporter=json --outputFile={S}\\reports\\C-5.json",
  { type: "vitest", report: "{S}\\reports\\C-5.json", expect: `${EXP}/C-5.json`, logForbid: ABORT_FORBID }, 4, 12, { cwd: CLIENT });
exe(1, "BUILD-1", "build", "dotnet build src\\Alveara.Api.ChainHost\\Alveara.Api.ChainHost.csproj --nologo -v q -nr:false", log(), 1, 6);
exe(1, "BUILD-2", "build", "dotnet build src\\Alveara.Api.Tests\\Alveara.Api.Tests.csproj -c Debug --nologo -v q -nr:false", log(), 1.5, 8);
identity(1, "build-identity");
// ALV-N028 two-window order (owner, 2026-12-16): the backend suite runs here, right after the build and safety checks, as sequential class batches of
// the frozen partition. B-list: the build's discovered tests must be exactly the frozen inventory (a new class could otherwise escape every filter).
// Each batch (Invoke-BackendBatch.mjs) refuses to run unless HEAD is the candidate and the test build is the one build-identity recorded, and hashes it
// again afterwards; its trx and identity record are kept under {S}\reports\trx. B-union: the partition re-proved against the frozen list, and every
// batch report together = the frozen inventory, each case exactly once.
exe(1, "B-list", "S2-B", "dotnet test src\\Alveara.Api.Tests\\Alveara.Api.Tests.csproj --no-build --list-tests",
  { type: "list-tests", expect: PARTITION, logForbid: ABORT_FORBID }, 0.3, 3);
for (const b of partition.batches) {
  exe(1, b.id, "S2-B", `node scripts\\stage2\\Invoke-BackendBatch.mjs --partition ${PARTITION} --batch ${b.id} --candidate {CANDIDATE} --identity {S}\\reports\\build-identity.json --results {S}\\reports\\trx`,
    { type: "trx-batch", batch: b.id, report: `{S}\\reports\\trx\\${b.id}.trx`, identityRecord: `{S}\\reports\\trx\\${b.id}.identity.json`, buildIdentity: "{S}\\reports\\build-identity.json",
      expect: PARTITION, logForbid: ABORT_FORBID }, b.estimateMinutes, b.capMinutes);
}
exe(1, "B-union", "S2-B", `node scripts\\stage2\\BuildBackendBatches.mjs check ${EXP}/B-list.txt ${PARTITION}`,
  { type: "trx-union", report: "{S}\\reports\\trx\\{BATCH}.trx", expect: PARTITION, logForbid: ABORT_FORBID, logRequire: [{ pattern: "^partition sound" }] }, 0.2, 3);
identity(1, "build-identity-end", "{S}\\reports\\build-identity.json");
windowEnd(1);

// ---- Window 2: mocked, visual and other-browser suites, the walkthroughs, the migration rehearsal, then the strict chain.
windowStart(2);
identity(2, "build-identity", "{W1}\\reports\\build-identity.json");
exe(2, "M", "S2-M", "npx playwright test --reporter=line,json", pw("M"), 1.5, 8, { cwd: CLIENT, env: { PLAYWRIGHT_JSON_OUTPUT_NAME: "{S}\\reports\\M.json" } });
exe(2, "V-1", "S2-V", "npx playwright test e2e/u103-narrow-tables.spec.ts --project desktop --reporter=line,json", pw("V-1"), 0.5, 5,
  { cwd: CLIENT, env: { PLAYWRIGHT_JSON_OUTPUT_NAME: "{S}\\reports\\V-1.json" } });
const v2Args = ["-Config", "playwright.slice2-matrix.config.ts", "-OutputVariable", "SLICE2_MATRIX_E2E_OUT", "-OutputDir", "{S}\\out\\V-2", "-SkipBuild", ...HOST_SERVING, "-JsonReport", "{S}\\reports\\V-2.json"];
ps(2, "V-2", "S2-V", RUNNER, v2Args, runnerCheck("V-2", v2Args, "chromium"), 3, 10);
for (const b of ["firefox", "msedge", "chrome"]) {
  exe(2, `F-${b}`, "S2-F", "npx playwright test --reporter=line,json", pw(`F-${b}`), 8, 20, { cwd: CLIENT, env: { ALV_E2E_BROWSER: b, PLAYWRIGHT_JSON_OUTPUT_NAME: `{S}\\reports\\F-${b}.json` } });
}
const browserWalks = { firefox: ["W46", "W11", "W54", "W04", "W31", "W30", "W26", "W08", "W20", "W32"], msedge: ["W46", "W11", "W54", "W04", "W31", "W30", "W26", "W08", "W20", "W32"], chrome: ["W04", "W11", "W26", "W32"] };
for (const [b, ids] of Object.entries(browserWalks)) {
  for (const w of ids) {
    const row = rows.find((r) => r.id === w);
    const id = `F-${b}-${w}`;
    const a = runnerArgs(row.args, id);
    ps(2, id, "S2-F", RUNNER, a, runnerCheck(id, a, b), 1.5, 10, { env: { ALV_E2E_BROWSER: b } });
  }
}
for (const r of rows) { const a = runnerArgs(r.args, r.id); ps(2, r.id, "S2-W", RUNNER, a, runnerCheck(r.id, a, "chromium"), 1.5, 10); }
ps(2, "G", "S2-G", "scripts\\stage2\\Invoke-MigrationRehearsal.ps1", ["-Out", "{S}\\out\\G", "-Expectations", `${EXP}/G-rehearsal.json`],
  // Measured 90 s and 91 s (F-2 acceptance runs 1 and 2, 2026-12-13); cap 10 min.
  log({ logRequire: [{ pattern: "^REHEARSAL PASS \\(Full\\)$" }], logForbid: ["REHEARSAL FAIL"] }), 2, 10);
ps(2, "X", "S2-X", "scripts\\Invoke-AccumulatedChain.ps1", ["-RequireNoBlocking"],
  { type: "chain", expect: `${EXP}/X.json`, clientIdentity: "{W1}\\reports\\build-identity.json", logForbid: ABORT_FORBID }, 27, 60);
identity(2, "build-identity-end", "{W1}\\reports\\build-identity.json");
windowEnd(2);

// Unique ids and no step without a cap.
const ids = new Set();
for (const s of steps) {
  if (ids.has(s.id + "@" + s.window)) throw new Error(`duplicate step ${s.id} in window ${s.window}`);
  ids.add(s.id + "@" + s.window);
  if (!(s.capMinutes > 0)) throw new Error(`step ${s.id} has no cap`);
}
const perWindow = Object.fromEntries([1, 2].map((w) => {
  const ws = steps.filter((s) => s.window === w);
  return [w, { steps: ws.length, estimateMinutes: Math.round(ws.reduce((a, s) => a + s.estimateMinutes, 0)), capMinutes: Math.round(ws.reduce((a, s) => a + s.capMinutes + s.graceMinutes, 0)) }];
}));
const plan = {
  schema: "alv-n028-stage2-plan/1",
  generator: "scripts/stage2/BuildStage2Plan.mjs",
  contract: CONTRACT,
  firstWindow: 1,
  // Only a non-default plan carries these, so the R26 plan stays byte-identical.
  ...(custom.length ? { expectations: EXP, coverage: COVERAGE, windowRootName: opts["window-root-name"] } : {}),
  note: "Generated; do not edit by hand. The driver (scripts/stage2/Invoke-Stage2Window.ps1) runs one window's steps in order and stops at the first that does not pass.",
  windows: perWindow,
  steps,
};
const text = JSON.stringify(plan, null, 1) + "\n";
const outPath = path.join(repo, OUT);
if (process.argv.includes("--check")) {
  const current = existsSync(outPath) ? readFileSync(outPath, "utf8").replace(/\r\n/g, "\n") : "";
  if (current !== text) { console.log(`FAIL plan stale: ${OUT} differs from what ${CONTRACT} generates`); process.exit(1); }
  console.log(`PASS plan current: ${steps.length} steps`);
} else {
  writeFileSync(outPath, text);
  console.log(`wrote ${OUT}: ${steps.length} steps; windows ${JSON.stringify(perWindow)}`);
}
