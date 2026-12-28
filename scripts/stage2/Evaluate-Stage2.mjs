// ALV-N028 Stage 2 (contract F-3): evaluate one step's raw results, or a whole window, against the frozen plan and expectations.
//   node scripts/stage2/Evaluate-Stage2.mjs step   --plan <plan.json> --step <id> --out <S> --exit <code> --candidate <sha> [--write <verdict.json>] [--leak-baseline <json>] [--first-window <folder>]
//   node scripts/stage2/Evaluate-Stage2.mjs window --plan <plan.json> --window <n> --out <S>
//   node scripts/stage2/Evaluate-Stage2.mjs stage2 --plan <plan.json> --windows <S1>,<S2>,<S3>   (C3: the final integrated check over all window runs)
//        [--carry-forward <repo-relative record>]   RC-PRE-N013: window 1 ran on the record's source candidate and is carried forward (scripts/stage2/carryForward.mjs)
//   node scripts/stage2/Evaluate-Stage2.mjs carry-forward --plan <plan.json> --record <repo-relative record> --candidate <successor sha> --first-window <folder>
//        RC-PRE-N013: the driver's fail-closed check before a later window may name a window 1 run on another candidate. Without these options nothing changes.
// Exit 0 = PASS, 1 = FAIL, 2 = usage error. It reads only the files the step produced under <S> and the expectation files the plan names; it changes nothing else.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkLog, checkTrx, checkVitest, checkPlaywright, checkNodeJunit, checkChain, compareLeak, checkWindow, checkStage2 } from "./stage2Checks.mjs";
import { checkTrxBatch, checkTrxUnion, checkBatchIdentity, checkListed } from "./backendBatches.mjs";
import { verifyCarryForward } from "./carryForward.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const mode = args[0];
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const readText = (p) => (p && existsSync(p) ? readFileSync(p, "utf8").replace(/^﻿/, "") : null);
const readJson = (p) => { const t = readText(p); return t === null ? null : JSON.parse(t); };
const fail = (msg) => { console.error(msg); process.exit(2); };

const planPath = opt("plan") ?? fail("--plan is required");
const plan = readJson(planPath) ?? fail(`cannot read the plan ${planPath}`);
const S = opt("out") ?? (mode === "stage2" || mode === "carry-forward" ? "" : fail("--out is required"));
const W1 = opt("first-window");
const expand = (s) => s.replaceAll("{S}", S).replaceAll("{REPO}", repo).replaceAll("{W1}", W1 ?? "{W1}");
const expectation = (rel) => readJson(path.join(repo, rel)) ?? { missing: rel };

function evaluateStep(step) {
  const exitCode = Number(opt("exit"));
  const candidate = opt("candidate");
  const log = readText(path.join(S, "logs", `${step.id}.log`));
  const parts = [];
  parts.push(["log", log === null ? { ok: false, summary: "no log", problems: ["the step wrote no log"] } : checkLog(log, { exitCode })]);
  const c = step.check ?? { type: "log" };
  const exp = c.expect ? expectation(c.expect) : null;
  if (exp?.missing) parts.push(["expectation", { ok: false, summary: "missing", problems: [`the expectation file ${exp.missing} is missing`] }]);
  else if (c.type === "trx") parts.push(["trx", checkTrx(readText(expand(c.report)), exp.methods, exp.cases)]);
  // ALV-N028 backend batches: one batch's trx against its own cases; the union step reads every batch report ({BATCH} = each batch id).
  else if (c.type === "trx-batch") {
    parts.push(["trx-batch", checkTrxBatch(readText(expand(c.report)), exp, c.batch)]);
    parts.push(["batch-identity", checkBatchIdentity(readJson(expand(c.identityRecord ?? "")), readJson(expand(c.buildIdentity ?? "")), candidate)]);
  }
  else if (c.type === "list-tests") parts.push(["list-tests", checkListed(log, exp)]);
  else if (c.type === "trx-union") parts.push(["trx-union", checkTrxUnion(Object.fromEntries((exp.batches ?? []).map((b) => [b.id, readText(expand(c.report.replaceAll("{BATCH}", b.id)))])), exp)]);
  else if (c.type === "vitest") parts.push(["vitest", checkVitest(readJson(expand(c.report)), repo, exp)]);
  else if (c.type === "playwright") parts.push(["playwright", checkPlaywright(readJson(expand(c.report)), exp)]);
  else if (c.type === "junit") parts.push(["junit", checkNodeJunit(readText(expand(c.report)), exp)]);
  else if (c.type === "chain") {
    const dir = /Evidence kept in (.+)/.exec(log ?? "")?.[1]?.trim();
    const at = (f) => (dir ? readJson(path.join(dir, f)) : null);
    parts.push(["chain", dir ? checkChain({ evidence: at("evidence.json"), meta: at("meta.json"), clientBuild: at("client-build.json"), log }, exp, candidate)
      : { ok: false, summary: "no evidence folder", problems: ["the runner log names no evidence folder"] }]);
  }
  else if (c.type === "leak") {
    const now = readJson(expand(c.report));
    if (c.compare) parts.push(["leak-window", compareLeak(readJson(expand(c.compare)), now, c.allowed ?? [])]);
    const base = opt("leak-baseline");
    if (base) parts.push(["leak-baseline", compareLeak(readJson(base), now, c.allowed ?? [])]);
    if (!now) parts.push(["leak", { ok: false, summary: "no inventory", problems: ["the inventory file is missing"] }]);
  }
  else if (c.type !== "log") parts.push(["check", { ok: false, summary: "unknown", problems: [`unknown check type ${c.type}`] }]);
  // Log content rules (any type): each logRequire pattern must match at least `min` lines; no logForbid pattern may match any line.
  if (c.logRequire || c.logForbid) {
    const lines = (log ?? "").split(/\r?\n/);
    const problems = [];
    for (const r of c.logRequire ?? []) { const n = lines.filter((l) => new RegExp(r.pattern).test(l)).length; if (n < (r.min ?? 1)) problems.push(`"${r.pattern}" found ${n} times, at least ${r.min ?? 1} required`); }
    for (const f of c.logForbid ?? []) { const hit = lines.find((l) => new RegExp(f, "i").test(l)); if (hit) problems.push(`forbidden "${f}": ${hit.trim().slice(0, 200)}`); }
    parts.push(["log-content", { ok: problems.length === 0, summary: problems.length ? `${problems.length} problems` : "as required", problems }]);
  }
  // The chain's own client build must be the build window 1 recorded (same hash function, scripts/chain/ClientBuildIdentity.mjs).
  if (c.type === "chain" && c.clientIdentity) {
    const dir = /Evidence kept in (.+)/.exec(log ?? "")?.[1]?.trim();
    const chainBuild = dir ? readJson(path.join(dir, "client-build.json")) : null;
    const recorded = readJson(expand(c.clientIdentity));
    const want = recorded?.parts?.clientDist?.buildSha256;
    const ok = !!want && chainBuild?.buildSha256 === want;
    parts.push(["client-identity", { ok, summary: ok ? "chain client build = window 1 dist" : "differs", problems: ok ? [] : [`chain client build ${chainBuild?.buildSha256 ?? "(none)"} is not the recorded dist ${want ?? "(none)"}`] }]);
  }
  const ok = parts.every(([, r]) => r.ok);
  return { stepId: step.id, component: step.component, verdict: ok ? "PASS" : "FAIL", exitCode, parts: Object.fromEntries(parts) };
}

if (mode === "step") {
  const id = opt("step") ?? fail("--step is required");
  const step = plan.steps.find((s) => s.id === id) ?? fail(`the plan has no step ${id}`);
  const v = evaluateStep(step);
  if (opt("write")) writeFileSync(opt("write"), JSON.stringify(v, null, 2) + "\n");
  const problems = Object.entries(v.parts).flatMap(([k, r]) => r.problems.map((p) => `${k}: ${p}`));
  for (const p of problems.slice(0, 40)) console.log(`  ${p}`);
  console.log(`${v.verdict} ${id}: ${Object.entries(v.parts).map(([k, r]) => `${k} ${r.summary}`).join("; ")}`);
  process.exit(v.verdict === "PASS" ? 0 : 1);
} else if (mode === "window") {
  const w = Number(opt("window"));
  const planned = plan.steps.filter((s) => s.window === w);
  const recs = (readText(path.join(S, "steps.jsonl")) ?? "").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const r = checkWindow(planned, recs);
  for (const p of r.problems) console.log(`  ${p}`);
  console.log(`${r.ok ? "PASS" : "FAIL"} window ${w}: ${r.summary}`);
  process.exit(r.ok ? 0 : 1);
} else if (mode === "stage2") {
  const folders = (opt("windows") ?? fail("--windows is required")).split(",").filter(Boolean);
  const planSha = createHash("sha256").update(readFileSync(planPath)).digest("hex");
  const windows = folders.map((f) => ({
    folder: f,
    record: readJson(path.join(f, "window.json")),
    verdict: readJson(path.join(f, "window-verdict.json")),
    steps: (readText(path.join(f, "steps.jsonl")) ?? "").split("\n").filter(Boolean).map((l) => JSON.parse(l)),
    identity: readJson(path.join(f, "reports", "build-identity.json")),
  }));
  const recordPath = opt("carry-forward");
  let carry = null;
  if (recordPath) {
    const successor = windows[1]?.record?.candidate;
    const v = verifyCarryForward({ repo, recordPath, successor, firstWindowFolder: windows[0]?.folder, planPath });
    const problems = [...v.problems];
    for (const w of windows.slice(1)) if (w.record?.carryForward?.record !== recordPath) problems.push(`window ${w.record?.window} (${w.folder}) was not run with the carry-forward record ${recordPath}`);
    carry = { ok: problems.length === 0, problems, sourceCandidate: v.record?.sourceCandidate, successorCandidate: successor, firstWindowPlanSha256: v.record?.planSha256, summary: v.summary };
  }
  const r = checkStage2(plan, planSha, windows, carry);
  for (const p of r.problems) console.log(`  ${p}`);
  console.log(`${r.ok ? "PASS" : "FAIL"} stage 2: ${r.summary}`);
  process.exit(r.ok ? 0 : 1);
} else if (mode === "carry-forward") {
  const recordPath = opt("record") ?? fail("--record is required");
  const v = verifyCarryForward({ repo, recordPath, successor: opt("candidate"), firstWindowFolder: opt("first-window"), planPath });
  for (const p of v.problems) console.log(`  ${p}`);
  console.log(`${v.ok ? "PASS" : "FAIL"} carry-forward: ${v.summary}`);
  process.exit(v.ok ? 0 : 1);
} else fail("usage: Evaluate-Stage2.mjs step|window|stage2|carry-forward ...");
