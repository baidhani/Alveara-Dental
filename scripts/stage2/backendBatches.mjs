// ALV-N028 (owner order 2026-12-16): the backend suite as sequential, class-based batches.
// - buildPartition: the frozen `dotnet test --list-tests` cases -> batches of whole test classes, each with its exact vstest filter, cases and methods.
// - verifyPartition: proves the partition independently: every case in exactly one batch, and each batch's filter, applied the way vstest applies
//   `FullyQualifiedName~` (a substring of the method's fully qualified name) to EVERY case of the inventory, selects exactly that batch's cases.
// - checkTrxBatch: one batch's trx against that batch's cases (missing, duplicate, unexpected, not passed, run not Completed all fail; see checkTrx).
// - checkTrxUnion: all batch reports together against the whole inventory: every batch present, every case exactly once across the batches.
import { createHash } from "node:crypto";
import { checkTrx, checkCases, methodIdentity } from "./stage2Checks.mjs";

const NS = "Alveara.Api.Tests.";

/** The cases of a `dotnet test --list-tests` output, one per listed line, in listed order. */
export function listedCases(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => /The following Tests are available/.test(l));
  return start < 0 ? [] : lines.slice(start + 1).filter((l) => /^    \S/.test(l)).map((l) => l.trim());
}

export const classOf = (caseName) => { const m = methodIdentity(caseName); return m.slice(0, m.lastIndexOf(".")); };
export const filterTokenOf = (cls) => `${cls}.`;
export const filterOf = (classes) => classes.map((c) => `FullyQualifiedName~${filterTokenOf(c)}`).join("|");

/**
 * Splits the classes, in name order, into contiguous batches whose weight stays at or under `maxWeight` (a class is never split; a class heavier
 * than the limit gets a batch of its own). weightOf(cls, cases) defaults to the number of cases.
 */
export function buildPartition(cases, { maxWeight, weightOf = (_c, n) => n, idPrefix = "B", capMinutes = null, secondsWeights = false }) {
  const byClass = new Map();
  for (const c of cases) { const k = classOf(c); if (!byClass.has(k)) byClass.set(k, []); byClass.get(k).push(c); }
  const classes = [...byClass.keys()].sort();
  const batches = [];
  let cur = null;
  for (const cls of classes) {
    const w = weightOf(cls, byClass.get(cls).length);
    if (!cur || (cur.weight + w > maxWeight && cur.classes.length > 0)) { cur = { classes: [], weight: 0 }; batches.push(cur); }
    cur.classes.push(cls); cur.weight += w;
  }
  return {
    schema: "alv-n028-backend-partition/1",
    inventory: { cases: cases.length, methods: new Set(cases.map(methodIdentity)).size, classes: classes.length, sha256: sha(cases) },
    cases,
    batches: batches.map((b, i) => {
      const bc = b.classes.flatMap((c) => byClass.get(c));
      return { id: `${idPrefix}${String(i + 1).padStart(2, "0")}`, weight: Math.round(b.weight * 10) / 10,
        ...(secondsWeights ? { estimateMinutes: Math.max(1, Math.ceil(b.weight / 60)) } : {}), ...(capMinutes ? { capMinutes } : {}),
        filter: filterOf(b.classes), classes: b.classes,
        cases: bc, methods: [...new Set(bc.map(methodIdentity))].sort() };
    }),
  };
}

const sha = (cases) => createHash("sha256").update(cases.join("\n")).digest("hex");

/** Independent proof of a partition against the inventory it names. Returns a list of problems (empty = sound). */
export function verifyPartition(p, inventoryCases) {
  const problems = [];
  if (p.inventory.sha256 !== sha(inventoryCases)) problems.push("the partition was built from a different inventory");
  if (p.cases.length !== inventoryCases.length) problems.push(`partition lists ${p.cases.length} cases, inventory ${inventoryCases.length}`);
  const seenClass = new Map();
  for (const b of p.batches) for (const c of b.classes) {
    if (seenClass.has(c)) problems.push(`class ${c} is in ${seenClass.get(c)} and ${b.id}`);
    seenClass.set(c, b.id);
    if (!c.startsWith(NS) || c.slice(NS.length).includes(".") || c.includes("+")) problems.push(`class ${c} is not a top-level class of ${NS.slice(0, -1)}: its filter cannot be proved exact`);
  }
  problems.push(...checkCases(p.batches.flatMap((b) => b.cases), inventoryCases).map((x) => `union: ${x}`));
  for (const b of p.batches) {
    const tokens = b.filter.split("|").map((t) => t.replace(/^FullyQualifiedName~/, ""));
    const selected = inventoryCases.filter((c) => tokens.some((t) => methodIdentity(c).includes(t)));
    const diff = checkCases(selected, b.cases);
    for (const x of diff.slice(0, 10)) problems.push(`${b.id} filter: ${x}`);
    const methods = [...new Set(b.cases.map(methodIdentity))].sort();
    if (JSON.stringify(methods) !== JSON.stringify(b.methods)) problems.push(`${b.id}: methods do not match its cases`);
  }
  if (problems.length === 0 && p.batches.reduce((n, b) => n + b.cases.length, 0) !== inventoryCases.length) problems.push("batch case counts do not add up to the inventory");
  return problems;
}

/** One batch's trx: exactly that batch's cases, all passed, run Completed. */
export function checkTrxBatch(trxText, partition, batchId) {
  const b = partition?.batches?.find((x) => x.id === batchId);
  if (!b) return { ok: false, summary: "no such batch", problems: [`the partition has no batch ${batchId}`] };
  return checkTrx(trxText, b.methods, b.cases);
}

/** All batch reports: each present and Completed, and every inventory case exactly once across them. reports: { [batchId]: trxText | null } */
export function checkTrxUnion(reports, partition) {
  const problems = [];
  const names = [];
  for (const b of partition.batches) {
    const t = reports[b.id];
    if (!t) { problems.push(`${b.id}: no trx report`); continue; }
    const outcome = /<ResultSummary outcome="([^"]+)"/.exec(t)?.[1];
    if (outcome !== "Completed") problems.push(`${b.id}: run outcome ${outcome ?? "missing"}`);
    for (const m of t.matchAll(/<UnitTestResult [^>]*testName="([^"]*)"[^>]*outcome="([^"]*)"/g)) {
      const name = m[1].replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
      names.push(name);
      if (m[2] !== "Passed") problems.push(`${b.id}: not passed: ${name} (${m[2]})`);
    }
  }
  for (const x of checkCases(names, partition.cases).slice(0, 40)) problems.push(`union: ${x}`);
  return { ok: problems.length === 0, summary: problems.length ? `${problems.length} problems` : `${partition.batches.length} batches, ${names.length} results = the ${partition.cases.length}-case inventory`, problems };
}

/**
 * A batch's identity record (Invoke-BackendBatch.mjs) against the window: run on the candidate (HEAD before and after), with the test assemblies equal
 * to the window's recorded build identity before AND after the batch, and not refused. record/buildIdentity are parsed JSON or null.
 */
export function checkBatchIdentity(record, buildIdentity, candidate) {
  const problems = [];
  if (!record) return { ok: false, summary: "no identity record", problems: ["the batch wrote no identity record"] };
  const want = buildIdentity?.parts?.testAssembly;
  const same = (x) => !!x && !!want && JSON.stringify(x) === JSON.stringify(want);
  if (record.refused) problems.push(...record.refused.map((r) => `refused: ${r}`));
  if (!/^[0-9a-f]{40}$/.test(candidate ?? "") || record.candidate !== candidate) problems.push(`batch candidate ${record.candidate}, the window runs ${candidate}`);
  if (record.headBefore !== candidate || record.headAfter !== candidate) problems.push(`HEAD before ${record.headBefore}, after ${record.headAfter ?? "(none)"}; candidate ${candidate}`);
  if (!want) problems.push("the window's build identity records no test assembly");
  if (!same(record.recordedTestAssembly)) problems.push("the batch compared against a different recorded identity");
  if (!same(record.before)) problems.push("test assemblies before the batch differ from the window's build identity");
  if (!same(record.after)) problems.push("test assemblies after the batch differ from the window's build identity");
  return { ok: problems.length === 0, summary: problems.length ? `${problems.length} problems` : "candidate and test build = the window's recorded identity, before and after", problems };
}

/** B-list: the build's discovered tests (`dotnet test --list-tests` output in the step log) must be exactly the partition's frozen inventory. */
export function checkListed(logText, partition) {
  const listed = listedCases(logText ?? "");
  if (listed.length === 0) return { ok: false, summary: "nothing listed", problems: ["the log lists no tests"] };
  const problems = checkCases(listed, partition.cases).map((x) => x.replace("result for an undiscovered case", "discovered but not in the frozen inventory").replace(/^missing case/, "in the frozen inventory but not discovered"));
  return { ok: problems.length === 0, summary: problems.length ? `${problems.length} problems` : `${listed.length} discovered cases = the frozen inventory`, problems: problems.slice(0, 40) };
}

/** Stage level: in the plan, every batch of the partition is a step, and the union step follows all of them in the same window. */
export function checkBatchPlan(planSteps) {
  const problems = [];
  const batches = planSteps.filter((s) => s.check?.type === "trx-batch");
  const unions = planSteps.filter((s) => s.check?.type === "trx-union");
  if (batches.length === 0) return { ok: true, summary: "no backend batches in this plan", problems };
  if (unions.length !== 1) problems.push(`${unions.length} union steps, expected 1`);
  const u = unions[0];
  if (u) {
    const ui = planSteps.indexOf(u);
    for (const b of batches) {
      if (b.window !== u.window) problems.push(`batch ${b.id} is in window ${b.window}, the union in window ${u.window}`);
      if (planSteps.indexOf(b) > ui) problems.push(`batch ${b.id} comes after the union`);
      if (b.check.expect !== u.check.expect) problems.push(`batch ${b.id} uses ${b.check.expect}, the union ${u.check.expect}`);
    }
  }
  if (!planSteps.some((s) => s.check?.type === "list-tests" && s.window === batches[0].window)) problems.push("no list-tests step before the batches");
  return { ok: problems.length === 0, summary: problems.length ? `${problems.length} problems` : `${batches.length} batches and one union in window ${u.window}`, problems };
}
