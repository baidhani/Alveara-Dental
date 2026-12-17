// ALV-N028 G9 readiness R02 item 1: the chain runner's SCRIPTS step (S00.0080) passes only when the expected self-tests really ran and passed. An exit code of 0 is
// not enough: run 72 recorded "tests 0; pass 0; fail 0" as PASS, because absolute paths under the bracketed repository folder were read by node --test as glob
// patterns that matched nothing. The runner now runs from the repository root with literal relative paths, and this verdict refuses zero tests, a count other
// than expected, any failure, cancellation or skip, a missing file and a missing summary.
import { existsSync, readFileSync } from "node:fs";

/** The node --test summary counts ("ℹ tests 9" ...) from its output, or null when a count is missing. */
export function summaryCounts(output) {
  const count = (name) => { const m = String(output ?? "").match(new RegExp(`^\\S*\\s*${name} (\\d+)\\s*$`, "m")); return m ? Number(m[1]) : null; };
  const c = { tests: count("tests"), pass: count("pass"), fail: count("fail"), cancelled: count("cancelled"), skipped: count("skipped"), todo: count("todo") };
  return c.tests === null || c.pass === null || c.fail === null ? null : c;
}

/** { passed, reason, counts } for the SCRIPTS step. */
export function scriptsVerdict({ output, exitCode, expectedTests, missingFiles = [] }) {
  if (missingFiles.length) return { passed: false, reason: `missing test file(s): ${missingFiles.join(", ")}`, counts: null };
  const counts = summaryCounts(output);
  if (!counts) return { passed: false, reason: "no test summary in the output", counts: null };
  if (counts.tests === 0) return { passed: false, reason: "zero tests ran", counts };
  if (counts.tests !== expectedTests) return { passed: false, reason: `${counts.tests} tests ran, ${expectedTests} expected`, counts };
  if (counts.fail || counts.cancelled || counts.skipped || counts.todo || counts.pass !== expectedTests) return { passed: false, reason: `not every test passed (pass ${counts.pass}, fail ${counts.fail})`, counts };
  if (exitCode !== 0) return { passed: false, reason: `node --test exit code ${exitCode}`, counts };
  return { passed: true, reason: `${counts.pass} of ${expectedTests} tests passed`, counts };
}

// CLI for the runner: node ScriptsVerdict.mjs <output file> <exit code> <expected tests> [test file ...]  -> one JSON line; exit 0 always (the JSON carries the verdict)
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const [file, exit, expected, ...tests] = process.argv.slice(2);
  const verdict = scriptsVerdict({ output: readFileSync(file, "utf8"), exitCode: Number(exit), expectedTests: Number(expected), missingFiles: tests.filter((t) => !existsSync(t)) });
  process.stdout.write(JSON.stringify(verdict) + "\n");
}
