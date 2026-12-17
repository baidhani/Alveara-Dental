// ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): the decisions behind the chain runner's harness checkpoint and its one explicitly requested restore.
//
// This is a HARNESS operation on the run's own throw-away database, not the product's restore. The product has no in-place restore; its restore drill
// (/api/backup/backups/{id}/restore-drill) restores into a separate, isolated target and never touches the live data. Production restore stays in ALV-N013's scope.
//
// The runner (scripts/chain/ChainCheckpoint.ps1) gathers facts from SQL Server and the file system into JSON; this module decides, so the rules can be tested without SQL Server:
//   - checkIdentity: the backup file about to be restored is the checkpoint this run took of this run's database (name, backup-set id, COPY_ONLY, file hash, run-owned paths);
//   - compareContent: two content snapshots are equal (every table, its row count and its two content checksums);
//   - checkOptions: the snapshot isolation options are on.
// Content snapshot shape: { tables: { <name>: { rows: number, checksum: number, checksumSum: string } }, options?: { readCommittedSnapshot: boolean, snapshotIsolation: boolean } }.
// Exit (CLI): 0 = holds, 1 = violated (one line per problem), 2 = an input could not be read.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CHAIN_DB = /^AlveraChain_[0-9a-f]{32}$/;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA256 = /^[0-9a-f]{64}$/i;

/** Lower-case, backslash-separated, no trailing separator: Windows paths compared as Windows compares them. */
const norm = (p) => String(p ?? "").replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
const inside = (child, parent) => { const c = norm(child), p = norm(parent); return p.length > 0 && c.startsWith(p + "\\"); };

/**
 * Every reason the observed backup is not the recorded checkpoint of this run's database. Empty = it is, and may be restored.
 * expected: { database, runRoot, backupPath, backupSetGuid, sha256 } (recorded when the checkpoint was taken).
 * observed: { database, backupPath, sha256, header: { databaseName, backupSetGuid, isCopyOnly }, fileList: [physicalName], liveFiles: [physicalName] } (read just before the restore).
 */
export function checkIdentity(expected, observed) {
  const p = [];
  if (!expected || !observed) return ["the recorded checkpoint or the observed backup facts are missing"];
  if (!CHAIN_DB.test(String(expected.database))) p.push(`'${expected.database}' is not a chain database name`);
  if (observed.database !== expected.database) p.push(`the restore targets '${observed.database}', the checkpoint is of '${expected.database}'`);
  if (!expected.runRoot || !inside(expected.backupPath, expected.runRoot)) p.push(`the checkpoint file '${expected.backupPath}' is not inside this run's folder`);
  if (norm(observed.backupPath) !== norm(expected.backupPath)) p.push(`the file to restore '${observed.backupPath}' is not the recorded checkpoint '${expected.backupPath}'`);
  if (!SHA256.test(String(expected.sha256)) || String(observed.sha256).toLowerCase() !== String(expected.sha256).toLowerCase()) p.push("the checkpoint file's SHA-256 differs from the one recorded when it was taken");
  const h = observed.header ?? {};
  if (h.databaseName !== expected.database) p.push(`the backup header names database '${h.databaseName}', not '${expected.database}'`);
  if (!GUID.test(String(expected.backupSetGuid)) || String(h.backupSetGuid).toLowerCase() !== String(expected.backupSetGuid).toLowerCase()) p.push("the backup set id in the file differs from the recorded checkpoint");
  if (h.isCopyOnly !== true) p.push("the backup in the file is not COPY_ONLY");
  const files = observed.fileList ?? [], live = observed.liveFiles ?? [];
  if (files.length === 0) p.push("the backup lists no database files");
  for (const f of files) {
    if (!inside(f, expected.runRoot)) p.push(`the backup would write '${f}', outside this run's folder`);
    if (!live.some((l) => norm(l) === norm(f))) p.push(`the backup would write '${f}', which is not a file of the live chain database`);
  }
  return p;
}

/** Every difference between two content snapshots, one line each. Empty = the content is the same. */
export function compareContent(want, got, { wantName = "checkpoint", gotName = "restored" } = {}) {
  const p = [];
  if (!want?.tables || !got?.tables) return [`the ${!want?.tables ? wantName : gotName} snapshot has no tables`];
  const names = [...new Set([...Object.keys(want.tables), ...Object.keys(got.tables)])].sort();
  for (const n of names) {
    const a = want.tables[n], b = got.tables[n];
    if (!a) { p.push(`table ${n} is in the ${gotName} database but not the ${wantName}`); continue; }
    if (!b) { p.push(`table ${n} is in the ${wantName} but not the ${gotName} database`); continue; }
    if (a.rows !== b.rows) p.push(`table ${n}: ${a.rows} rows at the ${wantName}, ${b.rows} ${gotName}`);
    else if (a.checksum !== b.checksum || String(a.checksumSum) !== String(b.checksumSum)) p.push(`table ${n}: same ${a.rows} rows but different contents`);
  }
  if (names.length === 0) p.push("the snapshots hold no tables");
  return p;
}

/** The snapshot isolation options the chain database is created with (both must stay on). */
export function checkOptions(snapshot) {
  const o = snapshot?.options;
  const p = [];
  if (!o) return ["the snapshot has no database options"];
  if (o.readCommittedSnapshot !== true) p.push("READ_COMMITTED_SNAPSHOT is off");
  if (o.snapshotIsolation !== true) p.push("ALLOW_SNAPSHOT_ISOLATION is off");
  return p;
}

const readJson = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));   // Windows PowerShell 5.1 writes a byte-order mark

/** Command line: --identity <expected.json> <observed.json> | --compare <want.json> <got.json> [--options]. */
export function run(argv, write = (line) => console.log(line)) {
  const mode = argv[0];
  if (!["--identity", "--compare"].includes(mode) || argv.length < 3) { write("ERROR pass --identity <expected> <observed> or --compare <want> <got> [--options]"); return 2; }
  let a, b;
  try { a = readJson(argv[1]); b = readJson(argv[2]); } catch (e) { write(`ERROR cannot read an input: ${e.message}`); return 2; }
  const problems = mode === "--identity" ? checkIdentity(a, b) : [...compareContent(a, b), ...(argv.includes("--options") ? checkOptions(b) : [])];
  if (problems.length > 0) { for (const x of problems) write(`VIOLATION ${x}`); write(`FAIL ${problems.length} problem(s)`); return 1; }
  write(mode === "--identity"
    ? `OK the file is this run's COPY_ONLY checkpoint of ${a.database} (backup set ${a.backupSetGuid}, SHA-256 unchanged, files inside the run folder)`
    : `OK ${Object.keys(b.tables).length} tables equal in rows and contents${argv.includes("--options") ? "; snapshot options on" : ""}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = run(process.argv.slice(2));
