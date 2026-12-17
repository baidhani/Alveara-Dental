// ALV-N028 Amendment A-H1 (owner approval 2026-12-15): prove that the application host serves exactly the verified production client build.
//   node scripts/stage2/ClientServingCheck.mjs --dist <client build folder> --base http://127.0.0.1:5072 [--expect <build-identity.json>] [--when <label>]
// Checks, all measured and none assumed:
//   1. the build folder's tree hash equals parts.clientDist of the recorded build identity (when --expect is given): a missing, stale or tampered build fails;
//   2. GET / and GET /index.html answer 200 with the bytes of index.html;
//   3. every file of the build is served with 200 and the same SHA-256 (no file differs, none is missing);
//   4. a client route that is not a file (/patients) answers the same shell, so routing is the production host's;
//   5. nothing of the development server is present: the shell carries no /@vite/client, and /@vite/client is not served as a script.
// Base must be loopback. Every request has a 10 s timeout and is made once (no retry). Exit 0 with "PASS client serving ..." or exit 1 with "FAIL client serving ...".
// It prints only paths of the build, counts and hashes: no patient data, no headers, no cookies.
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { buildIdentity, fileHashes } from "../chain/ClientBuildIdentity.mjs";

const a = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : undefined; };
const dist = opt("dist"), base = opt("base"), expect = opt("expect"), when = opt("when") ?? "at start-up";
const problems = [];
const fail = (m) => problems.push(m);
const done = (summary) => {
  for (const p of problems) console.log(`  ${p}`);
  console.log(problems.length ? `FAIL client serving ${when}: ${problems.length} problem(s)` : `PASS client serving ${when}: ${summary}`);
  // exitCode, not process.exit: exiting while fetch sockets close crashes Node on Windows (0xC0000409)
  process.exitCode = problems.length ? 1 : 0;
};

async function main() {
if (!dist || !base) { console.error("--dist and --base are required"); process.exitCode = 2; return; }
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) { fail(`base ${base} is not a loopback origin (http://127.0.0.1:<port>)`); return done(); }
if (!existsSync(path.join(dist, "index.html"))) { fail(`no client build at ${dist} (index.html missing)`); return done(); }

const id = buildIdentity(dist, null, null);
if (expect) {
  if (!existsSync(expect)) fail(`the recorded build identity ${expect} is missing`);
  else {
    const rec = JSON.parse(readFileSync(expect, "utf8")).parts?.clientDist;
    if (!rec) fail(`${expect} records no client build`);
    else if (rec.buildSha256 !== id.buildSha256 || rec.files !== id.fileCount) fail(`the client build (${id.fileCount} files, ${id.buildSha256}) is not the recorded one (${rec.files} files, ${rec.buildSha256})`);
  }
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
async function get(p) {
  try {
    const r = await fetch(base + p, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    return { status: r.status, type: r.headers.get("content-type") ?? "", body: Buffer.from(await r.arrayBuffer()) };
  } catch (e) { return { status: 0, type: "", body: Buffer.alloc(0), error: e?.name ?? "Error" }; }
}
const indexBytes = readFileSync(path.join(dist, "index.html"));
const indexSha = sha(indexBytes);
if (indexBytes.includes("/@vite/client")) fail("the build's index.html references /@vite/client (a development build)");

for (const p of ["/", "/index.html", "/patients"]) {
  const r = await get(p);
  if (r.status !== 200) fail(`GET ${p} answered ${r.status}${r.error ? ` (${r.error})` : ""}, not 200`);
  else if (sha(r.body) !== indexSha) fail(`GET ${p} did not answer the build's index.html`);
}
let served = 0;
for (const [rel, h] of fileHashes(dist)) {
  const r = await get("/" + rel.split("/").map(encodeURIComponent).join("/"));
  if (r.status !== 200) fail(`GET /${rel} answered ${r.status}${r.error ? ` (${r.error})` : ""}, not 200`);
  else if (sha(r.body) !== h) fail(`GET /${rel} did not answer the build's bytes`);
  else served++;
}
const vite = await get("/@vite/client");
if (vite.status === 200 && /javascript/i.test(vite.type)) fail("/@vite/client is served as a script (a development server answers)");

done(`${served} of ${id.fileCount} files match build ${id.buildSha256.slice(0, 16)} at ${base}${expect ? " (recorded identity)" : ""}`);
}
await main();
