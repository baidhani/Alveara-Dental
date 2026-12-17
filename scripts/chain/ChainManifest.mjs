// ALV-N028 preflight G9 (brief R02, review G9-BRIEF-R02): the expected-step manifest is the chain's test contract.
//
// Three checks, all pure apart from reading files:
//   validateManifest  the manifest itself: unique stable step ids in numeric stage order, every R05 row disposed of, every
//                     blocking finding tagged, row <-> step references consistent.
//   checkSpecs        the committed chain specs against the manifest: every test title starts with "[<stepId>] <sourceId>",
//                     sits in its manifest file and order, and carries exactly the finding ids proven so far (titleFindingIds).
//   checkRun          one run's Playwright report against the manifest, by the executed stable step id in actual start order.
//                     A FULL run (no -OnlyStage) must execute every manifest step; a PARTIAL run only the built steps of its
//                     selected stages, and is never certifiable. Refused: missing, duplicate, extra or unidentified steps,
//                     wrong file, wrong order, skipped / not run / interrupted steps, expected-failure (test.fail) steps,
//                     an empty report, a resumed run, and a strict run that is partial, incomplete or on a changed manifest.
// G9 R01: a step with kind "RUNNER" is proved by the runner's own evidence steps (runner-steps.json), not by a browser test: it names them in
// runnerEvidence and the stages that must be selected for that evidence to exist (requiredStages). A run that selects those stages must carry every
// named runner step exactly once, or it is refused. A run that selects a stage holding a TO_BUILD step is refused too (PARTIAL or FULL), so a partial
// selection cannot hide one. The manifest summary is recomputed and must match.
// Failed steps are not refused here: their outcome (FAIL or TRACKED_EXCEPTION) is the evidence builder's, as before.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const defaultManifestPath = () => path.join(ROOT, "docs", "design", "evidence", "ALV-N028", "g9", "ALV-N028_G9_CHAIN_MANIFEST.json");
export const defaultChainDir = () => path.join(ROOT, "src", "alveara-client", "chain");

const STEP_ID = /^S(\d{2})\.\d{4,6}$/;
const TITLE_ID = /^\[(S\d{2}\.\d{4,6})\] /;
const SPEC_FILE = /^stage-(\d{2})[a-z]?\.spec\.ts$/;
const FINDING = /\bF-\d{3}[a-z]?\b/g;
const BUILT = new Set(["EXISTS_VERIFY", "BUILT"]);
const RUNNER_ID = /^[A-Z][A-Z0-9-]{1,15}$/;
export const isRunnerStep = (s) => s?.kind === "RUNNER";

/** sha256 of the UTF-8 text with CRLF normalized to LF: the same in every checkout (review G9-BRIEF-R02, hash provenance). */
export function canonicalSha256(file) {
  return createHash("sha256").update(readFileSync(file).toString("utf8").replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

export function loadManifest(file = defaultManifestPath()) {
  const manifest = JSON.parse(readFileSync(file).toString("utf8"));
  return { manifest, sha256: canonicalSha256(file) };
}

export const titleIdOf = (title) => TITLE_ID.exec(String(title))?.[1] ?? null;
const findingsOf = (title) => [...new Set(String(title).match(FINDING) ?? [])].sort();
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function validateManifest(m, { blockingFindingIds = [] } = {}) {
  const p = [];
  if (m?.schema !== "alveara.chain-manifest/1") return ["manifest: unknown schema"];
  if (!Array.isArray(m.blockingFindings) || m.blockingFindings.length === 0) p.push("manifest: blockingFindings missing");
  for (const f of blockingFindingIds) if (!(m.blockingFindings ?? []).includes(f)) p.push(`manifest: blocking finding ${f} from the register is not in blockingFindings`);
  const ids = new Map();
  let lastStage = -1;
  for (const s of m.steps ?? []) {
    const g = STEP_ID.exec(s.stepId ?? "");
    if (!g) { p.push(`step '${s.stepId}': not a stable step id like S04.0030`); continue; }
    if (ids.has(s.stepId)) p.push(`step ${s.stepId}: duplicate id`);
    ids.set(s.stepId, s);
    if (Number(g[1]) !== s.stage) p.push(`step ${s.stepId}: id says stage ${Number(g[1])}, stage is ${s.stage}`);
    if (s.stage < lastStage) p.push(`step ${s.stepId}: stage ${s.stage} after stage ${lastStage} (numeric order)`);
    lastStage = Math.max(lastStage, s.stage);
    if (isRunnerStep(s)) {
      if (s.file !== null) p.push(`step ${s.stepId}: a RUNNER step has no spec file (file must be null)`);
      if (!Array.isArray(s.runnerEvidence) || s.runnerEvidence.length === 0 || !s.runnerEvidence.every((x) => RUNNER_ID.test(x))) p.push(`step ${s.stepId}: a RUNNER step needs runnerEvidence (runner step ids such as E10)`);
      if (!Array.isArray(s.requiredStages) || s.requiredStages.length === 0 || !s.requiredStages.every(Number.isInteger)) p.push(`step ${s.stepId}: a RUNNER step needs requiredStages`);
      if (!(s.approval || s.evidenceNote)) p.push(`step ${s.stepId}: a RUNNER step must cite its approval (approval)`);
    }
    const f = SPEC_FILE.exec(s.file ?? "");
    if (!isRunnerStep(s) && (!f || Number(f[1]) !== s.stage)) p.push(`step ${s.stepId}: file '${s.file}' is not a stage-${String(s.stage).padStart(2, "0")} spec`);
    if (s.titlePrefix !== `[${s.stepId}] ${s.sourceId}`) p.push(`step ${s.stepId}: titlePrefix must be '[${s.stepId}] ${s.sourceId}'`);
    if (!BUILT.has(s.status) && s.status !== "TO_BUILD") p.push(`step ${s.stepId}: unknown status '${s.status}'`);
    for (const fid of s.titleFindingIds ?? []) if (s.findingAssertions?.[fid]?.state !== "IN_PLACE") p.push(`step ${s.stepId}: ${fid} is in the title but not IN_PLACE`);
  }
  const sources = new Set((m.steps ?? []).map((s) => s.sourceId));
  for (const r of m.requirements ?? []) {
    if (!r.disposition || r.disposition === "NEEDS_STAGE") p.push(`row ${r.rowId}: no disposition`);
    for (const id of r.stepIds ?? []) {
      if (!ids.has(id)) p.push(`row ${r.rowId}: step ${id} does not exist`);
      else if (!ids.get(id).sourceRows.includes(r.rowId)) p.push(`row ${r.rowId}: step ${id} does not list the row`);
    }
    for (const c of r.consolidatedInto ?? []) if (!sources.has(c)) p.push(`row ${r.rowId}: consolidated into ${c}, which has no step`);
    if (r.kind === "CHAIN" && r.disposition !== "CROSS_CUTTING_HARNESS" && !(r.stepIds?.length) && !(r.consolidatedInto?.length)) p.push(`row ${r.rowId}: CHAIN row with no step`);
    if (r.disposition === "SUPERSEDED_BY_DECISION" && !(r.decisionRefs?.length)) p.push(`row ${r.rowId}: superseded without a decision reference`);
  }
  const tagged = new Set((m.steps ?? []).flatMap((s) => s.findingIds ?? []));
  for (const f of m.blockingFindings ?? []) if (!tagged.has(f)) p.push(`blocking finding ${f}: no tagged step`);
  const want = summarize(m);
  for (const k of Object.keys(want)) if (JSON.stringify(m.summary?.[k]) !== JSON.stringify(want[k])) p.push(`summary.${k}: says ${JSON.stringify(m.summary?.[k])}, the manifest has ${JSON.stringify(want[k])}`);
  return p;
}

/** The summary the manifest must state: recomputed from its steps and rows (G9 R01: it said 184 steps when there were 195). */
export function summarize(m) {
  const tally = (xs, key) => { const o = {}; for (const x of xs) o[key(x)] = (o[key(x)] ?? 0) + 1; return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (isNaN(a) ? a.localeCompare(b) : Number(a) - Number(b)))); };
  const steps = m.steps ?? [];
  return {
    requirements: (m.requirements ?? []).length,
    byDisposition: tally(m.requirements ?? [], (r) => r.disposition),
    steps: steps.length,
    stepsByStage: tally(steps, (s) => String(s.stage)),
    stepsByStatus: tally(steps, (s) => s.status),
    runnerSteps: steps.filter(isRunnerStep).map((s) => s.stepId),
    taggedFindings: [...new Set(steps.flatMap((s) => s.findingIds ?? []))].sort(),
  };
}

/** The chain's test titles in execution order (file name order, then position): [{ file, title }]. */
export function specTests(chainDir = defaultChainDir()) {
  return readdirSync(chainDir).filter((f) => SPEC_FILE.test(f)).sort()
    .flatMap((file) => [...readFileSync(path.join(chainDir, file), "utf8").matchAll(/^test\(\s*"([^"]+)"/gm)].map((x) => ({ file, title: x[1] })));
}

/** G9 R01 (14.e / 14.f): every stage spec takes `test` from ./harness, so no step escapes the cross-cutting checks. Returns problems. */
export function checkHarnessImports(chainDir = defaultChainDir()) {
  const p = [];
  for (const file of readdirSync(chainDir).filter((f) => SPEC_FILE.test(f)).sort()) {
    const text = readFileSync(path.join(chainDir, file), "utf8");
    if (!/^import \{ test, expect \} from "\.\/harness";/m.test(text)) p.push(`${file}: does not import test from ./harness (the 14.e / 14.f checks)`);
    if (/^import \{[^}]*\btest\b[^}]*\} from "@playwright\/test"/m.test(text)) p.push(`${file}: imports test from @playwright/test, bypassing the 14.e / 14.f checks`);
  }
  return p;
}

/** Compares a list of identified tests ({ file, title }) with the expected manifest steps, in order. */
function compare(expected, seen, p, blocking) {
  const byId = new Map(expected.map((s) => [s.stepId, s]));
  const count = new Map();
  for (const t of seen) {
    const id = titleIdOf(t.title);
    if (!id) { p.push(`'${t.title}': no stable step id ([Sxx.nnnn]) at the start of the title`); continue; }
    count.set(id, (count.get(id) ?? 0) + 1);
    const s = byId.get(id);
    if (!s) { p.push(`${id}: not an expected step here (extra or unknown)`); continue; }
    if (t.file && t.file !== s.file) p.push(`${id}: runs from ${t.file}, the manifest says ${s.file}`);
    if (!t.title.startsWith(s.titlePrefix + " ") && t.title !== s.titlePrefix) p.push(`${id}: title must start with '${s.titlePrefix}'`);
    const tagged = findingsOf(t.title).filter((f) => blocking.has(f));   // non-blocking ids (F-007, F-049, ...) are the register check's business
    if (!same(tagged, [...(s.titleFindingIds ?? [])].sort()))
      p.push(`${id}: blocking finding ids in the title ${JSON.stringify(tagged)} differ from the proven ones in the manifest ${JSON.stringify(s.titleFindingIds ?? [])}`);
  }
  for (const [id, n] of count) if (n > 1) p.push(`${id}: present ${n} times`);
  for (const s of expected) if (!count.has(s.stepId)) p.push(`${s.stepId}: expected but missing`);
  const order = seen.map((t) => titleIdOf(t.title)).filter((id) => byId.has(id));
  const want = expected.map((s) => s.stepId).filter((id) => order.includes(id));
  if (!same([...new Set(order)], want)) p.push(`order: ran ${[...new Set(order)].join(" ")}; the manifest order is ${want.join(" ")}`);
}

export function checkSpecs(m, tests) {
  const p = [];
  const built = m.steps.filter((s) => BUILT.has(s.status) && !isRunnerStep(s));
  for (const t of tests) {
    const s = m.steps.find((x) => x.stepId === titleIdOf(t.title));
    if (s && isRunnerStep(s)) p.push(`${s.stepId}: is proved by the runner, but ${t.file} has a test with its id`);
    if (s && s.status === "TO_BUILD") p.push(`${s.stepId}: built in ${t.file} but the manifest still says TO_BUILD`);
  }
  compare(built, tests.filter((t) => { const s = m.steps.find((x) => x.stepId === titleIdOf(t.title)); return !s || s.status !== "TO_BUILD"; }), p, new Set(m.blockingFindings ?? []));
  return p;
}

/** Every test the report holds, with its file, final status, expected status and first start time. */
export function executedTests(report) {
  const out = [];
  const walk = (suite, file) => {
    const f = suite.file ?? file;
    for (const spec of suite.specs ?? []) for (const t of spec.tests ?? []) {
      const results = t.results ?? [];
      out.push({ file: path.basename(spec.file ?? f ?? ""), title: spec.title, status: t.status, expectedStatus: t.expectedStatus ?? "passed",
        last: results[results.length - 1]?.status ?? null, start: results[0]?.startTime ? Date.parse(results[0].startTime) : null });
    }
    for (const c of suite.suites ?? []) walk(c, f);
  };
  for (const s of report?.suites ?? []) walk(s, s.file);
  return out;
}

/** meta: { onlyStage: number[], resumed }; runnerSteps: runner-steps.json ([{ stepId }]). Returns { mode: "FULL" | "PARTIAL", problems }. */
export function checkRun(m, report, meta, { strict = false, manifestSha256 = null, expectedManifestSha256 = null, runnerSteps = null } = {}) {
  const p = [];
  const only = (meta?.onlyStage ?? []).map(Number);
  const mode = only.length === 0 ? "FULL" : "PARTIAL";
  if (meta?.resumed === true) p.push("a resumed run is diagnostic only and never satisfies the manifest");
  if (strict && mode === "PARTIAL") p.push("strict certification needs a FULL run; this is PARTIAL (-OnlyStage)");
  if (strict && (!expectedManifestSha256 || expectedManifestSha256 !== manifestSha256)) p.push(`the manifest changed during the run or was not pinned (${expectedManifestSha256 ?? "none"} at start, ${manifestSha256} now)`);
  const unbuilt = m.steps.filter((s) => !BUILT.has(s.status));
  if (mode === "FULL" && unbuilt.length > 0) p.push(`a FULL run needs every manifest step built; ${unbuilt.length} are TO_BUILD: ${unbuilt.map((s) => s.stepId).join(" ")}`);
  const selected = (stage) => mode === "FULL" || only.includes(stage);
  const hidden = unbuilt.filter((s) => mode === "PARTIAL" && selected(s.stage));
  if (hidden.length > 0) p.push(`the selected stages hold ${hidden.length} TO_BUILD step(s): ${hidden.map((s) => s.stepId).join(" ")}`);
  // runner-proved steps: their evidence must be present, exactly once each, whenever every stage it depends on was selected
  if (!Array.isArray(runnerSteps)) p.push("the runner's evidence steps (runner-steps.json) were not given");
  else for (const s of m.steps.filter((x) => isRunnerStep(x) && BUILT.has(x.status) && x.requiredStages.every(selected))) {
    for (const id of s.runnerEvidence) {
      const n = runnerSteps.filter((r) => r?.stepId === id).length;
      if (n !== 1) p.push(`${s.stepId}: runner evidence ${id} ${n === 0 ? "is missing" : `is present ${n} times`} (the step is proved only by it)`);
    }
  }
  const expected = m.steps.filter((s) => !isRunnerStep(s) && (mode === "FULL" ? true : only.includes(s.stage) && BUILT.has(s.status)));
  const ran = executedTests(report);
  if (ran.length === 0) p.push("the report is empty");
  for (const t of ran) {
    const id = titleIdOf(t.title) ?? t.title;
    if (t.expectedStatus !== "passed") p.push(`${id}: expected status '${t.expectedStatus}' (test.fail / skip annotations are not allowed)`);
    if (t.status === "skipped" || t.last === null) p.push(`${id}: not executed (skipped or no result)`);
    else if (t.last === "interrupted") p.push(`${id}: interrupted`);
  }
  // actual execution order: by first start time; a test with no start time sorts last and is already refused above
  const inOrder = [...ran].sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
  compare(expected, inOrder, p, new Set(m.blockingFindings ?? []));
  return { mode, problems: p };
}

// CLI: --sha <file> prints the canonical hash (the runner pins the manifest at the start of a run);
//      --check-specs validates the committed manifest and specs (exit 1 on any problem).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  if (argv[0] === "--sha") console.log(canonicalSha256(argv[1] ?? defaultManifestPath()));
  else if (argv[0] === "--check-specs") {
    const { manifest } = loadManifest();
    const p = [...validateManifest(manifest), ...checkSpecs(manifest, specTests()), ...checkHarnessImports()];
    for (const x of p) console.log(`MANIFEST ${x}`);
    console.log(p.length ? `manifest check: ${p.length} problem(s)` : "manifest check: clean");
    process.exitCode = p.length ? 1 : 0;
  } else { console.log("usage: --sha <file> | --check-specs"); process.exitCode = 2; }
}
