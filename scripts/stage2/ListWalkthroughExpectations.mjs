// ALV-N028 Stage 1 R02 (contract F-3): freeze the expected test identities of every real-backend walkthrough run in the Stage 2 plan (W01-W63, the
// F-<browser>-Wnn runs and V-2) from `npx playwright test --config <config> --list --reporter=json` on the final pre-freeze tree, with the browser set as the run sets it.
//   node scripts/stage2/ListWalkthroughExpectations.mjs [--only <stepId>] [--plan <plan.json>] [--expectations <dir>]
// --plan and --expectations (RC-PRE-N013, owner decision FR-2): a later candidate's plan and expectations folder; defaults the ALV-N028 ones, unchanged.
// Relative paths resolve against the repository. The folder must already hold walkthrough-skips.json.
// Every listed test is expected to PASS, except the database-state skips named in expectations/walkthrough-skips.json (W02/W03/W55/W56): each named title
// must exist in the listing (a stale name is refused), and in the run it must be skipped, no more and no fewer.
// Writes expectations/<stepId>.json (refuses to overwrite) via the same rules as BuildStage2Expectations.mjs. Read-only for the product; each listing takes a few seconds.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { playwrightTests } from "./stage2Checks.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const EXP = path.resolve(repo, arg("--expectations") ?? "docs/design/evidence/ALV-N028/stage1/expectations");
const plan = JSON.parse(readFileSync(path.resolve(repo, arg("--plan") ?? "docs/design/evidence/ALV-N028/stage1/stage2-plan.json"), "utf8"));
const skips = JSON.parse(readFileSync(path.join(EXP, "walkthrough-skips.json"), "utf8")).skips;
const only = arg("--only") ?? null;
const runs = plan.steps.filter((s) => s.script?.endsWith("Invoke-RealBackendWalkthrough.ps1") && (!only || s.id === only));
let failures = 0;
for (const s of runs) {
  const out = path.join(EXP, `${s.id}.json`);
  if (existsSync(out)) { console.log(`skip ${s.id}: ${path.basename(out)} exists`); continue; }
  const config = s.args[s.args.indexOf("-Config") + 1];
  const env = { ...process.env };
  delete env.ALV_E2E_BROWSER; delete env.PLAYWRIGHT_JSON_OUTPUT_NAME;
  Object.assign(env, s.env ?? {});
  const r = spawnSync(`npx playwright test --config=${config} --list --reporter=json`, { cwd: path.join(repo, "src/alveara-client"), env, shell: true, encoding: "utf8", timeout: 120000, maxBuffer: 32 << 20 });
  if (r.status !== 0) { console.log(`FAIL ${s.id}: listing exit ${r.status} ${(r.stderr ?? "").slice(0, 300)}`); failures++; continue; }
  const tests = playwrightTests(JSON.parse(r.stdout));
  const named = skips[s.id] ?? [];
  const unknown = named.filter((t) => !tests.some((x) => x.title === t));
  if (unknown.length) { console.log(`FAIL ${s.id}: skip names not in the listing: ${unknown.join(" | ")}`); failures++; continue; }
  const body = {
    generator: "scripts/stage2/ListWalkthroughExpectations.mjs", kind: "playwright-list", step: s.id, config, browser: s.env?.ALV_E2E_BROWSER ?? "chromium",
    tests: tests.map(({ project, file, title }) => ({ project, file, title, status: named.includes(title) ? "skipped" : "passed" })),
  };
  writeFileSync(out, JSON.stringify(body, null, 1) + "\n");
  const p = body.tests.filter((t) => t.status === "passed").length;
  console.log(`wrote ${s.id}: ${body.tests.length} tests, ${p} pass, ${body.tests.length - p} skipped (${body.browser})`);
}
console.log(`${failures ? "FAIL" : "PASS"} ${runs.length} walkthrough runs listed`);
process.exit(failures ? 1 : 0);
