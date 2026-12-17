// ALV-N028 U-135: the browser-clock default cut to the second (localInputValue), which the completion form USED and which produced the W23-shaped boundary:
// a form opened at hh:mm:21.900 sent hh:mm:21, earlier than an acceptance recorded at hh:mm:21.400 (see the backend test CompletedProcedureServiceTests.
// A_second_precision_performed_time_from_the_same_second_as_a_fractional_acceptance_is_refused_and_the_next_second_is_accepted). Since the owner's Option A
// (2026-12-15) the completion form takes its default from the readiness (performedDefault.ts); localInputValue is still the adoption form's default, whose
// acceptance always precedes the legacy completion. These proofs keep the old behaviour documented.
// The REAL client module (src/alveara-client/src/pages/treatmentplan/completionReviewRules.ts) is bundled with the client's own rolldown into a temporary file and
// imported; the test lives here, not under the frozen client source tree (Stage 1 environment rule: product paths byte-identical to the approved implementation).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src/alveara-client");
const { build } = await import(pathToFileURL(createRequire(path.join(client, "package.json")).resolve("rolldown")).href);
const dir = mkdtempSync(path.join(tmpdir(), "alv-u135-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const entry = path.join(dir, "entry.ts");
const src = (rel) => JSON.stringify(path.join(client, rel).replaceAll("\\", "/"));
writeFileSync(entry, `export { localInputValue, performedLocalText } from ${src("src/pages/treatmentplan/completionReviewRules.ts")};\n` +
  `export { setRenderZone } from ${src("src/time/practiceTime.ts")};\n`);
await build({ input: entry, platform: "node", cwd: client, logLevel: "silent", output: { file: path.join(dir, "bundle.mjs"), format: "esm" }, write: true });
const rules = await import(pathToFileURL(path.join(dir, "bundle.mjs")).href);

test("U-135: the completion form's performed-time default is the opening moment cut to the second, not rounded", () => {
  rules.setRenderZone(null);
  assert.equal(rules.localInputValue(new Date("2026-12-15T20:08:21.900Z")), "", "without a practice zone the field starts empty");
  rules.setRenderZone("America/Chicago");
  try {
    assert.equal(rules.localInputValue(new Date("2026-12-15T20:08:21.900Z")), "2026-12-15T14:08:21");
    assert.equal(rules.localInputValue(new Date("2026-12-15T20:08:21.400Z")), "2026-12-15T14:08:21");
    assert.equal(rules.localInputValue(new Date("2026-12-15T20:08:22.000Z")), "2026-12-15T14:08:22");
  } finally { rules.setRenderZone(null); }
});

test("U-135: the default is sent as the same second-precision text, so the fraction is not restored", () => {
  rules.setRenderZone("America/Chicago");
  try {
    assert.equal(rules.performedLocalText(rules.localInputValue(new Date("2026-12-15T20:08:21.900Z"))), "2026-12-15T14:08:21");
  } finally { rules.setRenderZone(null); }
});
