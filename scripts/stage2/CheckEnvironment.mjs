// ALV-N028 Stage 2 component S2-E (contract R02 section 3.1): read-only precondition check at the start of every window.
//   node scripts/stage2/CheckEnvironment.mjs --candidate <40-hex sha> --pins <environment.json> --out <result.json> [--coverage <repo-relative script.py>]
// --coverage (RC-PRE-N013, owner decision FR-2): the coverage generator whose --check this window requires; default the ALV-N028 one, unchanged.
// Checks: HEAD = candidate and a clean tree; the product paths byte-equal to the approved preflight implementation, except owner-authorized files pinned by sha256; only allowed paths changed since it;
// every pinned version; the PDF engine files' sha256; the register, chain manifest and ledger committed sha256 and register status counts; the coverage map --check;
// no Alveara API, chain host, Vite, Playwright, Vitest or test-host process and the ports free; the npm registry answers (an unreachable audit source is a stop, not a pass).
// Exit 0 = every check passed. It changes nothing (the coverage --check only reads).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const a = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : undefined; };
const candidate = opt("candidate"), pinsPath = opt("pins"), out = opt("out");
const DEFAULT_COVERAGE = "docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py";
const coverage = opt("coverage") ?? DEFAULT_COVERAGE;
if (path.isAbsolute(coverage) || coverage.includes("\\") || coverage.split("/").includes("..") || !existsSync(path.join(repo, coverage))) { console.error(`--coverage must name a repo-relative script that exists: ${coverage}`); process.exit(2); }
if (!/^[0-9a-f]{40}$/.test(candidate ?? "") || !pinsPath || !out) { console.error("usage: --candidate <sha> --pins <json> --out <json>"); process.exit(2); }
const pins = JSON.parse(readFileSync(path.isAbsolute(pinsPath) ? pinsPath : path.join(repo, pinsPath), "utf8"));
const checks = [];
const record = (name, ok, got, expected) => checks.push({ name, ok: !!ok, got, expected });
const TIMEOUT = 120000;   // every child call has an explicit timeout
function run(file, args, opts = {}) {
  const r = spawnSync(file, args, { cwd: opts.cwd ?? repo, encoding: "utf8", timeout: opts.timeout ?? TIMEOUT, shell: opts.shell ?? false, windowsHide: true });
  return { code: r.status ?? -1, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(), error: r.error?.code };
}
const git = (...args) => run("git", args);
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const committedSha = (rel) => sha256(execFileSync("git", ["show", `${candidate}:${rel}`], { cwd: repo, maxBuffer: 64 << 20, timeout: TIMEOUT }));
const ps = (command) => run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command]).out;

// 1. Candidate rule.
record("HEAD is the candidate", git("rev-parse", "HEAD").out === candidate, git("rev-parse", "HEAD").out, candidate);
const status = git("status", "--porcelain").out;
record("working tree clean", status === "", status || "(clean)", "(clean)");
// Owner-authorized exceptions (e.g. the react-router security upgrade, RR_UPGRADE_RECORD.md): each excepted file is excluded from the
// equality diff and must instead equal its pinned committed sha256 in the candidate. Every other product path stays byte-equal.
const exceptions = pins.authorizedProductExceptions ?? {};
const excluded = Object.keys(exceptions).map((f) => `:(exclude)${f}`);
const productDiff = git("diff", "--quiet", pins.approvedImplementation, candidate, "--", ...pins.productPaths, ...excluded);
const exceptNote = excluded.length ? ` (except ${Object.keys(exceptions).length} authorized file(s))` : "";
record(`product paths identical to ${pins.approvedImplementation}${exceptNote}`, productDiff.code === 0, `git diff --quiet exit ${productDiff.code}`, "exit 0");
for (const [rel, ex] of Object.entries(exceptions)) { const g = committedSha(rel); record(`authorized exception ${rel} (${ex.authority})`, g === ex.sha256, g, ex.sha256); }
const changed = git("diff", "--name-only", pins.approvedImplementation, candidate).out.split(/\r?\n/).filter(Boolean);
const outside = changed.filter((f) => !(f in exceptions) && !pins.allowedChangedPrefixes.some((p) => f.startsWith(p)));
record("changes since the approved implementation are tests, tooling and records only", outside.length === 0, outside.length ? outside : `${changed.length} files, all allowed`, "none outside the allowed prefixes");

// 2. Versions.
const v = pins.versions;
const firstLine = (s) => s.split(/\r?\n/)[0].trim();
const got = {
  dotnetSdk: firstLine(run("dotnet", ["--version"]).out),
  dotnetEf: (/(\d+\.\d+\.\d+)/.exec(run("dotnet", ["ef", "--version"], { cwd: path.join(repo, "src", "Alveara.Api") }).out) ?? [])[1],
  node: process.version,
  npm: firstLine(run("npm", ["-v"], { shell: true }).out),
  playwright: JSON.parse(readFileSync(path.join(repo, "src/alveara-client/node_modules/@playwright/test/package.json"), "utf8")).version,
  vitest: JSON.parse(readFileSync(path.join(repo, "src/alveara-client/node_modules/vitest/package.json"), "utf8")).version,
  playwrightBrowsers: ps("Get-ChildItem -LiteralPath (Join-Path $env:LOCALAPPDATA 'ms-playwright') -Directory | Where-Object Name -match '^(chromium|chromium_headless_shell|firefox)-' | ForEach-Object Name").split(/\r?\n/).filter(Boolean).sort().join(","),
  edge: ps("(Get-Item -LiteralPath 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe').VersionInfo.ProductVersion"),
  chrome: ps("(Get-Item -LiteralPath 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe').VersionInfo.ProductVersion"),
  sqlServer: firstLine(run("sqlcmd", ["-S", pins.sqlInstance, "-E", "-b", "-h", "-1", "-W", "-Q", "SET NOCOUNT ON; SELECT CAST(SERVERPROPERTY('ProductVersion') AS varchar(32)) + '|' + CAST(SERVERPROPERTY('Edition') AS varchar(64))"]).out),
  os: ps("$o = Get-CimInstance Win32_OperatingSystem; $o.Caption + ' ' + $o.Version"),
};
for (const [k, expected] of Object.entries(v)) record(`version ${k}`, got[k] === expected, got[k], expected);

// 3. PDF engine.
const pdfManifest = JSON.parse(readFileSync(path.join(repo, "build/pdf-engine.manifest.json"), "utf8"));
const engineDir = pins.pdfEngineFolder;
const fileSha = (p) => (existsSync(p) ? sha256(readFileSync(p)) : "(missing)");
record("PDF engine typst.exe", fileSha(path.join(engineDir, "typst.exe")) === pdfManifest.engine.exeSha256, fileSha(path.join(engineDir, "typst.exe")), pdfManifest.engine.exeSha256);
for (const [f, h] of Object.entries(pdfManifest.fonts.files)) record(`PDF engine font ${f}`, fileSha(path.join(engineDir, "fonts", f)) === h, fileSha(path.join(engineDir, "fonts", f)), h);

// 4. Pinned records.
for (const [rel, expected] of Object.entries(pins.committedSha256)) { const g = committedSha(rel); record(`committed sha256 ${rel}`, g === expected, g, expected); }
const register = JSON.parse(execFileSync("git", ["show", `${candidate}:docs/stabilization/TRACKED_EXCEPTIONS.json`], { cwd: repo, encoding: "utf8", timeout: TIMEOUT }));
const entries = register.entries ?? register.exceptions ?? register;
const counts = {}; for (const e of entries) counts[e.status] = (counts[e.status] ?? 0) + 1;
record("register status counts", JSON.stringify(counts) === JSON.stringify(pins.registerCounts), counts, pins.registerCounts);
const cov = run("python", ["-I", coverage, "--check"]);
record(coverage === DEFAULT_COVERAGE ? "coverage map --check" : `coverage map --check (${coverage})`, cov.code === 0, firstLine(cov.out.split(/\r?\n/).slice(-1)[0] ?? ""), "exit 0");

// 5. Machine state.
// Only the programs a run starts (node, dotnet, the test host, an API executable), never the shells that launched this check.
const procs = ps("Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne " + process.pid + " -and (($_.Name -in 'node.exe','dotnet.exe') -and $_.CommandLine -match 'Alveara\\.Api|ChainHost|vite|playwright|vitest|testhost' -or $_.Name -like 'testhost*' -or $_.Name -like 'Alveara*') } | ForEach-Object { $_.Name + ' ' + $_.ProcessId }");
record("no API, chain host, Vite, Playwright, Vitest or test host running", procs === "", procs || "(none)", "(none)");
const listening = run("netstat", ["-ano", "-p", "TCP"]).out.split(/\r?\n/).filter((l) => /LISTENING/.test(l));
for (const port of pins.ports) { const busy = listening.filter((l) => new RegExp(`:${port}\\s`).test(l)); record(`port ${port} free`, busy.length === 0, busy.length ? busy.join(" | ") : "free", "free"); }
const ping = run("npm", ["ping"], { shell: true, cwd: path.join(repo, "src", "alveara-client"), timeout: 60000 });
record("npm registry reachable (audit source)", ping.code === 0, `npm ping exit ${ping.code}`, "exit 0");

const ok = checks.every((c) => c.ok);
writeFileSync(out, JSON.stringify({ schema: "alv-n028-stage2-environment/1", takenAtUtc: new Date().toISOString(), candidate, ok, checks }, null, 1) + "\n");
for (const c of checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.name}: ${typeof c.got === "string" ? c.got : JSON.stringify(c.got)}`);
console.log(`${ok ? "PASS" : "FAIL"} environment: ${checks.filter((c) => c.ok).length} of ${checks.length} checks`);
process.exit(ok ? 0 : 1);
