// ALV-N028 Stage 1 (contract F-3): turn a raw result or listing from the final pre-freeze tree into a frozen expectation file for Evaluate-Stage2.mjs.
//   node scripts/stage2/BuildStage2Expectations.mjs <kind> <source> <out.json> [--skip "<project>|<file>|<title>"]... [--source-note "<text>"]
// kinds: list-tests (dotnet --list-tests text), vitest (vitest JSON), junit (node --test junit), playwright (Playwright JSON of a run),
//        playwright-list (Playwright JSON of --list; every test expected to pass unless named by --skip), chain (chain evidence.json).
// A source that contains a failure, a flaky test or an unexpected skip is refused: an expectation is never taken from a red run.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseListTests, parseListCases, vitestIdentities, nodeJunitTests, playwrightTests } from "./stage2Checks.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const [kind, source, out] = process.argv.slice(2);
const flags = process.argv.slice(5);
const skips = flags.flatMap((f, i) => (f === "--skip" ? [flags[i + 1]] : []));
const note = flags.includes("--source-note") ? flags[flags.indexOf("--source-note") + 1] : undefined;
const die = (m) => { console.error(`refused: ${m}`); process.exit(1); };
if (!kind || !source || !out) die("usage: BuildStage2Expectations.mjs <kind> <source> <out.json> [--skip p|f|t]...");
if (!existsSync(source)) die(`no source ${source}`);
if (existsSync(out)) die(`${out} exists; expectations are written once`);
const text = readFileSync(source, "utf8").replace(/^﻿/, "");
const meta = { generator: "scripts/stage2/BuildStage2Expectations.mjs", kind, sourceFile: path.basename(source), note };
let body;

if (kind === "list-tests") {
  const methods = parseListTests(text);
  if (methods.length === 0) die("no tests listed");
  const cases = parseListCases(text);
  body = { methods, listedEntries: cases.length, cases };
} else if (kind === "vitest") {
  const j = JSON.parse(text);
  const t = vitestIdentities(j, repo);
  if (j.success !== true || t.some((x) => x.status !== "passed")) die("the vitest run did not pass in full");
  body = { files: [...new Set(t.map((x) => x.file))].sort(), tests: t.map(({ file, name }) => ({ file, name })) };
} else if (kind === "junit") {
  const t = nodeJunitTests(text).map((x) => ({ ...x, file: x.file }));
  if (t.length === 0 || t.some((x) => x.status === "failed")) die("the node test run has no tests or a failure");
  body = { tests: t };
} else if (kind === "playwright") {
  const j = JSON.parse(text);
  const t = playwrightTests(j);
  if (t.length === 0 || t.some((x) => x.flaky || !["passed", "skipped"].includes(x.status)) || (j.stats?.unexpected ?? 0) || (j.stats?.flaky ?? 0)) die("the Playwright run has a failure, a flaky test or no tests");
  body = { tests: t.map(({ project, file, title, status }) => ({ project, file, title, status })) };
} else if (kind === "playwright-list") {
  const j = JSON.parse(text);
  const t = playwrightTests(j);
  if (t.length === 0) die("the listing has no tests");
  const used = new Set();
  body = { tests: t.map(({ project, file, title }) => { const k = `${project}|${file}|${title}`; const s = skips.includes(k); if (s) used.add(k); return { project, file, title, status: s ? "skipped" : "passed" }; }) };
  const unused = skips.filter((k) => !used.has(k));
  if (unused.length) die(`--skip names no listed test: ${unused.join("; ")}`);
} else if (kind === "chain") {
  const e = JSON.parse(text);
  if (e.exitCode !== 0 || e.counts?.FAIL || e.manifestCheck?.mode !== "FULL") die("the chain evidence is not a passing FULL run");
  body = { counts: e.counts, manifestSha256: e.manifestCheck.manifestSha256, records: e.records.map((r) => ({ stepId: r.stepId, outcome: r.outcome })), sourceRunId: e.runId };
} else die(`unknown kind ${kind}`);

writeFileSync(out, JSON.stringify({ ...meta, ...body }, null, 1) + "\n");
console.log(`wrote ${out}`);
