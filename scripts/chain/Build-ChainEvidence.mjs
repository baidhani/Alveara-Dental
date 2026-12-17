// ALV-N019 (R05 PKG-01, section 6): turns one chain run's raw results into the evidence file and the run's exit code.
//
// Inputs (all written by scripts/Invoke-AccumulatedChain.ps1 inside the run's evidence folder):
//   --playwright <json>   Playwright's JSON report for the stage spec
//   --runner <json>       steps the runner itself performed (for example the COPY_ONLY checkpoint): [{ stepId, title, passed, detail }]
//   --meta <json>         { runId, stage, implementationSha, schemaVersion, resumed, clockMode }
//   --out <file>          where the evidence file is written
//   --manifest <json>     ALV-N028 G9: the expected-step manifest; the report must match it (scripts/chain/ChainManifest.mjs). Required with --require-no-blocking
//   --expect-manifest-sha <hex>  the manifest's canonical hash when the run started (a strict run refuses a manifest changed during the run)
// Each record is { runId, stage, stepId, title, outcome, evidencePath, implementationSha, schemaVersion, resumed, clockMode, findingIds, entries, staleEntries, detail }.
// A failing step tagged with a finding that has an OPEN entry in docs/stabilization/TRACKED_EXCEPTIONS.json is TRACKED_EXCEPTION, never PASS.
// Exit: 0 all steps PASS (or only non-blocking exceptions), 1 any FAIL / SKIPPED_BLOCKED / blocking TRACKED_EXCEPTION, 2 an input could not be read.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalSha256, checkRun, loadManifest, titleIdOf } from "./ChainManifest.mjs";
import { defaultDispositionPath, defaultRegisterPath, dispositionFindingIds, findingIdsIn, loadTrackedExceptions, resolveOutcome, runExitCode, unregisteredStepFindings } from "../stabilization/trackedExceptions.mjs";

const STEP_ID = /^([A-Z]{1,2}-\d{2,3}[a-z]?|\d+\.\d{2})\b/;

/** Flattens Playwright's nested suites into [{ title, status, error }]. status: passed | failed | skipped | timedOut | interrupted. */
export function flattenPlaywright(report) {
  const out = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const results = t.results ?? [];
        const last = results[results.length - 1];
        out.push({ title: spec.title, status: t.status === "expected" ? "passed" : t.status === "skipped" ? "skipped" : last?.status ?? "failed", error: last?.error?.message ?? "" });
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const s of report.suites ?? []) walk(s);
  return out;
}

export function stepIdOf(title) {
  const stable = titleIdOf(title);   // ALV-N028 G9: "[S04.0030] 3.12 ..." -> S04.0030
  if (stable) return stable;
  const m = STEP_ID.exec(title);
  return m ? m[1] : title.split(/\s/)[0];
}

/** Builds the evidence records and the exit code. Pure: same inputs, same output. */
export function buildEvidence({ playwright, runnerSteps, meta, evidencePath }, trackedRegister, { requireNoBlocking = false } = {}) {
  const steps = [
    ...flattenPlaywright(playwright).map((t) => ({ title: t.title, passed: t.status === "passed", skipped: t.status === "skipped", detail: t.error })),
    ...runnerSteps.map((s) => ({ title: s.title, passed: s.passed === true, skipped: false, detail: s.detail ?? "", stepId: s.stepId })),
  ];
  const records = steps.map((s) => {
    const findingIds = findingIdsIn(s.title);
    const base = s.skipped ? { outcome: "SKIPPED_BLOCKED", entries: [], staleEntries: [] } : resolveOutcome({ passed: s.passed, findingIds }, trackedRegister);
    return {
      runId: meta.runId, stage: meta.stage, stepId: s.stepId ?? stepIdOf(s.title), title: s.title, outcome: base.outcome, evidencePath,
      implementationSha: meta.implementationSha, schemaVersion: meta.schemaVersion, resumed: meta.resumed === true, clockMode: meta.clockMode,
      findingIds, entries: base.entries, staleEntries: base.staleEntries, detail: s.detail,
    };
  });
  const exitCode = runExitCode(records, trackedRegister, { requireNoBlocking });
  const counts = Object.fromEntries(["PASS", "FAIL", "TRACKED_EXCEPTION", "SKIPPED_BLOCKED"].map((o) => [o, records.filter((r) => r.outcome === o).length]));
  return { evidence: { evidenceSchemaVersion: 1, runId: meta.runId, stage: meta.stage, label: meta.resumed === true ? "RESUMED" : "FRESH", counts, exitCode, records }, exitCode };
}

/** Reads JSON the PowerShell runner wrote; Windows PowerShell 5.1 puts a byte-order mark at the start of a UTF-8 file, which JSON.parse rejects. */
export function readJson(file) { return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, "")); }

function arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }

export function run(argv, write = (line) => console.log(line)) {
  const files = { playwright: arg(argv, "--playwright"), runner: arg(argv, "--runner"), meta: arg(argv, "--meta"), out: arg(argv, "--out") };
  for (const [k, v] of Object.entries(files)) if (!v) { write(`ERROR missing --${k}`); return 2; }
  let playwright, runnerSteps, meta, tracked;
  try {
    playwright = readJson(files.playwright);
    runnerSteps = readJson(files.runner);
    meta = readJson(files.meta);
    // ALV-N028 preflight G7 (register agreement): every register finding must be in the disposition register. --register and --disposition are for tests; runs use the committed files.
    tracked = loadTrackedExceptions(arg(argv, "--register") ?? defaultRegisterPath(), dispositionFindingIds(arg(argv, "--disposition") ?? defaultDispositionPath()));
  } catch (e) { write(`ERROR ${e.message}`); return 2; }
  const strict = argv.includes("--require-no-blocking");
  let manifestCheck = null;
  const manifestFile = arg(argv, "--manifest");
  if (strict && !manifestFile) { write("ERROR --require-no-blocking certifies a run against the expected-step manifest; --manifest is missing"); return 2; }
  if (manifestFile) {
    try {
      const { manifest } = loadManifest(manifestFile);
      const sha = canonicalSha256(manifestFile);
      manifestCheck = { manifestSha256: sha, ...checkRun(manifest, playwright, meta, { strict, manifestSha256: sha, expectedManifestSha256: arg(argv, "--expect-manifest-sha") ?? null, runnerSteps }) };
    } catch (e) { write(`ERROR cannot read the expected-step manifest: ${e.message}`); return 2; }
  }
  const built = buildEvidence({ playwright, runnerSteps, meta, evidencePath: path.dirname(path.resolve(files.out)) }, tracked, { requireNoBlocking: strict });
  const evidence = built.evidence;
  let exitCode = built.exitCode;
  if (manifestCheck) {
    evidence.manifestCheck = manifestCheck;
    if (manifestCheck.mode === "PARTIAL" && evidence.label === "FRESH") evidence.label = "PARTIAL";   // never qualifying, never certifiable
    if (manifestCheck.problems.length > 0) exitCode = 1;
    evidence.exitCode = exitCode;
  }
  writeFileSync(files.out, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  // ALV-N028 preflight G7: a step that names a finding the register neither tracks nor lists as having no exception refuses the run (the evidence file is kept for diagnosis)
  const unregistered = unregisteredStepFindings(evidence.records, tracked);
  if (unregistered.length > 0) {
    for (const u of unregistered) write(`ERROR step ${u.stepId} names ${u.findingId}, which is neither in the tracked-exception register nor in its noExceptionFindingIds`);
    return 2;
  }
  for (const r of evidence.records) write(`${r.outcome.padEnd(17)} ${r.stepId}  ${r.title}${r.staleEntries.length ? `   (stale tracked entry: ${r.staleEntries.join(", ")})` : ""}`);
  for (const x of manifestCheck?.problems ?? []) write(`MANIFEST          ${x}`);
  write(`${evidence.label} run ${meta.runId} stage ${meta.stage}: ${Object.entries(evidence.counts).map(([k, v]) => `${k} ${v}`).join(", ")}; exit ${exitCode}`);
  return exitCode;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = run(process.argv.slice(2));
