// ALV-N028 Stage 1 R02 (contract F-2, S2-G): the rehearsal checks with negative controls. Each control changes one thing a real failure would change and
// proves the check reports it; the happy cases use the same line shapes the harness writes (sqlcmd -y 0 output with its header and dash lines).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkHistory, compareSnapshots, compareSchema, checkInvariants, checkRefusal } from "../../scripts/stage2/rehearsalChecks.mjs";

const sql = (name) => readFileSync(new URL(`../../scripts/stage2/rehearsal/${name}`, import.meta.url), "utf8");
const exp = JSON.parse(readFileSync(new URL("../../docs/design/evidence/ALV-N028/stage1/expectations/G-rehearsal.json", import.meta.url), "utf8"));
const sqlcmd = (rows) => ["", "-".repeat(40), ...rows, "(3 rows affected)"].join("\r\n");

test("history: exact order passes; a missing, an extra and a swapped migration each fail", () => {
  const ids = ["m1", "m2", "m3"];
  assert.equal(checkHistory(sqlcmd(ids), ids).ok, true);
  assert.match(checkHistory(sqlcmd(["m1", "m2"]), ids).problems.join(), /2 migrations applied, expected 3/);
  assert.equal(checkHistory(sqlcmd([...ids, "m4"]), ids).ok, false);
  assert.match(checkHistory(sqlcmd(["m1", "m3", "m2"]), ids).problems.join(), /position 2: m3 where m2/);
});

test("snapshot: unchanged passes; a changed field, a lost row, a missing or new group fail; only a named group may change", () => {
  const before = sqlcmd(["SNAP|Patients.a|3|aa", "SNAP|UserAccounts.b|1|bb"]);
  assert.equal(compareSnapshots(before, before).ok, true);
  assert.match(compareSnapshots(before, sqlcmd(["SNAP|Patients.a|3|zz", "SNAP|UserAccounts.b|1|bb"])).problems.join(), /field values changed/);
  assert.match(compareSnapshots(before, sqlcmd(["SNAP|Patients.a|2|aa", "SNAP|UserAccounts.b|1|bb"])).problems.join(), /3 rows became 2/);
  assert.match(compareSnapshots(before, sqlcmd(["SNAP|Patients.a|3|aa"])).problems.join(), /missing from the later/);
  assert.match(compareSnapshots(before, sqlcmd(["SNAP|Patients.a|3|aa", "SNAP|UserAccounts.b|1|bb", "SNAP|X.a|1|cc"])).problems.join(), /only in the later/);
  const changed = sqlcmd(["SNAP|Patients.a|3|aa", "SNAP|UserAccounts.b|2|cc"]);
  assert.equal(compareSnapshots(before, changed, ["UserAccounts.b"]).ok, true);
  assert.equal(compareSnapshots(before, changed, ["Patients.a"]).ok, false);
  assert.match(compareSnapshots(sqlcmd([]), sqlcmd([])).problems.join(), /earlier snapshot is empty/);
});

test("schema: equal dumps pass; a missing column, a changed definition and a too-small fresh dump fail", () => {
  const fresh = Array.from({ length: 120 }, (_, i) => `C|T${i}|Id|uniqueidentifier|16|0|0|null=0`);
  assert.equal(compareSchema(sqlcmd(fresh), sqlcmd(fresh)).ok, true);
  assert.match(compareSchema(sqlcmd(fresh.slice(1)), sqlcmd(fresh)).problems.join(), /missing after upgrade: C\|T0\|Id/);
  const changed = [...fresh]; changed[5] = changed[5].replace("null=0", "null=1");
  const r = compareSchema(sqlcmd(changed), sqlcmd(fresh));
  assert.match(r.problems.join(), /missing after upgrade: C\|T5/); assert.match(r.problems.join(), /only after upgrade: C\|T5/);
  assert.match(compareSchema(sqlcmd(fresh.slice(0, 10)), sqlcmd(fresh.slice(0, 10))).problems.join(), /fresh schema dump has only 10 lines/);
});

test("invariants: all equal passes; a wrong value, a missing row, too few, a duplicate, a malformed line and a SQL error each fail", () => {
  const good = ["INV|a|1|1", "INV|b|X/Y|X/Y"];
  assert.equal(checkInvariants(sqlcmd(good), 2).ok, true);
  assert.match(checkInvariants(sqlcmd(["INV|a|1|2", "INV|b|X/Y|X/Y"]), 2).problems.join(), /a: expected 1, found 2/);
  assert.match(checkInvariants(sqlcmd(["INV|a|1|(no row)", "INV|b|X/Y|X/Y"]), 2).problems.join(), /found \(no row\)/);
  assert.match(checkInvariants(sqlcmd(good), 3).problems.join(), /2 postconditions reported, at least 3/);
  assert.match(checkInvariants(sqlcmd([...good, "INV|a|1|1"]), 2).problems.join(), /reported twice/);
  assert.match(checkInvariants(sqlcmd(["INV|a|1|1", "INV|b|X|Y|X|Y"]), 2).problems.join(), /malformed/);
  assert.match(checkInvariants(sqlcmd([...good, "Msg 207, Level 16, State 1, Line 4", "Invalid column name 'Mrn'."]), 2).problems.join(), /SQL error: Msg 207/);
});

test("refusal: the named guard number passes; a successful rollback, another number, no number and two numbers fail", () => {
  const log = (n) => `Applying ...\nMicrosoft.Data.SqlClient.SqlException (0x80131904): refused\nError Number:${n},State:1,Class:16\n`;
  assert.equal(checkRefusal(log(51276), 1, 51276).ok, true);
  assert.match(checkRefusal("Done.", 0, 51276).problems.join(), /the rollback succeeded/);
  assert.match(checkRefusal(log(51275), 1, 51276).problems.join(), /refused with 51275, expected 51276/);
  assert.match(checkRefusal("Build failed.", 1, 51276).problems.join(), /no SQL error number/);
  assert.match(checkRefusal(log(51276) + log(547), 1, 51276).problems.join(), /more than one error number/);
});

test("the SQL files and the expectations agree: enough postconditions, unique names, no '|' inside a value, run-owned ids only", () => {
  const names = (text) => [...text.matchAll(/SELECT N'([^']+)', N'/g)].map((m) => m[1]);
  const post = names(sql("postconditions.sql"));
  assert.ok(post.length >= exp.minimumPostconditions, `${post.length} postconditions, minimum ${exp.minimumPostconditions}`);
  assert.equal(new Set(post).size, post.length);
  assert.ok(names(sql("postconditions-preflight-down.sql")).length >= 3);
  assert.ok(names(sql("postconditions-reapplied.sql")).length >= 1);
  for (const f of ["postconditions.sql", "postconditions-preflight-down.sql", "postconditions-reapplied.sql"]) {
    const body = sql(f).split(/\r?\n/).filter((l) => !l.startsWith("--") && !l.includes("CONCAT(N'INV|'"));
    assert.equal(body.some((l) => l.includes("N'|'") || /N'[^']*\|[^']*', (CONCAT|STRING_AGG|CONVERT)/.test(l)), false, `${f}: '|' inside a value`);
  }
  // Every row the phase and use scripts write carries a run-owned id prefix (A0000000- phase A, B0000000- phase B, C0000000- later use).
  for (const [f, prefix] of [["phase-a-baseline.sql", "A0000000-"], ["phase-b-before-u108.sql", "B0000000-"], ["head-use.sql", "C0000000-"]]) {
    const ids = [...sql(f).matchAll(/VALUES\s*\(\s*'([0-9A-F-]{36})'/gi)].map((m) => m[1]);
    assert.ok(ids.length > 0, `${f} inserts rows`);
    for (const id of ids) assert.ok(id.toUpperCase().startsWith(prefix), `${f}: ${id} is not run-owned (${prefix})`);
  }
  assert.equal(exp.guardedRollback.useScript, "head-use.sql");
  assert.match(sql("head-use.sql"), /AccountPermissionGrants/);
});
