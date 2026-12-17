// ALV-N028 Stage 2 S-8: the single accepted bundle comparison (owner ruling 2026-12-14) is the only thing the scan ignores.
import test from "node:test";
import assert from "node:assert/strict";
import { scanFile } from "../../scripts/stage2/SecretScan.mjs";

const comparison = "let m=e.mustChangePassword===!0;async function h(e){}";

test("secret scan exception: the verified mustChangePassword comparison in a .js bundle is not a finding", () => {
  assert.deepEqual(scanFile("wwwroot/assets/index-CFS-ckMa.js", comparison), []);
  // Outside a JavaScript file the exception does not apply.
  assert.ok(scanFile("logs/app.log", comparison).includes("password_assignment"));
});

test("secret scan exception: an ordinary connection-string password is still detected, in a bundle and elsewhere", () => {
  const cs = "Server=.;Database=x;User Id=sa;Password=S3cretValue;";
  assert.ok(scanFile("index.js", cs).includes("password_assignment"));
  assert.ok(scanFile("appsettings.json", cs).includes("password_assignment"));
});

test("secret scan exception: a password beginning with = is still detected", () => {
  assert.ok(scanFile("index.js", "Password==abc123;").includes("password_assignment"));
  assert.ok(scanFile("index.js", "x.mustChangePassword==secret1").includes("password_assignment"));
});

test("secret scan exception: a genuine secret elsewhere in the same bundle still fails the scan", () => {
  const bundle = comparison + ";const c=\"Password=RealSecret9\";" + comparison;
  assert.ok(scanFile("index.js", bundle).includes("password_assignment"));
  const jwt = comparison + "const t='eyJhbGciOiJIUzI1NiJ9abcdefghijk.eyJzdWIiOiIxMjM0NTY3ODkwIn0';";
  assert.deepEqual(scanFile("index.js", jwt), ["jwt"]);
});
