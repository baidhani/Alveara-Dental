// ALV-N028 Stage 2, owner Option (c2), 2026-12-14. C-4 runs `npx oxlint --format default`, which prints source snippets
// that contain `controller.signal.aborted`. For C-4 only, the abort check is narrowed. These controls run the real evaluator
// against the committed plan:
//   - C-4 passes when the log has the source expression and a zero-error summary;
//   - C-4 fails on a real abort, a nonzero exit, a nonzero lint error count, or a missing summary;
//   - every other log step keeps the original check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const plan = path.join(repo, "docs/design/evidence/ALV-N028/stage1/stage2-plan.json");
const CAND = "a".repeat(40);
const OK = "Found 115 warnings and 0 errors.";
const EXPR = " 30 |     refresh(controller.signal).catch(() => { if (!controller.signal.aborted) setFailed(true); });";

function evaluate(step, logText, exit) {
  const S = mkdtempSync(path.join(tmpdir(), "c4scope-"));
  try {
    mkdirSync(path.join(S, "logs"));
    writeFileSync(path.join(S, "logs", `${step}.log`), logText);
    const r = spawnSync(process.execPath, [path.join(repo, "scripts/stage2/Evaluate-Stage2.mjs"), "step", "--plan", plan, "--step", step, "--out", S, "--exit", String(exit), "--candidate", CAND], { encoding: "utf8", timeout: 60000 });
    return r.status;
  } finally { rmSync(S, { recursive: true, force: true }); }
}

test("C-4 plan entry: default format, narrowed abort check, zero-error summary required", () => {
  const steps = JSON.parse(readFileSync(plan, "utf8")).steps;
  const c4 = steps.find((s) => s.id === "C-4");
  assert.equal(c4.command, "npx oxlint --format default");
  assert.deepEqual(c4.check.logForbid, ["Test Run Aborted", "^\\s*Aborted\\b"]);
  assert.deepEqual(c4.check.logRequire, [{ pattern: "Found \\d+ warnings? and 0 errors" }]);
  // Every other step that carries the abort check carries it whole (G's rehearsal check never had it).
  for (const s of steps) if (s.id !== "C-4" && s.check?.logForbid?.includes("Test Run Aborted")) assert.ok(s.check.logForbid.includes("\\bAborted\\b"), `${s.id} keeps the original abort check`);
  assert.equal(steps.filter((s) => s.check?.logForbid?.includes("^\\s*Aborted\\b")).length, 1, "the narrowed check is on C-4 only");
});

test("C-4 passes the source expression controller.signal.aborted with a zero-error summary", () => {
  assert.equal(evaluate("C-4", `${EXPR}\n${OK}\n`, 0), 0);
});

test("C-4 fails a real abort, a nonzero exit, lint errors and a missing summary", () => {
  assert.equal(evaluate("C-4", `${EXPR}\nTest Run Aborted.\n${OK}\n`, 0), 1, "Test Run Aborted");
  assert.equal(evaluate("C-4", `${EXPR}\nAborted\n${OK}\n`, 0), 1, "a line starting with Aborted");
  assert.equal(evaluate("C-4", `${EXPR}\n${OK}\n`, 1), 1, "nonzero exit");
  assert.equal(evaluate("C-4", `${EXPR}\nFound 115 warnings and 2 errors.\n`, 1), 1, "lint errors, exit 1");
  assert.equal(evaluate("C-4", `${EXPR}\nFound 115 warnings and 2 errors.\n`, 0), 1, "lint errors, exit 0");
  assert.equal(evaluate("C-4", `${EXPR}\n`, 0), 1, "summary missing (truncated or killed)");
});

test("other steps still refuse the word aborted anywhere (C-3 control)", () => {
  assert.equal(evaluate("C-3", `${EXPR}\n`, 0), 1);
});
