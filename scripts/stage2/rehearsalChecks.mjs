// ALV-N028 Stage 1 R02 (contract F-2, S2-G): the pure checks of the populated upgrade and rollback rehearsal, and a small CLI the harness calls.
// Every check returns { ok, summary, problems[] }. Unit-tested with negative controls in tests/stabilization/migration-rehearsal.test.mjs.
//   node scripts/stage2/rehearsalChecks.mjs history   <actual ids file> <expected ids file>
//   node scripts/stage2/rehearsalChecks.mjs snapshot  <before file> <after file> [--allow <table>]...
//   node scripts/stage2/rehearsalChecks.mjs schema    <upgraded dump> <fresh dump>
//   node scripts/stage2/rehearsalChecks.mjs invariants <INV lines file>
//   node scripts/stage2/rehearsalChecks.mjs refusal   <ef log> <exit code> <expected error number>
// Files are the plain text the harness writes (sqlcmd output, one record per line). Exit 0 = ok.
import { readFileSync } from "node:fs";
import path from "node:path";

const result = (problems, summary) => ({ ok: problems.length === 0, summary, problems });
// sqlcmd -y 0 (no truncation) cannot drop the column header: its empty name and dash underline are skipped here, as are "(n rows affected)" lines.
const lines = (text) => String(text ?? "").replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^-+$/.test(l) && !/^\(\d+ rows? affected\)$/.test(l));

/** __EFMigrationsHistory, in order, equals the expected migration ids exactly. */
export function checkHistory(actual, expected) {
  const problems = [];
  const a = lines(actual.join ? actual.join("\n") : actual), e = expected;
  if (a.length !== e.length) problems.push(`${a.length} migrations applied, expected ${e.length}`);
  for (let i = 0; i < Math.max(a.length, e.length); i++) {
    if (a[i] !== e[i]) { problems.push(`position ${i + 1}: ${a[i] ?? "(none)"} where ${e[i] ?? "(none)"} was expected`); if (problems.length > 5) break; }
  }
  return result(problems, `${a.length} applied, last ${a.at(-1) ?? "(none)"}`);
}

/** Snapshot lines "SNAP|<name>|<rows>|<sha256>": every name present in both with equal rows and hash, except the names a documented transformation allows. */
export function parseSnapshot(text) {
  const m = new Map();
  for (const l of lines(text)) {
    const p = l.split("|");
    if (p[0] !== "SNAP" || p.length !== 4) continue;
    if (m.has(p[1])) throw new Error(`snapshot ${p[1]} appears twice`);
    m.set(p[1], { rows: Number(p[2]), sha: p[3] });
  }
  return m;
}
export function compareSnapshots(beforeText, afterText, allowed = []) {
  const problems = [];
  const b = parseSnapshot(beforeText), a = parseSnapshot(afterText);
  if (b.size === 0) problems.push("the earlier snapshot is empty");
  for (const [name, v] of b) {
    const w = a.get(name);
    if (!w) { problems.push(`${name}: missing from the later snapshot`); continue; }
    if (allowed.includes(name)) continue;
    if (w.rows !== v.rows) problems.push(`${name}: ${v.rows} rows became ${w.rows}`);
    else if (w.sha !== v.sha) problems.push(`${name}: same ${v.rows} rows but the field values changed`);
  }
  for (const name of a.keys()) if (!b.has(name)) problems.push(`${name}: only in the later snapshot`);
  const rows = [...b.values()].reduce((s, v) => s + v.rows, 0);
  return result(problems, `${b.size} tables, ${rows} rows compared${allowed.length ? ` (${allowed.length} allowed to change)` : ""}`);
}

/** Schema dumps (one canonical object line each, compare-schema.sql): the upgraded schema equals the fresh head schema, line for line. */
export function compareSchema(upgradedText, freshText) {
  const u = lines(upgradedText), f = lines(freshText);
  const problems = [];
  if (f.length < 100) problems.push(`the fresh schema dump has only ${f.length} lines`);
  const count = (arr) => arr.reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map());
  const cu = count(u), cf = count(f);
  for (const [l, n] of cf) if ((cu.get(l) ?? 0) < n) problems.push(`missing after upgrade: ${l.slice(0, 220)}`);
  for (const [l, n] of cu) if ((cf.get(l) ?? 0) < n) problems.push(`only after upgrade: ${l.slice(0, 220)}`);
  return result(problems.slice(0, 40).concat(problems.length > 40 ? [`... and ${problems.length - 40} more`] : []), `${u.length} upgraded and ${f.length} fresh schema lines`);
}

/** Postcondition lines "INV|<name>|<expected>|<actual>": every one equal, none missing, at least the expected count. */
export function checkInvariants(text, minimum = 1) {
  const problems = [];
  const inv = lines(text).filter((l) => l.startsWith("INV|")).map((l) => l.split("|"));
  if (inv.length < minimum) problems.push(`${inv.length} postconditions reported, at least ${minimum} expected`);
  const names = new Set();
  for (const p of inv) {
    if (p.length !== 4) { problems.push(`malformed: ${p.join("|")}`); continue; }
    if (names.has(p[1])) problems.push(`postcondition ${p[1]} reported twice`);
    names.add(p[1]);
    if (p[2] !== p[3]) problems.push(`${p[1]}: expected ${p[2]}, found ${p[3]}`);
  }
  for (const l of lines(text)) if (/^(Msg \d+|Sqlcmd: Error)/.test(l)) problems.push(`SQL error: ${l.slice(0, 200)}`);
  return result(problems, `${inv.length} postconditions`);
}

/** A guarded rollback: the migrator must fail (non-zero exit) and the first SQL error number it reports must be the expected guard number, nothing else. */
export function errorNumbers(log) {
  return [...String(log ?? "").matchAll(/Error Number:\s*(\d+)/g)].map((m) => Number(m[1]));
}
export function checkRefusal(log, exitCode, expectedNumber) {
  const problems = [];
  const numbers = errorNumbers(log);
  if (exitCode === 0) problems.push("the rollback succeeded: the guarded Down did not refuse");
  if (numbers.length === 0) problems.push("no SQL error number in the migrator's output");
  else if (numbers[0] !== expectedNumber) problems.push(`refused with ${numbers[0]}, expected ${expectedNumber}`);
  if (new Set(numbers).size > 1) problems.push(`more than one error number: ${[...new Set(numbers)].join(", ")}`);
  return result(problems, `exit ${exitCode}, error numbers [${[...new Set(numbers)].join(", ")}]`);
}

if (process.argv[1] && path.basename(process.argv[1]) === "rehearsalChecks.mjs") {
  const [mode, ...rest] = process.argv.slice(2);
  const read = (f) => readFileSync(f, "utf8");
  const flags = (name) => rest.flatMap((v, i) => (rest[i - 1] === `--${name}` ? [v] : []));
  let r;
  if (mode === "history") r = checkHistory(read(rest[0]), lines(read(rest[1])));
  else if (mode === "snapshot") r = compareSnapshots(read(rest[0]), read(rest[1]), flags("allow"));
  else if (mode === "schema") r = compareSchema(read(rest[0]), read(rest[1]));
  else if (mode === "invariants") r = checkInvariants(read(rest[0]), Number(flags("min")[0] ?? 1));
  else if (mode === "refusal") r = checkRefusal(read(rest[0]), Number(rest[1]), Number(rest[2]));
  else { console.error("usage: rehearsalChecks.mjs history|snapshot|schema|invariants|refusal ..."); process.exit(2); }
  for (const p of r.problems) console.log(`  ${p}`);
  console.log(`${r.ok ? "PASS" : "FAIL"} ${mode}: ${r.summary}`);
  process.exit(r.ok ? 0 : 1);
}
