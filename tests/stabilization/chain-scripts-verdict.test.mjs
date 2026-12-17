// ALV-N028 G9 readiness R02 item 1: the SCRIPTS runner step (S00.0080) passes only when the expected self-tests really ran and passed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scriptsVerdict, summaryCounts } from "../../scripts/chain/ScriptsVerdict.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = (t, p, f, extra = "") => `ℹ tests ${t}\nℹ suites 0\nℹ pass ${p}\nℹ fail ${f}\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n${extra}`;

test("nine tests that all pass is the only PASS", () => {
  const v = scriptsVerdict({ output: out(9, 9, 0), exitCode: 0, expectedTests: 9 });
  assert.equal(v.passed, true);
  assert.deepEqual([v.counts.tests, v.counts.pass, v.counts.fail], [9, 9, 0]);
});

test("negative controls: run 72's zero-test success, a wrong count, a failure, a missing summary, a missing file and a non-zero exit are each refused", () => {
  const refused = (args, why) => { const v = scriptsVerdict({ expectedTests: 9, exitCode: 0, ...args }); assert.equal(v.passed, false, why); return v.reason; };
  assert.match(refused({ output: out(0, 0, 0) }, "run 72: tests 0, exit 0"), /zero tests/);
  assert.match(refused({ output: out(7, 7, 0) }, "two tests went missing"), /7 tests ran, 9 expected/);
  assert.match(refused({ output: out(9, 8, 1) }, "a failing test"), /not every test passed/);
  assert.match(refused({ output: out(9, 8, 0).replace("ℹ skipped 0", "ℹ skipped 1") }, "a skipped test"), /not every test passed/);
  assert.match(refused({ output: "Could not find 'C:\\x\\[y]\\tests\\a.test.mjs'" }, "no summary"), /no test summary/);
  assert.match(refused({ output: out(9, 9, 0), missingFiles: ["tests/stabilization/gone.test.mjs"] }, "missing file"), /missing test file/);
  assert.match(refused({ output: out(9, 9, 0), exitCode: 1 }, "exit 1"), /exit code 1/);
  assert.equal(summaryCounts(""), null);
});

test("the CLI the runner calls reports the verdict as one JSON line, and refuses a zero-test output file", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "alv-scripts-verdict-"));
  try {
    const file = path.join(dir, "out.txt");
    writeFileSync(file, out(0, 0, 0));
    const zero = JSON.parse(execFileSync(process.execPath, ["scripts/chain/ScriptsVerdict.mjs", file, "0", "9", "tests/stabilization/dev-script-refusals.test.mjs"], { cwd: repo, encoding: "utf8" }));
    assert.equal(zero.passed, false);
    writeFileSync(file, out(9, 9, 0));
    const ok = JSON.parse(execFileSync(process.execPath, ["scripts/chain/ScriptsVerdict.mjs", file, "0", "9", "tests/stabilization/dev-script-refusals.test.mjs", "tests/stabilization/production-composition.test.mjs"], { cwd: repo, encoding: "utf8" }));
    assert.equal(ok.passed, true);
    const missing = JSON.parse(execFileSync(process.execPath, ["scripts/chain/ScriptsVerdict.mjs", file, "0", "9", "tests/stabilization/not-there.test.mjs"], { cwd: repo, encoding: "utf8" }));
    assert.match(missing.reason, /missing test file/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the runner's own SCRIPTS invocation (relative paths from the repository root) runs the nine tests", () => {
  const files = ["tests/stabilization/dev-script-refusals.test.mjs", "tests/stabilization/production-composition.test.mjs"];
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  let output;
  try { output = execFileSync(process.execPath, ["--test", ...files], { cwd: repo, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { output = `${e.stdout}`; }
  const v = scriptsVerdict({ output, exitCode: 0, expectedTests: 9 });
  assert.equal(v.passed, true, v.reason);
});
