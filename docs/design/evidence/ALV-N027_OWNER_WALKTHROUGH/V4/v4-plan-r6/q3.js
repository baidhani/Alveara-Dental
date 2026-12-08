// ALV-N027 V4 probe Q3, revision R2 (only on its Go): builds the fixture run-directories under <q3Dir> (must not exist) and runs the SAME
// verdict()/final() from v4-verdict.js on each; compares the verdict exit code, the final() exit code AND the exact set of failure-reason
// categories (R57 item 7: a fixture rejected for an unintended reason is BAD). Exit 0 only if every fixture matches; otherwise 85.
// Every fixture directory carries a SYNTHETIC marker, so none can ever pass final() (exit 79) as V4 evidence.
"use strict";
const fs = require("fs"), path = require("path");
const { verdict, final, AXE_LABELS, VPS, THEMES } = require("./v4-verdict.js");
const q3Dir = process.argv[2];
const V3_RUNNER_LOG = "C:\\Users\\firas\\AppData\\Local\\Temp\\claude\\dfe629a69afb811c\\afb95fc1-46b3-41b8-895f-3a50adaec3d9\\scratchpad\\v3-test5\\runner.out.log";
if (!q3Dir || fs.existsSync(q3Dir)) { console.log(`STOP: Q3 folder missing or already exists: ${q3Dir}`); process.exit(90); }

const now = Math.floor(Date.now() / 1000);
const T = now - 30;   // whole second used by the freshness-boundary fixtures 17-19 (evidence mtime is set to T + 0.75)
function validEvidence() {
  const measurements = {}, axe = {};
  for (const v of VPS) for (const t of THEMES) {
    measurements[`05-configuration/${v}/${t}/form-top-px`] = 59;
    measurements[`05-configuration-staff/${v}/${t}/row-cell-bottom-spread-px`] = 0;
    measurements[`05-configuration-staff/${v}/${t}/owner-note-inset-px`] = { top: 8, bottom: 8 };
    measurements[`05-configuration-staff/${v}/${t}/owner-note-lines`] = v === "390" ? 2 : 1;
  }
  for (const l of AXE_LABELS) for (const v of VPS) for (const t of THEMES) axe[`${l}/${v}/${t}`] = { blocking: 0, violations: [] };
  return { synthetic: true, measurements, axe };
}
const GOOD_LOG = "Running 10 tests using 1 worker\n  10 passed (2.6m)\n\nexit code: 0\n";
const FAILED_LOG = "  1 failed\n  9 passed (2.6m)\n\nexit code: 1\n";
const base = () => ({ pre: "PASS", discovery: "PASS", x: "EXIT 0", post: "PASS", window: `${now - 60} ${now + 86400}`, log: GOOD_LOG, evidence: validEvidence(), mtime: null });

// [name, mutate(fixture), expected verdict exit code, expected final() exit code, expected reason categories (exact set)]
const FIXTURES = [
  ["01-valid-synthetic", () => {}, 0, 79, []],
  ["02-actual-v3-output", (f) => { f.x = "EXIT 1"; f.log = fs.readFileSync(V3_RUNNER_LOG, "utf8") + "\nexit code: 1\n"; f.evidence = null; }, 87, 87,
    ["RUNNER_EXIT_1", "SUMMARY_NOT_EXACTLY_10_PASSED", "SUMMARY_NO_TESTS_FOUND", "SUMMARY_LAST_LINE", "EVIDENCE_MISSING"]],
  ["03-stale-evidence", (f) => { f.window = `${now + 3600} ${now + 7200}`; }, 88, 88, ["EVIDENCE_NOT_FRESH"]],
  ["04-missing-evidence", (f) => { f.evidence = null; }, 88, 88, ["EVIDENCE_MISSING"]],
  ["05-malformed-json", (f) => { f.evidence = "{ not json"; }, 88, 88, ["EVIDENCE_MALFORMED_JSON"]],
  ["06-missing-measurement-keys", (f) => { delete f.evidence.measurements["05-configuration-staff/zoom200/dark/owner-note-lines"]; }, 88, 88, ["OWNER_NOTE_LINES"]],
  ["07-wrong-number-types", (f) => { f.evidence.measurements["05-configuration-staff/1280/light/row-cell-bottom-spread-px"] = "0"; }, 88, 88, ["ROW_SPREAD"]],
  ["08-row-spread-3px", (f) => { f.evidence.measurements["05-configuration-staff/390/dark/row-cell-bottom-spread-px"] = 3; }, 88, 88, ["ROW_SPREAD"]],
  ["09-owner-note-never-wrapped", (f) => { for (const k of Object.keys(f.evidence.measurements)) if (k.endsWith("/owner-note-lines")) f.evidence.measurements[k] = 1; }, 88, 88,
    ["OWNER_NOTE_NOT_WRAPPED_IN_ANY_NARROW_VIEWPORT"]],
  ["10-wrong-viewport-theme-ids", (f) => {
    const m = f.evidence.measurements, a = f.evidence.axe;
    for (const k of Object.keys(m)) if (k.includes("/zoom200/")) { m[k.replace("/zoom200/", "/zoom-200/")] = m[k]; delete m[k]; }
    for (const k of Object.keys(a)) if (k.endsWith("/dark")) { a[k.replace(/\/dark$/, "/night")] = a[k]; delete a[k]; }
  }, 88, 88, ["AXE_KEY_SET", "FORM_TOP", "ROW_SPREAD", "OWNER_NOTE_INSET", "OWNER_NOTE_LINES"]],
  ["11-axe-90-entries-wrong-key-set", (f) => { const a = f.evidence.axe; delete a["05-configuration-staff/390/light"]; a["99-unknown/390/light"] = { blocking: 0, violations: [] }; }, 88, 88, ["AXE_KEY_SET"]],
  ["12-one-blocking-axe-violation", (f) => { f.evidence.axe["05-configuration-staff/zoom200/light"] = { blocking: 1, violations: [{ id: "x", impact: "serious", nodes: 1 }] }; }, 88, 88, ["AXE_BLOCKING"]],
  ["13-nine-passed-one-failed", (f) => { f.x = "EXIT 1"; f.log = FAILED_LOG; }, 87, 87, ["RUNNER_EXIT_1", "SUMMARY_NOT_EXACTLY_10_PASSED", "SUMMARY_LAST_LINE"]],
  ["14-runner-ok-post-gate-failed", (f) => { f.post = "FAIL port 5173 in use"; }, 89, 89, ["POST_GATES_FAIL"]],
  ["15-runner-failed-and-post-gate-failed", (f) => { f.x = "EXIT 1"; f.log = FAILED_LOG; f.post = "FAIL residue 1 1 0"; }, 87, 87,
    ["RUNNER_EXIT_1", "SUMMARY_NOT_EXACTLY_10_PASSED", "SUMMARY_LAST_LINE", "POST_GATES_FAIL"]],
  ["16-missing-final-verdict", null, null, 79, null],
  // R57 item 6: freshness boundary. Evidence written at T + 0.75 s, i.e. inside the final second of the run.
  ["17-evidence-in-final-fraction-of-second", (f) => { f.window = `${now - 60} ${T}.900000000`; f.mtime = T + 0.75; }, 0, 79, []],
  ["18-evidence-after-fractional-end", (f) => { f.window = `${now - 60} ${T}.500000000`; f.mtime = T + 0.75; }, 88, 88, ["EVIDENCE_NOT_FRESH"]],
  ["19-whole-second-end-baseline-bound", (f) => { f.window = `${now - 60} ${T}`; f.mtime = T + 0.75; }, 88, 88, ["EVIDENCE_NOT_FRESH"]],
  // R57 item 2 (verdict side): a confirmed timeout and an ambiguous one.
  ["20-confirmed-timeout", (f) => { f.x = "TIMEOUT"; f.log = "Running 10 tests using 1 worker\n\nexit code: 137\n"; }, 86, 86, ["RUNNER_TIMEOUT"]],
  ["21-ambiguous-timeout", (f) => { f.x = "TIMEOUT_AMBIGUOUS 1"; }, 87, 87, ["RUNNER_TIMEOUT_AMBIGUOUS_1"]],
];

const category = (r) => r.split(/[: ]/)[0];
const sameSet = (a, b) => { const x = [...new Set(a)].sort(), y = [...new Set(b)].sort(); return x.length === y.length && x.every((v, i) => v === y[i]); };

fs.mkdirSync(q3Dir);
const results = [];
let allOk = true;
for (const [name, mutate, wantVerdict, wantFinal, wantReasons] of FIXTURES) {
  const dir = path.join(q3Dir, name); fs.mkdirSync(path.join(dir, "out"), { recursive: true });
  fs.writeFileSync(path.join(dir, "SYNTHETIC"), "Q3 fixture; never V4 evidence\n");
  let gotVerdict = null, gotReasons = null, reasonsOk = true;
  if (mutate) {
    const f = base(); mutate(f);
    fs.writeFileSync(path.join(dir, "pre.status"), f.pre + "\n"); fs.writeFileSync(path.join(dir, "discovery.status"), f.discovery + "\n");
    fs.writeFileSync(path.join(dir, "x.status"), f.x + "\n"); fs.writeFileSync(path.join(dir, "post.status"), f.post + "\n");
    fs.writeFileSync(path.join(dir, "window.txt"), f.window + "\n"); fs.writeFileSync(path.join(dir, "X.log"), f.log);
    if (f.evidence !== null) {
      const ef = path.join(dir, "out", "slice2-matrix-evidence.json");
      fs.writeFileSync(ef, typeof f.evidence === "string" ? f.evidence : JSON.stringify(f.evidence));
      if (f.mtime !== null) fs.utimesSync(ef, f.mtime, f.mtime);
    }
    const v = verdict(dir); gotVerdict = v.exitCode;
    gotReasons = v.failureReasons.map(category);
    reasonsOk = sameSet(gotReasons, wantReasons);
    if (name === "15-runner-failed-and-post-gate-failed" && !(v.failureReasons.some((r) => r.startsWith("RUNNER_EXIT_1")) && v.failureReasons.some((r) => r.startsWith("POST_GATES_FAIL")))) gotVerdict = "BOTH_REASONS_NOT_KEPT";
  }
  const gotFinal = final(dir);
  const ok = gotVerdict === wantVerdict && gotFinal === wantFinal && reasonsOk;
  if (!ok) allOk = false;
  results.push(`${ok ? "OK  " : "BAD "} ${name}: verdict ${gotVerdict} (want ${wantVerdict}), final ${gotFinal} (want ${wantFinal})` +
    (mutate ? `, reasons ${JSON.stringify([...new Set(gotReasons)].sort())} (want ${JSON.stringify([...wantReasons].sort())})` : ", no verdict.json written"));
}
fs.writeFileSync(path.join(q3Dir, "q3-results.txt"), results.join("\n") + `\nQ3 ${allOk ? "PASS" : "FAIL"}\n`);
console.log(results.join("\n")); console.log(`Q3 ${allOk ? "PASS" : "FAIL"}`);
process.exit(allOk ? 0 : 85);
