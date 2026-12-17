// ALV-N028 Stage 1 C3 (R02 review): the Stage 2 driver refuses to start a later window without a passed predecessor on the same candidate and plan.
// Every case is refused before the driver creates its window folder, so nothing runs; the fixtures live in a temporary folder that is removed afterwards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const driver = path.join(repo, "scripts", "stage2", "Invoke-Stage2Window.ps1");
const planPath = path.join(repo, "docs", "design", "evidence", "ALV-N028", "stage1", "stage2-plan.json");
const planSha = createHash("sha256").update(readFileSync(planPath)).digest("hex");
const cand = "b".repeat(40);

function runDriver(args, outRoot) {
  const esc = driver.replace(/[\[\]]/g, "`$&");
  const cmd = `& '${esc}' ${args} -Candidate ${cand} -OutRoot '${outRoot}' -DryRun`;
  return spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", cmd], { encoding: "utf8" });
}

test("C3: window chaining refusals", () => {
  const root = mkdtempSync(path.join(tmpdir(), "alv-c3-"));
  try {
    const out = path.join(root, "out");
    const win = (name, n, { verdict = "PASS", dryRun = false, candidate = cand, sha = planSha } = {}) => {
      const f = path.join(root, name); mkdirSync(f);
      writeFileSync(path.join(f, "window.json"), JSON.stringify({ window: n, candidate, planSha256: sha }));
      writeFileSync(path.join(f, "window-verdict.json"), JSON.stringify({ window: n, verdict, dryRun }));
      return f;
    };
    const w1 = win("w1", 1), w2 = win("w2", 2);
    const cases = [
      [`-Window 2`, /needs -FirstWindowFolder/],
      [`-Window 2 -FirstWindowFolder '${win("w1dry", 1, { dryRun: true })}'`, /did not pass/],
      [`-Window 2 -FirstWindowFolder '${win("w1plan", 1, { sha: "f".repeat(64) })}'`, /not this plan/],
      [`-Window 2 -FirstWindowFolder '${win("w1cand", 1, { candidate: "c".repeat(40) })}'`, /not on b+/],
      [`-Window 2 -FirstWindowFolder '${w2}'`, /not window 1/],
      [`-Window 2 -FirstWindowFolder '${w1}' -PreviousWindowFolder '${w1}'`, /give only -FirstWindowFolder/],
      // ALV-N028 two-window plan (owner, 2026-12-16): there is no window 3 to chain to
      [`-Window 3 -FirstWindowFolder '${w1}' -PreviousWindowFolder '${w2}'`, /no steps for window 3/],
      [`-Window 1 -PreviousWindowFolder '${w1}'`, /only for windows after/],
    ];
    for (const [args, pattern] of cases) {
      const r = runDriver(args, out);
      assert.notEqual(r.status, 0, `${args} was accepted`);
      assert.match(r.stdout + r.stderr, pattern, `${args}: ${r.stdout}${r.stderr}`);
    }
    assert.throws(() => readdirSync(out), "a refused window created its folder");
    // The accepted chain: window 2 after a passed window 1, as a dry run (the plan has two windows).
    const ok = runDriver(`-Window 2 -FirstWindowFolder '${w1}'`, out);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
