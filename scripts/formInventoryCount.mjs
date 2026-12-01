#!/usr/bin/env node
// ALV-N027 S3-11 (A4 R03 F7, §1 "the final count is produced by script"): counts the form inventory's rows and fails on any inconsistency.
// Usage (from the repository root):  node scripts/formInventoryCount.mjs [docs/design/ALV-N027_FORM_INVENTORY.md]
// Rules:
//   - a product row is numbered 1..N (N = 139); it appears either once as "n" or as one or more split rows "na", "nb", ... - never both;
//   - every number 1..N is present; no row id appears twice; split letters run from "a" without gaps;
//   - a supplemental entry (an id "S1", "S2", ..., or a subrow whose notes say "supplemental") is counted separately and never in the product count.
// Exit code 0 with the counts on stdout; exit code 1 with every problem listed.
import { readFileSync } from "node:fs";

const PRODUCT_ROWS = 139;
const file = process.argv[2] ?? "docs/design/ALV-N027_FORM_INVENTORY.md";
const lines = readFileSync(file, "utf8").split(/\r?\n/);
const problems = [];
const seen = new Map();
const product = new Map();          // base number -> { plain: boolean, letters: string[] }
const supplemental = [];

for (const [index, line] of lines.entries()) {
  const m = /^\|\s*(\d+[a-z]?|S\d+)\s*\|/.exec(line);
  if (!m) continue;
  const id = m[1];
  if (seen.has(id)) { problems.push(`duplicate row id ${id} (lines ${seen.get(id)} and ${index + 1})`); continue; }
  seen.set(id, index + 1);
  const notes = line.split("|").slice(-2, -1)[0] ?? "";
  if (id.startsWith("S") || /supplemental/i.test(notes)) { supplemental.push(id); continue; }
  const [, num, letter] = /^(\d+)([a-z]?)$/.exec(id);
  const base = Number(num);
  if (base < 1 || base > PRODUCT_ROWS) { problems.push(`row ${id} is outside 1..${PRODUCT_ROWS}`); continue; }
  const entry = product.get(base) ?? { plain: false, letters: [] };
  if (letter) entry.letters.push(letter); else entry.plain = true;
  product.set(base, entry);
}

for (let n = 1; n <= PRODUCT_ROWS; n++) {
  const entry = product.get(n);
  if (!entry) { problems.push(`row ${n} is missing`); continue; }
  if (entry.plain && entry.letters.length > 0) problems.push(`row ${n} appears both whole and split (${entry.letters.map((l) => n + l).join(", ")})`);
  const sorted = [...entry.letters].sort();
  sorted.forEach((l, i) => { if (l !== String.fromCharCode(97 + i)) problems.push(`row ${n}: split letters are not a, b, c... in order (${sorted.join("")})`); });
}

const splitBases = [...product.entries()].filter(([, e]) => e.letters.length > 0).map(([n, e]) => `${n}(${[...e.letters].sort().join("")})`);
const lineItems = [...product.values()].reduce((sum, e) => sum + (e.plain ? 1 : e.letters.length), 0);
if (problems.length > 0) {
  console.error(`form inventory count FAILED (${file}):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(JSON.stringify({ file, productRows: product.size, productLineItems: lineItems, splitRows: splitBases, supplemental }, null, 2));
