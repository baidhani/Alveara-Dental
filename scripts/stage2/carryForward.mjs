// RC-PRE-N013 Window 1 carry-forward (owner order 2026-12-22; needs independent review before any use): decide whether a passed window 1 run on a
// SOURCE candidate may stand as window 1 of a SUCCESSOR candidate whose only reviewed difference is a browser pin in the environment expectations.
// Fail-closed: every check below must hold, otherwise the carry-forward is refused and the normal same-candidate rule applies (and so fails).
// It reads git objects and the window 1 folder only; it writes nothing.
//   - the record is read from the SUCCESSOR commit (git show), so it is part of the frozen candidate, not a loose file;
//   - the successor descends from the source, and `git diff --name-only source successor` equals the record's allowedChangedPaths exactly, each of which
//     is in the fixed PERMITTED set below (the environment pins, this tooling, its self-test, the carry-forward record and the successor's records);
//     so the product, every window 1 test source, input, command (the plan) and expectation other than environment.json is byte-identical;
//   - environment.json differs ONLY in versions[<versionKey>], from the record's `from` (what window 1's E1 checked) to its `to`, and versionKey is a
//     browser that no window 1 step launches (checked against the window 1 plan below);
//   - the original plan is byte-identical in both commits and equals the record's planSha256 (window 1's plan);
//   - the successor plan (SUCCESSOR_PLAN_PATH, new in the successor) equals the record's successorPlan.sha256 and the plan in use, and is the original
//     with only "-SkipBuild" appended to step X's args - checked as bytes and as parsed content (removing the switch gives the original's content);
//   - the window 1 folder is the record's run: window 1, not a dry run, verdict PASS, not stopped, every planned window 1 step PASS in plan order,
//     candidate = source, plan sha = record, and its window.json, window-verdict.json, steps.jsonl, reports\build-identity.json and reports\leak-start.json
//     hash to the values the record pins (any edit to the passed run's records refuses the carry-forward).
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";

export const RECORD_SCHEMA = "alv-rc-stage2-carry-forward/1";
export const ENV_PATH = "docs/design/evidence/RC-PRE-N013/expectations/environment.json";
export const PLAN_PATH = "docs/design/evidence/RC-PRE-N013/stage2-plan.json";
export const RECORD_DIR = "docs/design/evidence/RC-PRE-N013/carry-forward/";
// Option A (owner order 2026-12-22): the ONE permitted plan difference. Window 2 runs a successor plan, a new file beside the untouched original, that
// differs only by "-SkipBuild" appended to step X's args, so the accumulated chain runs the verified window 1 .NET build instead of rebuilding it
// (the build embeds the commit). Fixed here, not taken from the record.
export const SUCCESSOR_PLAN_PATH = "docs/design/evidence/RC-PRE-N013/stage2-plan-R05-w2.json";
export const PLAN_CHANGE = { step: "X", appendArg: "-SkipBuild" };
// The only paths a carry-forward successor may change. Nothing here is read by a window 1 step except the tooling (driver, evaluator, checks), whose
// default behaviour is unchanged and which window 1's own R-2 tests exercise (tests/stabilization, unchanged); see the record's tooling note.
export const PERMITTED = new Set([
  ENV_PATH,
  SUCCESSOR_PLAN_PATH,
  "scripts/stage2/carryForward.mjs",
  "scripts/stage2/Invoke-Stage2Window.ps1",
  "scripts/stage2/Evaluate-Stage2.mjs",
  "scripts/stage2/stage2Checks.mjs",
  "scripts/stage2/selftest/carry-forward.test.mjs",
  "docs/design/evidence/RC-PRE-N013/FREEZE_RECORD_R05.md",
  "PROGRESS.md",
]);
const BROWSER_KEYS = new Set(["chrome", "edge"]);
// The window 1 records whose bytes the record pins.
export const PINNED_FILES = ["window.json", "window-verdict.json", "steps.jsonl", "reports/environment.json", "reports/build-identity.json", "reports/build-identity-end.json",
  "reports/leak-start.json", "reports/leak-end.json"];
const TIMEOUT = 60000;
const SHA = /^[0-9a-f]{40}$/;

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const stripBom = (t) => t.replace(/^\uFEFF/, "");

/** Problems unless `successorText` is `originalText` with PLAN_CHANGE applied and nothing else, checked as parsed content AND as bytes. */
export function planDifference(originalText, successorText) {
  const problems = [];
  let o, s;
  try { o = JSON.parse(stripBom(originalText)); s = JSON.parse(stripBom(successorText)); } catch (e) { return [`does not parse: ${e.message}`]; }
  const ox = (o.steps ?? []).filter((x) => x.id === PLAN_CHANGE.step), sx = (s.steps ?? []).filter((x) => x.id === PLAN_CHANGE.step);
  if (ox.length !== 1 || sx.length !== 1) return [`step ${PLAN_CHANGE.step} must appear exactly once in each plan`];
  const oa = ox[0].args ?? [], sa = sx[0].args ?? [];
  if (oa.includes(PLAN_CHANGE.appendArg)) problems.push(`the original step ${PLAN_CHANGE.step} already has ${PLAN_CHANGE.appendArg}`);
  if (sa.filter((a) => a === PLAN_CHANGE.appendArg).length !== 1) problems.push(`step ${PLAN_CHANGE.step} must have ${PLAN_CHANGE.appendArg} exactly once`);
  if (sa[sa.length - 1] !== PLAN_CHANGE.appendArg) problems.push(`${PLAN_CHANGE.appendArg} must be the last argument of step ${PLAN_CHANGE.step}`);
  const back = structuredClone(s);
  const bx = back.steps.find((x) => x.id === PLAN_CHANGE.step);
  if (bx.args?.[bx.args.length - 1] === PLAN_CHANGE.appendArg) bx.args.pop();
  if (JSON.stringify(back) !== JSON.stringify(o)) problems.push(`removing the appended ${PLAN_CHANGE.appendArg} does not give the original plan's content`);
  // Bytes: the original's X args block with the one switch added, in the plan generator's layout; nothing else may differ (no reformatting).
  const before = `   "script": "scripts\\\\Invoke-AccumulatedChain.ps1",\n   "args": [\n${oa.map((a) => `    ${JSON.stringify(a)}`).join(",\n")}\n   ],`;
  const after = `   "script": "scripts\\\\Invoke-AccumulatedChain.ps1",\n   "args": [\n${[...oa, PLAN_CHANGE.appendArg].map((a) => `    ${JSON.stringify(a)}`).join(",\n")}\n   ],`;
  const count = originalText.split(before).length - 1;
  if (count !== 1) problems.push(`the original plan's step ${PLAN_CHANGE.step} args block was found ${count} times, expected once`);
  else if (originalText.replace(before, after) !== successorText) problems.push("the successor plan's bytes are not the original with exactly the one switch inserted");
  return problems;
}

export function verifyCarryForward({ repo, recordPath, successor, firstWindowFolder, planPath }) {
  const problems = [];
  // stderr is captured, not inherited: an expected absence (git show of a path a commit does not have) is a result here, not console noise.
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", timeout: TIMEOUT, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] });
  const gitOk = (...args) => { try { git(...args); return true; } catch { return false; } };
  const show = (sha, rel) => { try { return git("show", `${sha}:${rel}`); } catch { return null; } };
  const done = (record) => ({ ok: problems.length === 0, problems, record,
    summary: problems.length ? `carry-forward refused (${problems.length} problems)` : `Window 1 accepted from ${record.sourceLabel} (run ${record.firstWindow.run} on ${record.sourceCandidate})` });

  if (!SHA.test(successor ?? "")) { problems.push(`successor ${successor} is not a full sha`); return done(null); }
  if (typeof recordPath !== "string" || !recordPath.startsWith(RECORD_DIR) || recordPath.includes("\\") || recordPath.split("/").includes("..")) {
    problems.push(`the record must be a repo-relative path under ${RECORD_DIR}: ${recordPath}`); return done(null);
  }
  const recordText = show(successor, recordPath);
  if (recordText === null) { problems.push(`the record ${recordPath} is not committed in the successor ${successor}`); return done(null); }
  let record;
  try { record = JSON.parse(stripBom(recordText)); } catch (e) { problems.push(`the record does not parse: ${e.message}`); return done(null); }
  const fw = record.firstWindow ?? {};
  const env = record.environmentChange ?? {};
  if (record.schema !== RECORD_SCHEMA) problems.push(`record schema ${record.schema}, expected ${RECORD_SCHEMA}`);
  if (!SHA.test(record.sourceCandidate ?? "")) problems.push("the record names no full source candidate sha");
  if (!/^[0-9a-f]{64}$/.test(record.planSha256 ?? "")) problems.push("the record names no plan sha256");
  if (typeof fw.run !== "string" || !fw.run) problems.push("the record names no window 1 run");
  if (problems.length) return done(record);
  const source = record.sourceCandidate;

  // Commits.
  if (source === successor) problems.push("the successor is the source candidate itself (use the normal same-candidate path)");
  if (!gitOk("cat-file", "-e", `${source}^{commit}`)) { problems.push(`the source ${source} is not a commit in this repository`); return done(record); }
  if (!gitOk("merge-base", "--is-ancestor", source, successor)) problems.push(`the successor ${successor} does not descend from the source ${source}`);

  // Changed paths: exactly the record's list, each permitted.
  const changed = git("diff", "--no-renames", "--name-only", source, successor).split(/\r?\n/).filter(Boolean).sort();
  const listed = [...new Set(record.allowedChangedPaths ?? [])].sort();
  for (const f of listed) if (!PERMITTED.has(f) && !f.startsWith(RECORD_DIR)) problems.push(`the record allows ${f}, which a carry-forward may never change`);
  for (const f of changed) if (!listed.includes(f)) problems.push(`changed since the source but not allowed by the record: ${f}`);
  for (const f of listed) if (!changed.includes(f)) problems.push(`allowed by the record but not changed: ${f}`);
  if (!changed.includes(recordPath)) problems.push(`the record ${recordPath} itself is not among the changed paths`);

  // The environment pins: only versions[versionKey] differs, from -> to.
  if (!BROWSER_KEYS.has(env.versionKey)) problems.push(`environmentChange.versionKey ${env.versionKey} is not a browser pin (${[...BROWSER_KEYS].join(", ")})`);
  if (env.path !== ENV_PATH) problems.push(`environmentChange.path ${env.path}, expected ${ENV_PATH}`);
  const before = show(source, ENV_PATH), after = show(successor, ENV_PATH);
  if (before === null || after === null) problems.push(`${ENV_PATH} is missing in the source or the successor`);
  else {
    const b = JSON.parse(stripBom(before)), a = JSON.parse(stripBom(after));
    if (b.versions?.[env.versionKey] !== env.from) problems.push(`the source pins ${env.versionKey} ${b.versions?.[env.versionKey]}, the record says ${env.from}`);
    if (a.versions?.[env.versionKey] !== env.to) problems.push(`the successor pins ${env.versionKey} ${a.versions?.[env.versionKey]}, the record authorizes ${env.to}`);
    if (env.from === env.to) problems.push("the record's from and to versions are the same");
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(env.to ?? "")) problems.push(`the authorized version ${env.to} is not a four-part browser version`);
    const bRest = structuredClone(b), aRest = structuredClone(a);
    if (bRest.versions) delete bRest.versions[env.versionKey];
    if (aRest.versions) delete aRest.versions[env.versionKey];
    if (JSON.stringify(bRest) !== JSON.stringify(aRest)) problems.push(`${ENV_PATH} differs in more than versions.${env.versionKey}`);
  }

  // The original plan (window 1's): byte-identical in both commits and equal to the record's planSha256.
  const planSource = show(source, PLAN_PATH), planSuccessor = show(successor, PLAN_PATH);
  if (planSource === null || planSuccessor === null || planSource !== planSuccessor) problems.push(`${PLAN_PATH} differs between the source and the successor`);
  if (planSource !== null && sha256(Buffer.from(planSource, "utf8")) !== record.planSha256) problems.push(`the source ${PLAN_PATH} hashes to ${sha256(Buffer.from(planSource, "utf8"))}, the record pins ${record.planSha256}`);
  let plan = null;
  try { plan = JSON.parse(stripBom(planSource ?? "")); } catch { problems.push("the source plan does not parse"); }

  // The successor plan (window 2's): committed in the successor only, pinned by the record, and the original plus exactly one appended X switch.
  const sp = record.successorPlan ?? {};
  if (sp.path !== SUCCESSOR_PLAN_PATH || sp.step !== PLAN_CHANGE.step || sp.appendArg !== PLAN_CHANGE.appendArg) problems.push(`the record's successorPlan must be ${SUCCESSOR_PLAN_PATH} with ${PLAN_CHANGE.appendArg} appended to step ${PLAN_CHANGE.step}`);
  if (!/^[0-9a-f]{64}$/.test(sp.sha256 ?? "")) problems.push("the record names no successor plan sha256");
  if (show(source, SUCCESSOR_PLAN_PATH) !== null) problems.push(`${SUCCESSOR_PLAN_PATH} already exists in the source`);
  const spText = show(successor, SUCCESSOR_PLAN_PATH);
  if (spText === null) problems.push(`${SUCCESSOR_PLAN_PATH} is not committed in the successor`);
  else {
    const spSha = sha256(Buffer.from(spText, "utf8"));
    if (spSha !== sp.sha256) problems.push(`the successor plan hashes to ${spSha}, the record pins ${sp.sha256}`);
    if (planSource !== null) {
      for (const p of planDifference(planSource, spText)) problems.push(`successor plan: ${p}`);
    }
  }
  const planNow = planPath && existsSync(planPath) ? sha256(readFileSync(planPath)) : null;
  if (planNow !== sp.sha256) problems.push(`the plan in use hashes to ${planNow}, the record pins the successor plan ${sp.sha256}`);

  // No window 1 step may select the browser whose pin changes (E1 only reads its version; Playwright projects select it via ALV_E2E_BROWSER).
  const firstWindow = plan?.firstWindow ?? 1;
  const w1Steps = (plan?.steps ?? []).filter((s) => s.window === firstWindow);
  const browserName = env.versionKey === "edge" ? "msedge" : env.versionKey;
  for (const s of w1Steps) if (s.env && Object.values(s.env).some((v) => String(v).toLowerCase() === browserName)) problems.push(`window 1 step ${s.id} selects ${browserName}`);

  // The passed window 1 folder.
  const at = (rel) => path.join(firstWindowFolder ?? "", ...rel.split("/"));
  const read = (rel) => (existsSync(at(rel)) ? readFileSync(at(rel)) : null);
  if (!firstWindowFolder || path.basename(firstWindowFolder) !== fw.run) problems.push(`the first window folder ${firstWindowFolder} is not the record's run ${fw.run}`);
  for (const rel of PINNED_FILES) {
    const bytes = read(rel);
    const want = fw.sha256?.[rel];
    if (!bytes) problems.push(`window 1 ${rel} is missing`);
    else if (sha256(bytes) !== want) problems.push(`window 1 ${rel} hashes to ${sha256(bytes)}, the record pins ${want ?? "(nothing)"}`);
  }
  const json = (rel) => { const b = read(rel); try { return b ? JSON.parse(stripBom(b.toString("utf8"))) : null; } catch { return null; } };
  const wr = json("window.json"), wv = json("window-verdict.json");
  if (!wr || !wv) problems.push("window 1 window.json or window-verdict.json does not parse");
  else {
    if (Number(wr.window) !== firstWindow || Number(wv.window) !== firstWindow) problems.push(`the run is window ${wr.window}, not window ${firstWindow}`);
    if (wr.run !== fw.run || wv.run !== fw.run) problems.push(`the run id is ${wr.run}, the record names ${fw.run}`);
    if (wr.dryRun || wv.dryRun) problems.push("the window 1 run is a dry run");
    if (wv.verdict !== "PASS") problems.push(`the window 1 verdict is ${wv.verdict}`);
    if (wv.stoppedAt) problems.push(`the window 1 run stopped at ${wv.stoppedAt}`);
    if (wr.candidate !== source) problems.push(`the window 1 run is on ${wr.candidate}, not the source ${source}`);
    if (wr.planSha256 !== record.planSha256) problems.push(`the window 1 run used plan ${wr.planSha256}, not ${record.planSha256}`);
  }
  const recs = (read("steps.jsonl")?.toString("utf8") ?? "").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  const planned = w1Steps.map((s) => s.id);
  if (recs.length !== planned.length || recs.some((r, i) => r.stepId !== planned[i])) problems.push(`window 1 has ${recs.length} step records, expected the ${planned.length} planned steps in order`);
  for (const r of recs) if (r.verdict !== "PASS") problems.push(`window 1 step ${r.stepId} verdict ${r.verdict}`);
  const identity = json("reports/build-identity.json");
  if (identity?.candidate !== source) problems.push(`the window 1 build identity was taken for ${identity?.candidate}, not ${source}`);
  return done(record);
}
