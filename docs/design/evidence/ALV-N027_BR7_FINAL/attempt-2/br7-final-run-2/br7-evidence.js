// ALV-N027 BR-7 final tree: the X evidence checks of the frozen manifest (caf9071, manifest 1d2f5ce2) section 4. Read-only. Revision 2 (R106 item 5).
// usage: node br7-evidence.js <X-matrix dir> <expected-axe-keys.txt> <expected-screenshots.txt> <X start epoch s> <X end epoch s>
// Prints one line starting EVIDENCE-OK or EVIDENCE-BAD; exit 0 only for EVIDENCE-OK. Any exception is a failure (exit 2).
"use strict";
const fs = require("fs"), path = require("path");
try {
  const [dirArg, axeFile, pngFile, t0s, t1s] = process.argv.slice(2);
  const t0 = Number(t0s), t1 = Number(t1s), bad = [];
  const lines = (f) => fs.readFileSync(f, "utf8").replace(/\r/g, "").split("\n").filter((l) => l !== "");
  const expAxe = lines(axeFile), expPng = lines(pngFile);
  if (expAxe.length !== 90 || new Set(expAxe).size !== 90) bad.push("frozen axe list is not 90 unique keys");
  if (expPng.length !== 90 || new Set(expPng).size !== 90) bad.push("frozen screenshot list is not 90 unique names");
  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const same = (a, b) => { const x = [...new Set(a)].sort(), y = [...new Set(b)].sort(); return a.length === b.length && x.length === y.length && x.every((v, i) => v === y[i]); };
  const norm = (p) => path.resolve(p).toLowerCase();

  // the output directory itself: a real directory (not a link or junction) whose real path is the path given
  const dir = path.resolve(dirArg);
  const dst = fs.lstatSync(dir);
  if (!dst.isDirectory() || dst.isSymbolicLink()) throw new Error(`X output is not a plain directory: ${dir}`);
  const realDir = fs.realpathSync.native(dir);
  if (norm(realDir) !== norm(dir)) throw new Error(`X output resolves elsewhere: ${realDir}`);
  // a regular file directly inside realDir: lstat says file (not link, not directory) and its real path stays inside realDir
  const plainFileInside = (name) => {
    const p = path.join(dir, name), st = fs.lstatSync(p);
    if (!st.isFile() || st.isSymbolicLink()) return `${name} is not a regular file`;
    const rp = fs.realpathSync.native(p);
    if (norm(path.dirname(rp)) !== norm(realDir)) return `${name} resolves outside the X output (${rp})`;
    return null;
  };

  const EJ = "slice2-matrix-evidence.json";
  const ejProblem = plainFileInside(EJ);
  if (ejProblem) throw new Error(ejProblem);
  const mt = fs.lstatSync(path.join(dir, EJ)).mtimeMs / 1000;                        // provenance: written during this X
  if (!(Number.isFinite(t0) && Number.isFinite(t1) && mt >= t0 && mt <= t1)) bad.push(`evidence mtime ${mt} not within X ${t0}..${t1}`);
  const e = JSON.parse(fs.readFileSync(path.join(dir, EJ), "utf8"));                  // 1: exists and parses
  if (e.synthetic === true) bad.push("synthetic marker present");
  const m = e.measurements || {}, a = e.axe || {};
  const H = { "1280": 800, "390": 844, "zoom200": 400 }, TH = ["light", "dark"];
  for (const vp of Object.keys(H)) for (const th of TH) {
    const ft = m[`05-configuration/${vp}/${th}/form-top-px`];                          // 2: form position
    if (!fin(ft) || ft < -1 || ft >= H[vp]) bad.push(`form-top ${vp}/${th}=${JSON.stringify(ft)}`);
    const sp = m[`05-configuration-staff/${vp}/${th}/row-cell-bottom-spread-px`];        // 6: Staff
    if (!fin(sp) || sp > 1) bad.push(`row spread ${vp}/${th}=${JSON.stringify(sp)}`);
    const ins = m[`05-configuration-staff/${vp}/${th}/owner-note-inset-px`];
    if (!ins || typeof ins !== "object" || !fin(ins.top) || !fin(ins.bottom) || ins.top < -1 || ins.bottom < -1) bad.push(`owner-note inset ${vp}/${th}=${JSON.stringify(ins)}`);
    const ln = m[`05-configuration-staff/${vp}/${th}/owner-note-lines`];
    if (!Number.isInteger(ln) || ln < 1) bad.push(`owner-note lines ${vp}/${th}=${JSON.stringify(ln)}`);
  }
  if (!["390", "zoom200"].some((vp) => TH.some((th) => m[`05-configuration-staff/${vp}/${th}/owner-note-lines`] > 1))) bad.push("owner note wrapped in no narrow cell");
  const branch = Object.keys(m).filter((k) => /^05-configuration\/[^/]+\/[^/]+\/add-location$/.test(k));   // 3
  if (branch.length) bad.push(`branch keys ${branch.join(",")}`);
  if (!same(Object.keys(a), expAxe)) bad.push(`axe key set differs (got ${Object.keys(a).length})`);           // 4
  for (const [k, v] of Object.entries(a)) if (!v || v.blocking !== 0 || !Array.isArray(v.violations) || v.violations.length !== 0) bad.push(`axe ${k}=${JSON.stringify(v)}`);
  const ovKeys = Object.keys(m).filter((k) => k.endsWith("/sideways-overflow-px"));                            // 5
  if (!same(ovKeys, expAxe.map((k) => `${k}/sideways-overflow-px`))) bad.push(`overflow key set differs (got ${ovKeys.length})`);
  for (const k of ovKeys) if (!fin(m[k]) || m[k] > 1) bad.push(`overflow ${k}=${JSON.stringify(m[k])}`);
  // 7: every directory entry named *.png, of any kind, counts toward the set; each expected one must be a regular file inside the output
  const pngEntries = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".png"));
  if (!same(pngEntries, expPng)) bad.push(`screenshot name set differs (got ${pngEntries.length})`);
  for (const n of pngEntries) { const pr = plainFileInside(n); if (pr) bad.push(pr); }
  console.log(`${bad.length ? "EVIDENCE-BAD" : "EVIDENCE-OK"} axe=${Object.keys(a).length} overflow=${ovKeys.length} png=${pngEntries.length} measurements=${Object.keys(m).length}` + (bad.length ? " :: " + bad.slice(0, 20).join("; ") : ""));
  process.exit(bad.length ? 1 : 0);
} catch (err) { console.log(`EVIDENCE-BAD exception ${err && err.message}`); process.exit(2); }
