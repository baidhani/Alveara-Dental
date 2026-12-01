#!/usr/bin/env node
// ALV-N027 S3-11 (A4 R03 F7): builds the row-to-code-to-commit map of the form presentation work from the inventory and git history.
// Usage (from the repository root):  node scripts/formPresentationEvidence.mjs > docs/design/ALV-N027_FORM_PRESENTATION_EVIDENCE.generated.md
// For each inventory row it lists: the code files named in the row; the A4 commits (S3-11 / A4 F1-F7 / row 118b) that changed those files or, for a field
// piece, the files the allowlist declares as rendering it; the A4 commits
// whose message names the row; and the presentation-guard classification of each named file (from the allowlist, or "surface" when the file renders one).
// Nothing is inferred: a row with no A4 commit is reported as such.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const INVENTORY = "docs/design/ALV-N027_FORM_INVENTORY.md";
const CLIENT_SRC = "src/alveara-client/src";
const ALLOWLIST = path.join(CLIENT_SRC, "test", "formPresentationAllowlist.json");
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// the A4 commits: their short hash and full message
const a4 = new Map();
for (const rec of git("log", "--format=%h%x09%s%x09%b%x1e", "-E", "--grep=S3-11|A4 F[1-7]|F[1-7][a-i]? wip|row 118b|U-071").split("\x1e")) {
  const [hash, ...rest] = rec.trim().split("\t");
  if (hash) a4.set(hash, rest.join(" "));
}
// every client source file by base name
const byBase = new Map();
const walk = (d) => { for (const n of readdirSync(d)) { const p = path.join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n)) byBase.set(n, [...(byBase.get(n) ?? []), p.split(path.sep).join("/")]); } };
walk(CLIENT_SRC);
const allow = new Map(JSON.parse(readFileSync(ALLOWLIST, "utf8")).entries.map((e) => [`src/alveara-client/${e.file}`, e]));
const SURFACE = /<(?:SidePanel|ModalDialog|ConfirmDialog)(?=[\s/>])/;
const commitsFor = (file) => git("log", "--format=%h", "--", file).split(/\s+/).filter((h) => a4.has(h));
const namesRow = (msg, id) => new RegExp(`\\brows? (?:[\\w, ]*?\\b)?${id}\\b`, "i").test(msg);

const out = ["| Row | Form | Proposed (inventory) | Code files | Guard classification | A4 commits changing the files | A4 commits naming the row |", "|---|---|---|---|---|---|---|"];
for (const line of readFileSync(INVENTORY, "utf8").split(/\r?\n/)) {
  const m = /^\|\s*(\d+[a-z]?|S\d+)\s*\|/.exec(line);
  if (!m) continue;
  const cells = line.split("|").map((c) => c.trim());
  const id = m[1], form = cells[2], proposed = cells[7] ?? "";
  const files = [...new Set([...cells[4].matchAll(/`([A-Za-z0-9_.]+\.tsx?)`/g)].flatMap((x) => byBase.get(x[1]) ?? []))];
  const classes = files.map((f) => {
    const e = allow.get(f);
    if (e) return `${path.basename(f)}: ${e.disposition}`;
    return `${path.basename(f)}: ${existsSync(f) && SURFACE.test(readFileSync(f, "utf8")) ? "surface" : "no field group"}`;
  });
  // a field piece's conversion is made where it is rendered: its declared consumers (from the allowlist) count too
  const consumers = files.flatMap((f) => (allow.get(f)?.consumers ?? []).map((c) => `src/alveara-client/${c}`));
  const changed = [...new Set([...files, ...consumers].flatMap(commitsFor))];
  const named = [...a4.entries()].filter(([, msg]) => namesRow(msg, id)).map(([h]) => h);
  out.push(`| ${id} | ${form} | ${proposed.replace(/\|/g, "/")} | ${files.map((f) => path.basename(f)).join(", ") || "(none found)"} | ${classes.join("; ") || "-"} | ${changed.join(", ") || "none"} | ${named.join(", ") || "none"} |`);
}
console.log(out.join("\n"));
