// ALV-N027 V4 (diagnostic, not BR-7 evidence): the ONE verdict function used by V4 and by the Q3 fixtures.
// Usage: node v4-verdict.js verdict <runDir>   -> writes <runDir>/verdict.json, exits with the precedence code
//        node v4-verdict.js final <runDir>     -> re-reads verdict.json; missing/unparseable/not PASS -> exit 79
// Run-directory contract (written by v4.sh): pre.status, discovery.status, x.status, post.status (first word PASS | FAIL | NOT_VERIFIED,
// x.status: "EXIT <n>" | "TIMEOUT" | "TIMEOUT_AMBIGUOUS <n>"), window.txt "<startEpochSec> <endEpochSec>" (revision R2: both with a fraction,
// e.g. 1796709097.836565000, so evidence written in the last second of the run is inside the window), X.log, out/slice2-matrix-evidence.json,
// and an optional file "SYNTHETIC" (fixtures only: the verdict then says synthetic=true and can never be accepted as V4 evidence).
// Exit precedence (highest first; every reason is kept in failureReasons): 80 pre-gate, 81 discovery, 86 confirmed timeout, 87 runner
// (nonzero exit or ambiguous timeout or wrong summary), 88 evidence, 89 post-gate only, 0 PASS. The runner's own code is only recorded, never returned.
// The driver (v4.sh finish) exits with final()'s code, never with verdict()'s: final() gives 0 only for a non-synthetic PASS, 79 otherwise.
"use strict";
const fs = require("fs"), path = require("path");

const VIEWPORT_HEIGHT = { "1280": 800, "390": 844, "zoom200": 400 };   // from slice2-matrix-real-backend.spec.ts VIEWPORTS (lines 24-26)
const VPS = Object.keys(VIEWPORT_HEIGHT), THEMES = ["light", "dark"], NARROW = ["390", "zoom200"];
const AXE_LABELS = ["01-sign-in", "02-setup-done", "03-dashboard", "04-notifications", "05-configuration", "05-configuration-add-location",
  "05-configuration-staff", "06-import", "07-workspace", "08-billing", "08-billing-refused", "08-billing-replacement", "09-permissions", "10-users", "10-user-details"];
const fin = (v) => typeof v === "number" && Number.isFinite(v);

function readStatus(dir, name) {
  const f = path.join(dir, name);
  if (!fs.existsSync(f)) return { word: "MISSING", text: "" };
  const text = fs.readFileSync(f, "utf8").trim();
  return { word: text.split(/\s+/)[0] || "MISSING", text };
}

/** X.log summary: exactly one "10 passed (…)" line and no failed/flaky/skipped/did not run/interrupted line; no "No tests found"; last line "exit code: 0". */
function checkSummary(dir) {
  const f = path.join(dir, "X.log");
  if (!fs.existsSync(f)) return ["SUMMARY_X_LOG_MISSING"];
  const lines = fs.readFileSync(f, "utf8").replace(/\r/g, "").split("\n");
  const counts = lines.filter((l) => /^\s+\d+ (passed|failed|flaky|skipped|did not run|interrupted)\b/.test(l)).map((l) => l.trim());
  const bad = [];
  if (counts.length !== 1 || !/^10 passed \([^)]*\)$/.test(counts[0])) bad.push(`SUMMARY_NOT_EXACTLY_10_PASSED: ${JSON.stringify(counts)}`);
  if (lines.some((l) => /No tests found/.test(l))) bad.push("SUMMARY_NO_TESTS_FOUND");
  const last = lines.filter((l) => l.trim()).pop() || "";
  if (last.trim() !== "exit code: 0") bad.push(`SUMMARY_LAST_LINE: ${JSON.stringify(last)}`);
  return bad;
}

/** Evidence: fresh (mtime inside the window), parses, exact key sets, finite types, revision 4 thresholds. */
function checkEvidence(dir) {
  const f = path.join(dir, "out", "slice2-matrix-evidence.json");
  if (!fs.existsSync(f)) return ["EVIDENCE_MISSING"];
  const bad = [];
  const win = fs.existsSync(path.join(dir, "window.txt")) ? fs.readFileSync(path.join(dir, "window.txt"), "utf8").trim().split(/\s+/).map(Number) : [];
  const mtime = fs.statSync(f).mtimeMs / 1000;
  if (win.length !== 2 || !win.every(fin) || mtime < win[0] || mtime > win[1]) bad.push(`EVIDENCE_NOT_FRESH: mtime=${mtime} window=${JSON.stringify(win)}`);
  let e;
  try { e = JSON.parse(fs.readFileSync(f, "utf8")); } catch (err) { return [...bad, `EVIDENCE_MALFORMED_JSON: ${err.message}`]; }
  const m = e && typeof e.measurements === "object" && e.measurements, a = e && typeof e.axe === "object" && e.axe;
  if (!m || !a) return [...bad, "EVIDENCE_SHAPE: measurements/axe missing"];
  const wantAxe = AXE_LABELS.flatMap((l) => VPS.flatMap((v) => THEMES.map((t) => `${l}/${v}/${t}`)));
  const haveAxe = Object.keys(a);
  const missingAxe = wantAxe.filter((k) => !(k in a)), extraAxe = haveAxe.filter((k) => !wantAxe.includes(k));
  if (wantAxe.length !== 90 || missingAxe.length || extraAxe.length) bad.push(`AXE_KEY_SET: missing=${JSON.stringify(missingAxe)} extra=${JSON.stringify(extraAxe)}`);
  for (const k of haveAxe) { const v = a[k]; if (!v || !fin(v.blocking) || v.blocking !== 0) bad.push(`AXE_BLOCKING ${k}=${JSON.stringify(v && v.blocking)}`); }
  let wrapped = 0;
  for (const v of VPS) for (const t of THEMES) {
    const top = m[`05-configuration/${v}/${t}/form-top-px`];
    if (!fin(top) || top < -1 || top >= VIEWPORT_HEIGHT[v]) bad.push(`FORM_TOP ${v}/${t}=${JSON.stringify(top)}`);
    const spread = m[`05-configuration-staff/${v}/${t}/row-cell-bottom-spread-px`];
    if (!fin(spread) || spread > 1) bad.push(`ROW_SPREAD ${v}/${t}=${JSON.stringify(spread)}`);
    const inset = m[`05-configuration-staff/${v}/${t}/owner-note-inset-px`];
    if (!inset || typeof inset !== "object" || !fin(inset.top) || !fin(inset.bottom) || inset.top < -1 || inset.bottom < -1) bad.push(`OWNER_NOTE_INSET ${v}/${t}=${JSON.stringify(inset)}`);
    const lines = m[`05-configuration-staff/${v}/${t}/owner-note-lines`];
    if (!Number.isInteger(lines) || lines < 1) bad.push(`OWNER_NOTE_LINES ${v}/${t}=${JSON.stringify(lines)}`);
    else if (NARROW.includes(v) && lines > 1) wrapped++;
  }
  if (wrapped === 0) bad.push("OWNER_NOTE_NOT_WRAPPED_IN_ANY_NARROW_VIEWPORT");
  return bad;
}

function verdict(dir) {
  const pre = readStatus(dir, "pre.status"), disc = readStatus(dir, "discovery.status"), x = readStatus(dir, "x.status"), post = readStatus(dir, "post.status");
  const reasons = [];
  const v = { synthetic: fs.existsSync(path.join(dir, "SYNTHETIC")), preGates: pre.word, discovery: disc.word, runner: null, childExitCode: null, summary: null, evidence: null, postGates: post.word };
  if (pre.word !== "PASS") reasons.push(`PRE_GATES_${pre.word}: ${pre.text}`);
  if (pre.word === "PASS" && disc.word !== "PASS") reasons.push(`DISCOVERY_${disc.word}: ${disc.text}`);
  const ran = pre.word === "PASS" && disc.word === "PASS";
  let timeout = false, runnerBad = false;
  if (ran) {
    const mx = /^EXIT (-?\d+)$/.exec(x.text), mt = /^TIMEOUT_AMBIGUOUS (-?\d+)$/.exec(x.text);
    if (mx) { v.childExitCode = Number(mx[1]); v.runner = v.childExitCode === 0 ? "EXIT_0" : `EXIT_${v.childExitCode}`; if (v.childExitCode !== 0) { runnerBad = true; reasons.push(`RUNNER_EXIT_${v.childExitCode}`); } }
    else if (x.text === "TIMEOUT") { v.runner = "TIMEOUT"; timeout = true; reasons.push("RUNNER_TIMEOUT"); }
    else if (mt) { v.runner = "TIMEOUT_AMBIGUOUS"; v.childExitCode = Number(mt[1]); runnerBad = true; reasons.push(`RUNNER_TIMEOUT_AMBIGUOUS_${mt[1]}`); }
    else { v.runner = "UNKNOWN"; runnerBad = true; reasons.push(`RUNNER_STATUS_UNREADABLE: ${JSON.stringify(x.text)}`); }
    const s = checkSummary(dir); v.summary = s.length ? "FAIL" : "PASS"; if (s.length && !timeout) { runnerBad = true; reasons.push(...s); }
    const ev = checkEvidence(dir); v.evidence = ev.length ? "FAIL" : "PASS"; reasons.push(...ev);
  }
  if (post.word !== "PASS") reasons.push(`POST_GATES_${post.word}: ${post.text}`);
  v.exitCode = pre.word !== "PASS" ? 80 : disc.word !== "PASS" ? 81 : timeout ? 86 : runnerBad ? 87 : v.evidence !== "PASS" ? 88 : post.word !== "PASS" ? 89 : 0;
  v.overall = v.exitCode === 0 ? "PASS" : "FAIL";
  v.failureReasons = reasons;
  if (v.synthetic) v.note = "SYNTHETIC fixture: never acceptable as V4 execution evidence";
  fs.writeFileSync(path.join(dir, "verdict.json"), JSON.stringify(v, null, 2) + "\n");
  return v;
}

function final(dir) {
  try { const v = JSON.parse(fs.readFileSync(path.join(dir, "verdict.json"), "utf8")); return v && v.overall === "PASS" && v.exitCode === 0 && v.synthetic === false ? 0 : (Number.isInteger(v.exitCode) && v.exitCode !== 0 ? v.exitCode : 79); }
  catch { return 79; }   // a missing or unreadable final verdict is never success
}

module.exports = { verdict, final, checkEvidence, checkSummary, AXE_LABELS, VPS, THEMES, VIEWPORT_HEIGHT };
if (require.main === module) {
  const [cmd, dir] = process.argv.slice(2);
  if (cmd === "verdict") { const v = verdict(dir); console.log(JSON.stringify({ overall: v.overall, exitCode: v.exitCode, failureReasons: v.failureReasons })); process.exit(v.exitCode); }
  else if (cmd === "final") { const c = final(dir); console.log(`final verdict exit: ${c}`); process.exit(c); }
  else { console.error("usage: node v4-verdict.js verdict|final <runDir>"); process.exit(2); }
}
