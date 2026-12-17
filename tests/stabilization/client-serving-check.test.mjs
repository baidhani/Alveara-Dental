// ALV-N028 Amendment A-H1 controls: scripts/stage2/ClientServingCheck.mjs passes only when the host serves exactly the recorded build.
// A tiny loopback server stands in for the host; each control changes one thing and must fail with its own reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIdentity } from "../../scripts/chain/ClientBuildIdentity.mjs";

const run = promisify(execFile);
const script = fileURLToPath(new URL("../../scripts/stage2/ClientServingCheck.mjs", import.meta.url));

function makeDist() {
  const root = mkdtempSync(path.join(tmpdir(), "alv-serving-"));
  const dist = path.join(root, "dist");
  mkdirSync(path.join(dist, "assets"), { recursive: true });
  writeFileSync(path.join(dist, "index.html"), '<!doctype html><script type="module" src="/assets/index-abc.js"></script>');
  writeFileSync(path.join(dist, "assets", "index-abc.js"), "console.log(1)");
  writeFileSync(path.join(dist, "favicon.svg"), "<svg/>");
  const id = buildIdentity(dist, null, null);
  const identity = path.join(root, "build-identity.json");
  writeFileSync(identity, JSON.stringify({ parts: { clientDist: { files: id.fileCount, buildSha256: id.buildSha256 } } }));
  return { root, dist, identity };
}

/** Serves dist like the host (files, then the shell for anything else); `change` may alter one answer. */
async function serve(dist, change = () => undefined) {
  const server = createServer((req, res) => {
    const altered = change(req.url);
    if (altered) { res.writeHead(altered.status, { "content-type": altered.type ?? "text/plain" }); res.end(altered.body); return; }
    const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
    let body;
    try { body = readFileSync(path.join(dist, rel || "index.html")); } catch { body = readFileSync(path.join(dist, "index.html")); }
    res.writeHead(200); res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function check(args) {
  try { const r = await run(process.execPath, [script, ...args]); return { code: 0, out: r.stdout }; }
  catch (e) { return { code: e.code, out: e.stdout ?? "" }; }
}

async function withHost(change, body) {
  const d = makeDist();
  const h = await serve(d.dist, change);
  try { await body(d, h.base); } finally { h.server.close(); rmSync(d.root, { recursive: true, force: true }); }
}

test("A-H1 control: the exact recorded build served by the host passes", async () => {
  await withHost(undefined, async (d, base) => {
    const r = await check(["--dist", d.dist, "--base", base, "--expect", d.identity]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /^PASS client serving at start-up: 3 of 3 files match build [0-9a-f]{16} at http:\/\/127\.0\.0\.1:\d+ \(recorded identity\)$/m);
  });
});

test("A-H1 control: a missing build fails", async () => {
  await withHost(undefined, async (d, base) => {
    rmSync(path.join(d.dist, "index.html"));
    const r = await check(["--dist", d.dist, "--base", base, "--expect", d.identity]);
    assert.equal(r.code, 1); assert.match(r.out, /no client build at .*index\.html missing/); assert.match(r.out, /^FAIL client serving/m);
  });
});

test("A-H1 control: a build that is not the recorded one (tampered or stale) fails", async () => {
  await withHost(undefined, async (d, base) => {
    writeFileSync(path.join(d.dist, "assets", "index-abc.js"), "console.log(2)");
    const r = await check(["--dist", d.dist, "--base", base, "--expect", d.identity]);
    assert.equal(r.code, 1); assert.match(r.out, /is not the recorded one/);
  });
});

test("A-H1 control: a missing recorded identity fails", async () => {
  await withHost(undefined, async (d, base) => {
    const r = await check(["--dist", d.dist, "--base", base, "--expect", path.join(d.root, "absent.json")]);
    assert.equal(r.code, 1); assert.match(r.out, /recorded build identity .* is missing/);
  });
});

test("A-H1 control: a served asset that differs from the build fails", async () => {
  await withHost((u) => (u === "/assets/index-abc.js" ? { status: 200, body: "console.log(3)" } : undefined), async (d, base) => {
    const r = await check(["--dist", d.dist, "--base", base, "--expect", d.identity]);
    assert.equal(r.code, 1); assert.match(r.out, /GET \/assets\/index-abc\.js did not answer the build's bytes/);
  });
});

test("A-H1 control: a missing served asset fails", async () => {
  await withHost((u) => (u === "/favicon.svg" ? { status: 404, body: "" } : undefined), async (d, base) => {
    const r = await check(["--dist", d.dist, "--base", base]);
    assert.equal(r.code, 1); assert.match(r.out, /GET \/favicon\.svg answered 404/);
  });
});

test("A-H1 control: a client route answered by something other than the shell fails", async () => {
  await withHost((u) => (u === "/patients" ? { status: 200, body: "other" } : undefined), async (d, base) => {
    const r = await check(["--dist", d.dist, "--base", base]);
    assert.equal(r.code, 1); assert.match(r.out, /GET \/patients did not answer the build's index\.html/);
  });
});

test("A-H1 control: a development server answering /@vite/client fails", async () => {
  await withHost((u) => (u === "/@vite/client" ? { status: 200, type: "text/javascript", body: "export {}" } : undefined), async (d, base) => {
    const r = await check(["--dist", d.dist, "--base", base]);
    assert.equal(r.code, 1); assert.match(r.out, /\/@vite\/client is served as a script/);
  });
});

test("A-H1 control: a non-loopback base and an unreachable host fail", async () => {
  const d = makeDist();
  try {
    let r = await check(["--dist", d.dist, "--base", "http://localhost:5072"]);
    assert.equal(r.code, 1); assert.match(r.out, /not a loopback origin/);
    r = await check(["--dist", d.dist, "--base", "http://127.0.0.1:9"]);
    assert.equal(r.code, 1); assert.match(r.out, /GET \/ answered 0/);
  } finally { rmSync(d.root, { recursive: true, force: true }); }
});
