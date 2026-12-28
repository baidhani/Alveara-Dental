// ALV-N028 Stage 2 (contract F-3): pure checks of one component's raw results against its frozen expectation.
// Every check returns { ok, summary, problems[] }. A check never trusts a summary line alone: it compares test identities and outcomes, so a lowered count,
// a missing test hidden behind extra parameter rows, an extra or missing skip, a missing report or an abort all fail. No I/O here (Evaluate-Stage2.mjs reads files).
import { checkBatchPlan } from "./backendBatches.mjs";   // a function-only cycle (backendBatches imports checkTrx/checkCases from here)

const result = (problems, summary) => ({ ok: problems.length === 0, summary, problems });
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** The method identity of an xUnit display name: everything before the parameter list ("Ns.Class.Method(x: 1)" -> "Ns.Class.Method"). */
export function methodIdentity(displayName) {
  const i = displayName.indexOf("(");
  return (i < 0 ? displayName : displayName.slice(0, i)).trim();
}

/** `dotnet test --list-tests` output -> sorted unique method identities (lines after "The following Tests are available:", indented four spaces). */
export function parseListTests(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /The following Tests are available/.test(l));
  if (start < 0) return [];
  return [...new Set(lines.slice(start + 1).filter((l) => /^    \S/.test(l)).map((l) => methodIdentity(l)))].sort();
}

/** Backend: a trx file against the frozen method identities. */
/** Every discovered case identity of `dotnet test --list-tests`, one entry per listed line (duplicates kept: two cases may share a truncated display name). */
export function parseListCases(text) {
  const lines = String(text).split(/\r?\n/);
  const start = lines.findIndex((l) => /The following Tests are available/.test(l));
  return lines.slice(start + 1).filter((l) => /^    \S/.test(l)).map((l) => l.trim()).sort();
}

/** C1 (contract R02 review): case completeness. A discovered case with arguments must have exactly as many results as it was listed (a theory with one
 *  case still passing cannot hide another case that did not run). A method discovered only by its bare name (its data expands at run time) must have at least
 *  as many results as it was listed. Any result that is neither a discovered case nor a case of a bare-discovered method is unexpected. */
export function checkCases(resultNames, expectedCases) {
  const problems = [];
  const count = (arr) => arr.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());
  const exp = count(expectedCases), got = count(resultNames);
  const bare = new Map([...exp].filter(([k]) => !k.includes("(")));
  const expanded = new Map();   // results with arguments for a method discovered only by its bare name (data expanded at run time)
  for (const [name, n] of got) {
    if (exp.has(name)) continue;
    const m = methodIdentity(name);
    if (name.includes("(") && bare.has(m)) expanded.set(m, (expanded.get(m) ?? 0) + n);
    else problems.push(`result for an undiscovered case: ${name}`);
  }
  for (const [name, n] of exp) {
    const g = got.get(name) ?? 0;
    if (!name.includes("(") && expanded.has(name)) {
      if (g + expanded.get(name) < n) problems.push(`method discovered without cases has ${g + expanded.get(name)} results, at least ${n} expected: ${name}`);
      continue;
    }
    if (g < n) problems.push(`missing case (${g} of ${n} results): ${name}`);
    else if (g > n) problems.push(`case reported ${g} times, discovered ${n}: ${name}`);
  }
  return problems;
}

export function checkTrx(trxText, expectedMethods, expectedCases) {
  const problems = [];
  if (!trxText) return result(["no trx report"], "no report");
  const summary = /<ResultSummary outcome="([^"]+)"/.exec(trxText)?.[1];
  if (summary !== "Completed") problems.push(`run outcome ${summary ?? "missing"} (expected Completed)`);
  const counters = Object.fromEntries([...(/<Counters ([^>]*)\/>/.exec(trxText)?.[1] ?? "").matchAll(/(\w+)="(\d+)"/g)].map((m) => [m[1], Number(m[2])]));
  for (const k of ["failed", "error", "timeout", "aborted", "inconclusive", "passedButRunAborted", "notRunnable", "notExecuted", "disconnected"]) {
    if ((counters[k] ?? 0) !== 0) problems.push(`counter ${k}=${counters[k]}`);
  }
  const results = [...trxText.matchAll(/<UnitTestResult [^>]*testName="([^"]*)"[^>]*outcome="([^"]*)"/g)].map((m) => ({ name: decode(m[1]), outcome: m[2] }));
  if (results.length === 0) problems.push("zero test results");
  if (counters.executed !== undefined && counters.executed !== results.length) problems.push(`counter executed=${counters.executed} but ${results.length} results`);
  const notPassed = results.filter((r) => r.outcome !== "Passed");
  for (const r of notPassed.slice(0, 20)) problems.push(`not passed: ${r.name} (${r.outcome})`);
  if (notPassed.length > 20) problems.push(`... and ${notPassed.length - 20} more not passed`);
  const seen = new Set(results.map((r) => methodIdentity(r.name)));
  const expected = new Set(expectedMethods);
  const missing = expectedMethods.filter((m) => !seen.has(m));
  const extra = [...seen].filter((m) => !expected.has(m));
  for (const m of missing.slice(0, 20)) problems.push(`expected method has no result: ${m}`);
  if (missing.length > 20) problems.push(`... and ${missing.length - 20} more missing`);
  for (const m of extra.slice(0, 20)) problems.push(`result for an unexpected method: ${m}`);
  const executedIds = results.map((r) => r.name);
  if (expectedCases) {
    const caseProblems = checkCases(executedIds, expectedCases);
    for (const p of caseProblems.slice(0, 30)) problems.push(p);
    if (caseProblems.length > 30) problems.push(`... and ${caseProblems.length - 30} more case problems`);
  } else {
    const dup = executedIds.length - new Set(executedIds).size;
    if (dup) problems.push(`${dup} duplicate result names`);
  }
  return result(problems, `trx ${summary}; ${results.length} results over ${seen.size} methods (expected ${expected.size}); not passed ${notPassed.length}${expectedCases ? `; ${expectedCases.length} discovered cases checked` : ""}`);
}

/** Vitest JSON (--reporter=json): exact multiset of (file, full name) and all passed. Files are repo-relative with forward slashes. */
export function vitestIdentities(json, repoRoot) {
  const root = repoRoot.replace(/\\/g, "/").replace(/\/$/, "") + "/";
  const out = [];
  for (const f of json.testResults ?? []) {
    const file = f.name.replace(/\\/g, "/").replace(root, "");
    for (const a of f.assertionResults ?? []) out.push({ file, name: a.fullName, status: a.status });
  }
  return out;
}

export function checkVitest(json, repoRoot, expected) {
  const problems = [];
  if (!json) return result(["no vitest report"], "no report");
  const got = vitestIdentities(json, repoRoot);
  if (got.length === 0) problems.push("zero tests");
  if (json.success !== true) problems.push(`success=${json.success}`);
  for (const k of ["numFailedTests", "numPendingTests", "numTodoTests", "numFailedTestSuites"]) if ((json[k] ?? 0) !== 0) problems.push(`${k}=${json[k]}`);
  for (const t of got.filter((t) => t.status !== "passed").slice(0, 20)) problems.push(`not passed: ${t.file} > ${t.name} (${t.status})`);
  problems.push(...multisetDiff(got.map((t) => `${t.file} > ${t.name}`), expected.tests.map((t) => `${t.file} > ${t.name}`)));
  const files = new Set(got.map((t) => t.file));
  const expFiles = new Set(expected.files);
  for (const f of expected.files) if (!files.has(f)) problems.push(`expected file has no results: ${f}`);
  for (const f of files) if (!expFiles.has(f)) problems.push(`unexpected file: ${f}`);
  return result(problems, `${got.length} tests in ${files.size} files (expected ${expected.tests.length} in ${expected.files.length})`);
}

/** Playwright JSON report -> [{ project, file, title, status, flaky }]. status is the final result; flaky = passed only after a failed attempt. */
export function playwrightTests(json) {
  const out = [];
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const rs = t.results ?? [];
        const last = rs.length ? rs[rs.length - 1].status : "notRun";
        out.push({ project: t.projectName, file: spec.file, title: [...titles, spec.title].join(" > "), status: last, flaky: t.status === "flaky" || (rs.length > 1 && last === "passed") });
      }
    }
    for (const s of suite.suites ?? []) walk(s, [...titles, s.title]);
  };
  for (const s of json.suites ?? []) {   // a root suite is the spec file itself: its title is the file, kept separately
    for (const spec of s.specs ?? []) walk({ specs: [spec] }, []);
    for (const c of s.suites ?? []) walk(c, [c.title]);
  }
  return out;
}

export function checkPlaywright(json, expected) {
  const problems = [];
  if (!json) return result(["no Playwright report"], "no report");
  const got = playwrightTests(json);
  if (got.length === 0) problems.push("zero tests");
  for (const e of json.errors ?? []) problems.push(`global error: ${String(e.message ?? e).slice(0, 200)}`);
  const st = json.stats ?? {};
  if ((st.unexpected ?? 0) !== 0) problems.push(`stats.unexpected=${st.unexpected}`);
  if ((st.flaky ?? 0) !== 0) problems.push(`stats.flaky=${st.flaky}`);
  if (st.interrupted) problems.push(`stats.interrupted=${st.interrupted}`);
  for (const t of got.filter((t) => t.flaky)) problems.push(`flaky: [${t.project}] ${t.file} > ${t.title}`);
  const key = (t) => `[${t.project}] ${t.file} > ${t.title} :: ${t.status}`;
  problems.push(...multisetDiff(got.map(key), expected.tests.map(key)));
  const counts = got.reduce((a, t) => ((a[t.status] = (a[t.status] ?? 0) + 1), a), {});
  return result(problems, `${got.length} tests ${JSON.stringify(counts)} (expected ${expected.tests.length})`);
}

/** node --test with the junit reporter: exact multiset of (file, name, status). */
export function nodeJunitTests(xml) {
  return [...xml.matchAll(/<testcase name="([^"]*)"[^>]*?file="([^"]*)"(\s*\/>|>([\s\S]*?)<\/testcase>)/g)].map((m) => {
    const body = m[4] ?? "";
    const status = /<skipped/.test(body) ? "skipped" : /<failure|<error/.test(body) ? "failed" : "passed";
    return { file: decode(m[2]).replace(/\\/g, "/").replace(/^.*?\/(tests\/)/, "$1"), name: decode(m[1]), status };
  });
}

export function checkNodeJunit(xml, expected) {
  const problems = [];
  if (!xml) return result(["no junit report"], "no report");
  const got = nodeJunitTests(xml);
  if (got.length === 0) problems.push("zero tests");
  const key = (t) => `${t.file} > ${t.name} :: ${t.status}`;
  problems.push(...multisetDiff(got.map(key), expected.tests.map(key)));
  for (const t of got.filter((t) => t.status === "failed")) problems.push(`failed: ${t.file} > ${t.name}`);
  return result(problems, `${got.length} node tests (expected ${expected.tests.length})`);
}

/** The strict accumulated chain: evidence.json, meta.json, client-build.json and the runner log. */
export function checkChain({ evidence, meta, clientBuild, log }, expected, candidate) {
  const problems = [];
  if (!evidence) return result(["no evidence.json"], "no evidence");
  if (evidence.label !== "FRESH") problems.push(`label ${evidence.label} (expected FRESH)`);
  if (evidence.exitCode !== 0) problems.push(`evidence exitCode ${evidence.exitCode}`);
  for (const [k, v] of Object.entries(expected.counts)) if (evidence.counts?.[k] !== v) problems.push(`count ${k}=${evidence.counts?.[k]} (expected ${v})`);
  const mc = evidence.manifestCheck ?? {};
  if (mc.mode !== "FULL") problems.push(`manifest mode ${mc.mode} (expected FULL)`);
  if (mc.manifestSha256 !== expected.manifestSha256) problems.push(`manifest sha ${mc.manifestSha256}`);
  if ((mc.problems ?? ["missing"]).length) problems.push(`manifest problems ${JSON.stringify(mc.problems)}`);
  const recs = (evidence.records ?? []).map((r) => `${r.stepId} :: ${r.outcome}`);
  problems.push(...multisetDiff(recs, expected.records.map((r) => `${r.stepId} :: ${r.outcome}`)));
  for (const r of evidence.records ?? []) if (candidate && r.implementationSha !== candidate) { problems.push(`record ${r.stepId} implementationSha ${r.implementationSha} is not the candidate`); break; }
  if (!meta) problems.push("no meta.json");
  else {
    if (meta.resumed !== false) problems.push(`meta.resumed=${meta.resumed}`);
    if ((meta.onlyStage ?? ["?"]).length) problems.push(`meta.onlyStage=${JSON.stringify(meta.onlyStage)}`);
    if (meta.clockMode !== "injected") problems.push(`meta.clockMode=${meta.clockMode}`);
    if (candidate && meta.implementationSha !== candidate) problems.push(`meta.implementationSha ${meta.implementationSha} is not the candidate`);
  }
  if (!clientBuild) problems.push("no client-build.json");
  else if (candidate && clientBuild.commit !== candidate) problems.push(`client build commit ${clientBuild.commit} is not the candidate`);
  const sw = /Evidence builder switches: (.*)/.exec(log ?? "")?.[1] ?? "";
  if (!/--require-no-blocking/.test(sw)) problems.push("the runner log does not show a strict (--require-no-blocking) evidence build");
  return result(problems, `chain ${evidence.label} ${JSON.stringify(evidence.counts)} mode ${mc.mode}`);
}

/** A step's log: an abort or a crashed host fails it whatever the exit code says. */
export function checkLog(text, { exitCode, expectedExit = 0 }) {
  const problems = [];
  if (exitCode !== expectedExit) problems.push(`exit code ${exitCode} (expected ${expectedExit})`);
  if (/Test Run Aborted|Test host process crashed|active test run was aborted/i.test(text ?? "")) problems.push("the log reports an aborted test run");
  if (/STEP-THREW:/.test(text ?? "")) problems.push("the step's script threw an error");
  return result(problems, `exit ${exitCode}`);
}

/** Leak accounting: two inventories (LeakInventory.ps1) compared by identity. allowed: names/prefixes that may appear (the window's own evidence folder). */
export function compareLeak(before, after, allowed = []) {
  const problems = [];
  if (!before || !after) return result(["missing inventory"], "missing inventory");
  const isAllowed = (n) => allowed.some((a) => n === a || n.startsWith(a));
  const sets = [
    ["template/temp file", (i) => i.files.map((f) => f.name)],
    ["database", (i) => i.databases.map((d) => d.name)],
    ["login", (i) => i.logins],
    ["Temp folder", (i) => i.folders],
    ["runner output folder", (i) => i.runFolders],
  ];
  for (const [label, pick] of sets) {
    const b = new Set(pick(before)), a = new Set(pick(after));
    for (const n of a) if (!b.has(n) && !isAllowed(n)) problems.push(`new ${label}: ${n}`);
    for (const n of b) if (!a.has(n)) problems.push(`${label} removed (Stage 2 removes nothing it did not create): ${n}`);
  }
  return result(problems, `before ${before.databases.length} db/${before.files.length} files; after ${after.databases.length} db/${after.files.length} files`);
}

/** A window: every planned step has a record, in order, and each passed. */
export function checkWindow(planSteps, records) {
  const problems = [];
  const byId = new Map(records.map((r) => [r.stepId, r]));
  for (const s of planSteps) {
    const r = byId.get(s.id);
    if (!r) problems.push(`planned step ${s.id} has no record (component missing)`);
    else if (r.verdict !== "PASS") problems.push(`step ${s.id} verdict ${r.verdict}`);
  }
  for (const r of records) if (!planSteps.some((s) => s.id === r.stepId)) problems.push(`record for an unplanned step ${r.stepId}`);
  return result(problems, `${records.length} of ${planSteps.length} steps recorded`);
}

/** Multiset difference as readable problems (at most 20 of each kind). */
export function multisetDiff(got, expected) {
  const count = (xs) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());
  const g = count(got), e = count(expected), problems = [];
  const missing = [], extra = [];
  for (const [k, n] of e) if ((g.get(k) ?? 0) < n) missing.push(`${k}${n - (g.get(k) ?? 0) > 1 ? ` (x${n - (g.get(k) ?? 0)})` : ""}`);
  for (const [k, n] of g) if ((e.get(k) ?? 0) < n) extra.push(`${k}${n - (e.get(k) ?? 0) > 1 ? ` (x${n - (e.get(k) ?? 0)})` : ""}`);
  for (const k of missing.slice(0, 20)) problems.push(`missing: ${k}`);
  if (missing.length > 20) problems.push(`... and ${missing.length - 20} more missing`);
  for (const k of extra.slice(0, 20)) problems.push(`unexpected: ${k}`);
  if (extra.length > 20) problems.push(`... and ${extra.length - 20} more unexpected`);
  return problems;
}

/**
 * C3 (Stage 1 R02 review): the final integrated check over all window runs of the frozen plan.
 * windows = [{ folder, record (window.json), verdict (window-verdict.json), steps (steps.jsonl records), identity (reports/build-identity.json or null) }],
 * given in the order the windows were run. PASS only if every planned window has exactly one passed, non-dry run, all on the same candidate and on the
 * frozen plan (planSha), each holding exactly its planned steps in plan order, all PASS, the windows in order in time, and the build identity of every
 * window (chain host, test assemblies, client build) non-empty in every part and equal to each other.
 * carry (RC-PRE-N013, optional; null = the rule above unchanged): the verified Window 1 carry-forward from Evaluate-Stage2.mjs (carryForward.mjs) -
 * { ok, problems, sourceCandidate, successorCandidate, firstWindowPlanSha256, summary }. Then window 1 must be on sourceCandidate with the original plan
 * firstWindowPlanSha256 and every later window on successorCandidate with planSha (the successor plan),
 * each build identity taken for its own window's candidate; the identity parts must still be equal, and any carry-forward problem fails the stage.
 */
export function checkStage2(plan, planSha, windows, carry = null) {
  const problems = [];
  if (carry) for (const p of carry.ok ? [] : carry.problems.length ? carry.problems : ["carry-forward refused"]) problems.push(`carry-forward: ${p}`);
  // ALV-N028 two-window plan: the backend batches and their union are planned together (backendBatches.mjs); each step's own verdict is checked below.
  for (const p of checkBatchPlan(plan.steps).problems) problems.push(`plan: ${p}`);
  const numbers = [...new Set(plan.steps.map((s) => s.window))].sort((a, b) => a - b);
  if (windows.length !== numbers.length) problems.push(`${windows.length} window runs given, the plan has ${numbers.length} windows (${numbers.join(", ")})`);
  const candidate = windows[0]?.record?.candidate;
  let lastEnd = "";
  numbers.forEach((n, i) => {
    const w = windows[i];
    if (!w) { problems.push(`window ${n}: no run`); return; }
    const tag = `window ${n} (${w.folder})`;
    if (!w.record || !w.verdict) { problems.push(`${tag}: window.json or window-verdict.json missing`); return; }
    if (Number(w.record.window) !== n) problems.push(`${tag}: is a window ${w.record.window} run, expected window ${n} in this position`);
    if (w.verdict.dryRun) problems.push(`${tag}: a dry run`);
    if (w.verdict.verdict !== "PASS") problems.push(`${tag}: verdict ${w.verdict.verdict}`);
    if (w.verdict.stoppedAt) problems.push(`${tag}: stopped at ${w.verdict.stoppedAt}`);
    if (!/^[0-9a-f]{40}$/.test(w.record.candidate ?? "")) problems.push(`${tag}: no full candidate sha`);
    else if (carry) {
      const want = i === 0 ? carry.sourceCandidate : carry.successorCandidate;
      if (w.record.candidate !== want) problems.push(`${tag}: candidate ${w.record.candidate}, the carry-forward expects ${want}`);
    }
    else if (w.record.candidate !== candidate) problems.push(`${tag}: candidate ${w.record.candidate}, window ${numbers[0]} ran ${candidate}`);
    const wantPlan = carry && i === 0 ? carry.firstWindowPlanSha256 : planSha;   // carry-forward: window 1 ran the original plan, later windows the successor plan
    if (w.record.planSha256 !== wantPlan) problems.push(`${tag}: plan ${w.record.planSha256}, the frozen plan is ${wantPlan}`);
    const planned = plan.steps.filter((s) => s.window === n).map((s) => s.id);
    const got = (w.steps ?? []).map((r) => r.stepId);
    if (got.length !== planned.length || got.some((id, k) => id !== planned[k])) problems.push(`${tag}: ${got.length} step records, expected the ${planned.length} planned steps in plan order`);
    for (const r of w.steps ?? []) if (r.verdict !== "PASS") problems.push(`${tag}: step ${r.stepId} verdict ${r.verdict}`);
    const first = w.steps?.[0]?.startedUtc ?? "";
    if (lastEnd && first && first < lastEnd) problems.push(`${tag}: starts ${first}, before the previous window ended ${lastEnd}`);
    lastEnd = w.verdict.endedUtc ?? lastEnd;
  });
  for (const w of windows) {
    if (!w) continue;
    const parts = w.identity?.parts;
    for (const k of ["chainHost", "testAssembly", "clientDist"]) {
      const v = parts?.[k];
      if (!v || (typeof v === "object" && Object.keys(v).length === 0)) problems.push(`build identity of window ${w.record?.window}: ${k} is empty or missing`);
    }
    const own = carry ? w.record?.candidate : candidate;
    if (w.identity && w.identity.candidate !== own) problems.push(`build identity of window ${w.record?.window}: taken for ${w.identity.candidate}, not ${own}`);
  }
  for (const w of windows.slice(1))
    if (windows[0]?.identity?.parts && w?.identity?.parts && JSON.stringify(windows[0].identity.parts) !== JSON.stringify(w.identity.parts))
      problems.push(`build identity of window ${w.record?.window} differs from window ${windows[0].record?.window}`);
  const total = windows.reduce((n, w) => n + (w?.steps?.length ?? 0), 0);
  if (carry) return result(problems, `${windows.length} windows, ${total} of ${plan.steps.length} steps (${numbers.map((n) => plan.steps.filter((s) => s.window === n).length).join("/")}); ${carry.summary}; ${windows.slice(1).map((w) => `window ${w?.record?.window} run ${w?.record?.run} on ${w?.record?.candidate}`).join("; ")}`);
  return result(problems, `${windows.length} windows, ${total} of ${plan.steps.length} steps (${numbers.map((n) => plan.steps.filter((s) => s.window === n).length).join("/")}) on ${candidate ?? "?"}`);
}
