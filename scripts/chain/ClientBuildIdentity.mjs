// U-096 Option A (owner decision 2026-12-13): the identity of the client build the chain is served - the commit it was built from, the Vite version, and the
// SHA-256 of every file of the build plus one hash over the sorted list. Usage: node ClientBuildIdentity.mjs <dist folder> <commit> <vite version> <out.json>
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Every file under root, as [relative path with forward slashes, sha256], sorted by path. */
export function fileHashes(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push([path.relative(root, full).split(path.sep).join("/"), createHash("sha256").update(readFileSync(full)).digest("hex")]);
    }
  };
  walk(root);
  return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

export function buildIdentity(root, commit, viteVersion) {
  const files = fileHashes(root);
  if (!files.some(([f]) => f === "index.html")) throw new Error(`no index.html in the client build at ${root}`);
  const buildSha256 = createHash("sha256").update(files.map(([f, h]) => `${h}  ${f}`).join("\n")).digest("hex");
  return { commit, viteVersion, fileCount: files.length, buildSha256, files: Object.fromEntries(files) };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const [root, commit, viteVersion, outFile] = process.argv.slice(2);
  const id = buildIdentity(root, commit, viteVersion);
  writeFileSync(outFile, JSON.stringify(id, null, 1) + "\n", "utf8");
  console.log(`client build ${id.buildSha256} (${id.fileCount} files, commit ${commit}, vite ${viteVersion})`);
}
