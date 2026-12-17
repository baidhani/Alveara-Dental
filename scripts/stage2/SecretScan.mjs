// ALV-N028 Stage 2 stop rule S-8 (contract R02): scan every file of a window folder for credentials and control tokens before anything is copied out.
//   node scripts/stage2/SecretScan.mjs <folder> --out <result.json>
// Patterns: those of the handoff ZIP validation (JWT, private key, Password=, X-Chain-Clock header, Bearer), plus cookie headers, the ASP.NET identity cookie,
// MFA secrets (otpauth:// URIs), a 64-hex value next to the word "token" (the walkthrough's clock-control token shape) and Data Protection key files.
// Compressed files (.zip, .gz: Playwright traces) cannot be scanned as text; they are listed as UNSCANNED and are never copied into git (contract R02 9).
// The result names the file and the pattern only, never the matched text. Exit 0 = nothing found; 1 = a hit (S-8: stop, quarantine, report).
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export const PATTERNS = [
  ["jwt", /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/],
  ["private_key", /-----BEGIN (?:RSA |PGP |EC )?PRIVATE KEY-----/],
  ["password_assignment", /Password=[^;\s"']{3,}/i],
  ["chain_clock_header", /X-Chain-Clock:\s*\S{8,}/i],
  ["bearer", /Bearer\s+[A-Za-z0-9._-]{20,}/],
  ["cookie_header", /(?:^|[\s"'])(?:Set-)?Cookie:\s*[^\s;=]+=[^\s;]{8,}/im],
  ["aspnet_cookie", /\.AspNetCore\.(?:Identity|Cookies|Antiforgery)[\w.]*=[A-Za-z0-9_-]{16,}/],
  ["otpauth", /otpauth:\/\/[^\s"']+secret=/i],
  ["token_hex", /token["'\s:=]{1,4}[0-9a-f]{64}\b/i],
  // An ASP.NET Data Protection key ring file (the API writes one under its keys folder when it starts, e.g. the rehearsal's application check).
  ["dataprotection_key", /<masterKey\b/],
];
const COMPRESSED = /\.(zip|gz|br|7z)$/i;

// The one verified false positive (owner ruling 2026-12-14, Window 1 R6 S1): the minified client bundle compiles
// ChangePasswordPage.tsx `state.mustChangePassword === true` to `e.mustChangePassword===!0`, which password_assignment matched.
// Only that exact comparison, and only in a .js file, is blanked before scanning; every pattern still runs over the rest of the
// file, so any other Password= (including one whose value starts with "=") in the same bundle is still a hit.
export const JS_KNOWN_COMPARISONS = ["mustChangePassword===!0"];

export function scanText(text) {
  return PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
}

export function scanFile(name, text) {
  if (/\.js$/i.test(name)) for (const c of JS_KNOWN_COMPARISONS) text = text.split(c).join(" ");
  return scanText(text);
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

if (process.argv[1] && path.basename(process.argv[1]) === "SecretScan.mjs") {
  const [folder] = process.argv.slice(2);
  const i = process.argv.indexOf("--out");
  const out = i > 0 ? process.argv[i + 1] : null;
  if (!folder || !out) { console.error("usage: SecretScan.mjs <folder> --out <json>"); process.exit(2); }
  const hits = [], unscanned = [];
  let scanned = 0;
  for (const f of walk(folder)) {
    const rel = path.relative(folder, f).replaceAll("\\", "/");
    if (path.resolve(f) === path.resolve(out)) continue;
    if (COMPRESSED.test(f)) { unscanned.push(rel); continue; }
    const kinds = scanFile(f, readFileSync(f).toString("latin1"));
    scanned++;
    if (kinds.length) hits.push({ file: rel, kinds });
  }
  writeFileSync(out, JSON.stringify({ schema: "alv-n028-secret-scan/1", folder, scanned, unscanned, hits }, null, 1) + "\n");
  for (const h of hits) console.log(`  HIT ${h.file}: ${h.kinds.join(", ")}`);
  console.log(`${hits.length ? "FAIL" : "PASS"} secret scan: ${scanned} files scanned, ${hits.length} with a hit, ${unscanned.length} compressed files not scanned (kept out of git)`);
  process.exit(hits.length ? 1 : 0);
}
