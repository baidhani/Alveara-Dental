// ALV-N028 Stage 2 (contract R02 2.3): record, or check, the identity of the builds every later step uses.
//   node scripts/stage2/RecordBuildIdentity.mjs --out <json> [--compare <earlier json>] [--candidate <sha>]
//   node scripts/stage2/RecordBuildIdentity.mjs --inventory <folder> --out <json>     (S2-P P-3: relative path, length and sha256 of every file of a publish folder)
// It hashes the chain host's compiled Alveara assemblies (src/Alveara.Api.ChainHost/bin/Debug/net10.0/Alveara*.dll: what every walkthrough serves with -SkipBuild),
// the test assembly folder's Alveara assemblies when present (what S2-B runs), and every file of the client build src/alveara-client/dist (what the mocked suites serve).
// With --compare it fails (exit 1) when any part named in both files differs: a window must use the builds window 1 recorded.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
// (named RecordBuildIdentity: ClientBuildIdentity.mjs runs its own CLI when the entry file name ends with "BuildIdentity.mjs")
import { fileHashes, buildIdentity } from "../chain/ClientBuildIdentity.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const a = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : undefined; };
const out = opt("out");
if (!out) { console.error("--out is required"); process.exit(2); }
if (existsSync(out)) { console.error(`${out} exists`); process.exit(2); }
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
function assemblies(rel) {
  const dir = path.join(repo, rel);
  if (!existsSync(dir)) return null;
  return Object.fromEntries(readdirSync(dir).filter((n) => /^Alveara.*\.dll$/.test(n)).sort().map((n) => [n, sha(path.join(dir, n))]));
}
// The same hash the chain records in client-build.json (scripts/chain/ClientBuildIdentity.mjs), so the two are directly comparable.
function tree(rel) {
  const dir = path.join(repo, rel);
  if (!existsSync(dir)) return null;
  const id = buildIdentity(dir, null, null);
  return { files: id.fileCount, buildSha256: id.buildSha256 };
}
if (opt("inventory")) {
  const dir = opt("inventory");
  if (!existsSync(dir)) { console.error(`no folder ${dir}`); process.exit(1); }
  const files = fileHashes(dir).map(([f, h]) => ({ path: f, length: statSync(path.join(dir, f)).size, sha256: h }));
  writeFileSync(out, JSON.stringify({ schema: "alv-n028-publish-inventory/1", folder: dir, files: files.length, entries: files }, null, 1) + "\n");
  console.log(`${files.length ? "PASS" : "FAIL"} inventory: ${files.length} files`);
  process.exit(files.length ? 0 : 1);
}
const identity = {
  schema: "alv-n028-build-identity/1", takenAtUtc: new Date().toISOString(), candidate: opt("candidate"),
  parts: {
    chainHost: assemblies("src/Alveara.Api.ChainHost/bin/Debug/net10.0"),
    testAssembly: assemblies("src/Alveara.Api.Tests/bin/Debug/net10.0"),
    clientDist: tree("src/alveara-client/dist"),
  },
};
writeFileSync(out, JSON.stringify(identity, null, 1) + "\n");
const problems = [];
if (!identity.parts.chainHost || Object.keys(identity.parts.chainHost).length === 0) problems.push("no chain host build");
if (!identity.parts.clientDist) problems.push("no client build (dist)");
// C3 (R02 review): the test assemblies are part of the pinned identity at windows 1 and 3.
if (!identity.parts.testAssembly || Object.keys(identity.parts.testAssembly).length === 0) problems.push("no test assembly build");
const cmp = opt("compare");
if (cmp) {
  if (!existsSync(cmp)) problems.push(`the earlier identity ${cmp} is missing`);
  else {
    const before = JSON.parse(readFileSync(cmp, "utf8"));
    for (const [k, v] of Object.entries(identity.parts)) {
      const b = before.parts?.[k];
      if (b && v && JSON.stringify(b) !== JSON.stringify(v)) problems.push(`${k} differs from ${cmp}`);
      if (b && !v) problems.push(`${k} recorded earlier is missing now`);
    }
  }
}
for (const p of problems) console.log(`  ${p}`);
console.log(`${problems.length ? "FAIL" : "PASS"} build identity: chain host ${Object.keys(identity.parts.chainHost ?? {}).length} assemblies, test ${Object.keys(identity.parts.testAssembly ?? {}).length}, dist ${identity.parts.clientDist?.files ?? 0} files${cmp ? `, compared with ${path.basename(path.dirname(path.dirname(cmp)))}` : ""}`);
process.exit(problems.length ? 1 : 0);
