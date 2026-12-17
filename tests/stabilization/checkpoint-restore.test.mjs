// ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): the checks the chain runner makes before and after its one requested harness restore. No SQL Server.
//
// Run with: node --test tests/stabilization/checkpoint-restore.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkIdentity, checkOptions, compareContent, run } from "../../scripts/chain/CheckpointRestore.mjs";

const RUN = "0123456789abcdef0123456789abcdef";
const DB = `AlveraChain_${RUN}`;
const ROOT = `C:\\.alvera-data\\Test-Data\\Chain\\${RUN}`;
const GUID = "6f1c2a9e-1b2c-4d5e-8f90-123456789abc";
const SHA = "a".repeat(64);
const MDF = `${ROOT}\\Db\\${DB}.mdf`, LDF = `${ROOT}\\Db\\${DB}_log.ldf`;

const expected = (over = {}) => ({ database: DB, runRoot: ROOT, backupPath: `${ROOT}\\Backup\\checkpoint-stage9.bak`, backupSetGuid: GUID, sha256: SHA, ...over });
const observed = (over = {}) => ({ database: DB, backupPath: `${ROOT}\\Backup\\checkpoint-stage9.bak`, sha256: SHA,
  header: { databaseName: DB, backupSetGuid: GUID.toUpperCase(), isCopyOnly: true }, fileList: [MDF, LDF], liveFiles: [MDF.toLowerCase(), LDF], ...over });

test("identity holds: this run's COPY_ONLY checkpoint of this run's database, unchanged, writing only the live chain files", () => {
  assert.deepEqual(checkIdentity(expected(), observed()), []);
});

test("identity refused: another database, a non-chain name, or a header naming another database", () => {
  assert.match(checkIdentity(expected(), observed({ database: "AlveraDev" })).join("\n"), /targets 'AlveraDev'/);
  assert.match(checkIdentity(expected({ database: "AlveraDev" }), observed({ database: "AlveraDev" })).join("\n"), /not a chain database name/);
  assert.match(checkIdentity(expected(), observed({ header: { databaseName: "AlveraDev", backupSetGuid: GUID, isCopyOnly: true } })).join("\n"), /header names database 'AlveraDev'/);
});

test("identity refused: a different file, a changed file, a different backup set, or not COPY_ONLY", () => {
  assert.match(checkIdentity(expected(), observed({ backupPath: `${ROOT}\\Backup\\other.bak` })).join("\n"), /not the recorded checkpoint/);
  assert.match(checkIdentity(expected(), observed({ sha256: "b".repeat(64) })).join("\n"), /SHA-256 differs/);
  assert.match(checkIdentity(expected(), observed({ header: { databaseName: DB, backupSetGuid: "6f1c2a9e-1b2c-4d5e-8f90-000000000000", isCopyOnly: true } })).join("\n"), /backup set id/);
  assert.match(checkIdentity(expected(), observed({ header: { databaseName: DB, backupSetGuid: GUID, isCopyOnly: false } })).join("\n"), /not COPY_ONLY/);
});

test("identity refused: a checkpoint outside the run folder, or database files that are outside it or not the live chain files", () => {
  assert.match(checkIdentity(expected({ backupPath: "C:\\.alvera-data\\Dev-Data\\Backup\\x.bak" }), observed({ backupPath: "C:\\.alvera-data\\Dev-Data\\Backup\\x.bak" })).join("\n"), /not inside this run's folder/);
  assert.match(checkIdentity(expected(), observed({ fileList: ["C:\\.alvera-data\\Dev-Data\\Db\\AlveraDev.mdf"] })).join("\n"), /outside this run's folder/);
  assert.match(checkIdentity(expected(), observed({ fileList: [`${ROOT}\\Db\\other.mdf`] })).join("\n"), /not a file of the live chain database/);
  assert.match(checkIdentity(expected(), observed({ fileList: [] })).join("\n"), /lists no database files/);
  assert.deepEqual(checkIdentity(null, observed()), ["the recorded checkpoint or the observed backup facts are missing"]);
});

const snap = (over = {}) => ({ tables: { Patients: { rows: 5, checksum: 123, checksumSum: "999" }, Documents: { rows: 0, checksum: 0, checksumSum: "0" } }, options: { readCommittedSnapshot: true, snapshotIsolation: true }, ...over });

test("content equal: same tables, rows and checksums", () => {
  assert.deepEqual(compareContent(snap(), snap()), []);
});

test("content differs: rows, contents (either checksum), or a table only on one side", () => {
  const rows = snap(); rows.tables.Documents = { rows: 3, checksum: 7, checksumSum: "7" };
  assert.deepEqual(compareContent(snap(), rows), ["table Documents: 0 rows at the checkpoint, 3 restored"]);
  const xor = snap(); xor.tables.Patients = { rows: 5, checksum: 124, checksumSum: "999" };
  assert.deepEqual(compareContent(snap(), xor), ["table Patients: same 5 rows but different contents"]);
  const sum = snap(); sum.tables.Patients = { rows: 5, checksum: 123, checksumSum: "1000" };
  assert.deepEqual(compareContent(snap(), sum), ["table Patients: same 5 rows but different contents"]);
  const extra = snap(); extra.tables.Extra = { rows: 0, checksum: 0, checksumSum: "0" };
  assert.deepEqual(compareContent(snap(), extra), ["table Extra is in the restored database but not the checkpoint"]);
  assert.deepEqual(compareContent(snap(), { tables: {} }).length, 2);
  assert.deepEqual(compareContent({}, snap()), ["the checkpoint snapshot has no tables"]);
});

test("options: both snapshot options must stay on", () => {
  assert.deepEqual(checkOptions(snap()), []);
  assert.deepEqual(checkOptions(snap({ options: { readCommittedSnapshot: false, snapshotIsolation: false } })), ["READ_COMMITTED_SNAPSHOT is off", "ALLOW_SNAPSHOT_ISOLATION is off"]);
  assert.deepEqual(checkOptions({ tables: {} }), ["the snapshot has no database options"]);
});

test("command line: exit 0 when it holds, 1 with one line per problem, 2 for unreadable input", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cp-restore-"));
  try {
    const f = (name, value) => { const p = path.join(dir, name); writeFileSync(p, "\uFEFF" + JSON.stringify(value)); return p; };
    const lines = [];
    assert.equal(run(["--identity", f("e.json", expected()), f("o.json", observed())], (l) => lines.push(l)), 0);
    assert.equal(run(["--compare", f("a.json", snap()), f("b.json", snap()), "--options"], (l) => lines.push(l)), 0);
    const off = snap({ options: { readCommittedSnapshot: true, snapshotIsolation: false } });
    assert.equal(run(["--compare", f("a2.json", snap()), f("b2.json", off), "--options"], (l) => lines.push(l)), 1);
    assert.ok(lines.includes("VIOLATION ALLOW_SNAPSHOT_ISOLATION is off"));
    assert.equal(run(["--compare", path.join(dir, "missing.json"), f("b3.json", snap())], () => {}), 2);
    assert.equal(run(["--bogus"], () => {}), 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
