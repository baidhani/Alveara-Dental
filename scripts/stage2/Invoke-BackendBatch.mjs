// ALV-N028 (owner order 2026-12-16): run ONE backend batch of the frozen partition on the frozen candidate and build.
//   node scripts/stage2/Invoke-BackendBatch.mjs --partition <json> --batch <id> --candidate <sha> --identity <build-identity.json> --results <folder>
// Before the batch: HEAD must be the candidate, and the test assemblies (src/Alveara.Api.Tests/bin/Debug/net10.0/Alveara*.dll, the same map
// RecordBuildIdentity records as parts.testAssembly) must equal the window's recorded build identity; otherwise nothing runs (exit 3).
// The batch: `dotnet test --no-build` with the batch's own filter, its trx written to <results>/<id>.trx, output passed through.
// After: the test assemblies are hashed again. <results>/<id>.identity.json records candidate, HEAD, the recorded identity's hash map and both
// measurements; the evaluator's trx-batch check reads it. Exit: dotnet's exit code, or 4 when the assemblies changed during the batch.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const a = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : undefined; };
const die = (m, code = 2) => { console.error(m); process.exit(code); };
for (const n of ["partition", "batch", "candidate", "identity", "results"]) if (!opt(n)) die(`--${n} is required`);
const batchId = opt("batch"), results = opt("results");
const partition = JSON.parse(readFileSync(path.resolve(repo, opt("partition")), "utf8"));
const batch = partition.batches.find((b) => b.id === batchId) ?? die(`the partition has no batch ${batchId}`);

const testBin = path.join(repo, "src/Alveara.Api.Tests/bin/Debug/net10.0");
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const assemblies = () => (existsSync(testBin)
  ? Object.fromEntries(readdirSync(testBin).filter((n) => /^Alveara.*\.dll$/.test(n)).sort().map((n) => [n, sha(path.join(testBin, n))])) : null);
const head = () => spawnSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).stdout.trim();

mkdirSync(results, { recursive: true });
const recordPath = path.join(results, `${batchId}.identity.json`);
if (existsSync(recordPath)) die(`${recordPath} exists: a batch runs once per window`);
const recorded = existsSync(opt("identity")) ? JSON.parse(readFileSync(opt("identity"), "utf8")).parts?.testAssembly ?? null : null;
const record = { schema: "alv-n028-backend-batch-identity/1", batch: batchId, candidate: opt("candidate"), headBefore: head(), recordedTestAssembly: recorded,
  before: assemblies(), startedUtc: new Date().toISOString() };
const same = (x, y) => !!x && !!y && JSON.stringify(x) === JSON.stringify(y);
const refusals = [];
if (record.headBefore !== record.candidate) refusals.push(`HEAD ${record.headBefore} is not the candidate ${record.candidate}`);
if (!recorded) refusals.push(`the window's build identity ${opt("identity")} records no test assembly`);
else if (!same(record.before, recorded)) refusals.push("the test assemblies differ from the window's recorded build identity");
if (refusals.length) {
  writeFileSync(recordPath, JSON.stringify({ ...record, refused: refusals }, null, 1) + "\n");
  for (const r of refusals) console.log(`REFUSED ${batchId}: ${r}`);
  process.exit(3);
}

console.log(`${batchId}: ${batch.classes.length} classes, ${batch.cases.length} cases; candidate and test build match the recorded identity`);
const run = spawnSync("dotnet", ["test", "src\\Alveara.Api.Tests\\Alveara.Api.Tests.csproj", "--no-build", "--filter", batch.filter,
  "--logger", `trx;LogFileName=${batchId}.trx`, "--results-directory", results], { cwd: repo, stdio: "inherit", shell: false });
const exit = run.status ?? 1;
const after = assemblies();
const final = { ...record, after, headAfter: head(), endedUtc: new Date().toISOString(), dotnetExit: exit };
writeFileSync(recordPath, JSON.stringify(final, null, 1) + "\n");
if (!same(after, recorded)) { console.log(`FAIL ${batchId}: the test assemblies changed during the batch`); process.exit(4); }
console.log(`${batchId}: dotnet exit ${exit}; test build unchanged`);
process.exit(exit);
