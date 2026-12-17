// ALV-N028 preflight G7 (plan item 65, preflight item 4): the strict exit run and the register agreement.
//  (a) every step PASS plus an unrelated OPEN blocking entry: strict exit 1, non-strict exit 0
//  (b) a register entry whose finding the disposition register does not know: refused
//  (c) a chain step naming a finding that is neither a register entry nor in noExceptionFindingIds: refused
//  (d) a clean register (no OPEN blocking entry) with every step PASS: exit 0, strict too
// plus: the runner's -RequireNoBlocking switch reaches the evidence builder, and the committed register and chain specs agree.
//
// Run with: node --test tests/stabilization/chain-strict-register.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { run } from "../../scripts/chain/Build-ChainEvidence.mjs";
import { canonicalSha256 } from "../../scripts/chain/ChainManifest.mjs";
import { dispositionFindingIds, findingIdsIn, loadTrackedExceptions, unregisteredStepFindings, validateTrackedExceptions } from "../../scripts/stabilization/trackedExceptions.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const meta = { runId: "0123456789abcdef0123456789abcdef", stage: 1, implementationSha: "abc123", schemaVersion: "20261211_X", resumed: false, clockMode: "injected" };
const entry = (findingId, over = {}) => ({ findingId, package: "PKG-02", owner: "ALV-N020", exitCondition: "ALV-N020 is closed by independent review with its approved evidence.", blocking: true, status: "OPEN", ...over });
const report = (...titles) => ({ suites: [{ file: "stage-01.spec.ts", suites: [{ specs: titles.map((title, i) => ({ title, file: "stage-01.spec.ts", tests: [{ status: "expected", results: [{ status: "passed", startTime: new Date(Date.UTC(2030, 0, 1, 9, 0, i)).toISOString() }] }] })) }] }] });
/** ALV-N028 G9: strict mode certifies against an expected-step manifest; this one matches the fixture titles (stable ids added in front). */
function manifestFor(titles, register) {
  const blocking = register.entries.filter((e) => e.blocking).map((e) => e.findingId);
  const steps = titles.map((t, i) => {
    const stepId = `S01.${String((i + 1) * 10).padStart(4, "0")}`;
    const sourceId = t.split(" ")[0];
    const tagged = [...new Set(t.match(/\bF-\d{3}\b/g) ?? [])].filter((f) => blocking.includes(f));
    return { stepId, stage: 1, sourceId, file: "stage-01.spec.ts", titlePrefix: `[${stepId}] ${sourceId}`, status: "EXISTS_VERIFY", sourceRows: [], findingIds: tagged, titleFindingIds: tagged,
      findingAssertions: Object.fromEntries(tagged.map((f) => [f, { state: "IN_PLACE" }])) };
  });
  return { manifest: { schema: "alveara.chain-manifest/1", blockingFindings: blocking, steps, requirements: [] }, titles: titles.map((t, i) => `${steps[i].titlePrefix}${t.slice(steps[i].sourceId.length)}`) };
}
const disposition = { rows: ["F-007", "F-021", "F-037", "F-155"].map((k) => ({ canonicalKey: k })) };

/** Runs the evidence builder on fixture files; returns its exit code and output lines. */
function build({ titles, register, strict }) {
  const dir = mkdtempSync(path.join(tmpdir(), "alv-strict-"));
  try {
    const w = (name, value) => { const f = path.join(dir, name); writeFileSync(f, JSON.stringify(value), "utf8"); return f; };
    const lines = [];
    const m = strict ? manifestFor(titles, register) : null;
    const manifestArgs = [];
    if (m) { const f = w("manifest.json", m.manifest); manifestArgs.push("--manifest", f, "--expect-manifest-sha", canonicalSha256(f)); titles = m.titles; }
    const argv = ["--playwright", w("p.json", report(...titles)), "--runner", w("r.json", []), "--meta", w("m.json", meta), "--out", path.join(dir, "e.json"),
      "--register", w("t.json", register), "--disposition", w("d.json", disposition), ...(strict ? ["--require-no-blocking", ...manifestArgs] : [])];
    return { code: run(argv, (l) => lines.push(l)), lines };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("(a) every step PASS with an unrelated OPEN blocking entry: strict exit 1, non-strict exit 0", () => {
  const register = { noExceptionFindingIds: ["F-007"], entries: [entry("F-155")] };
  const titles = ["1.01 a first visit shows the sign-in page (F-007)"];
  assert.equal(build({ titles, register, strict: false }).code, 0);
  assert.equal(build({ titles, register, strict: true }).code, 1);
});

test("(b) a register entry the disposition register does not know is refused", () => {
  const r = build({ titles: ["1.01 x"], register: { entries: [entry("F-999")] }, strict: false });
  assert.equal(r.code, 2);
  assert.match(r.lines.join("\n"), /F-999: the finding is not in the disposition register/);
  const listed = build({ titles: ["1.01 x"], register: { noExceptionFindingIds: ["F-998"], entries: [] }, strict: false });
  assert.equal(listed.code, 2);
  assert.match(listed.lines.join("\n"), /noExceptionFindingIds: F-998 is not in the disposition register/);
});

test("(c) a step naming a finding in neither the register nor the no-exception list is refused", () => {
  const r = build({ titles: ["1.10 sign out then Back (F-037)"], register: { entries: [entry("F-021")] }, strict: false });
  assert.equal(r.code, 2);
  assert.match(r.lines.join("\n"), /step 1\.10 names F-037, which is neither in the tracked-exception register nor in its noExceptionFindingIds/);
});

test("(d) a clean register with every step PASS exits 0, strict too", () => {
  const register = { noExceptionFindingIds: ["F-007"], entries: [entry("F-021", { status: "CLOSED", closedEvidence: "review R01; diagnostic run 0123; steps 1.05" })] };
  const titles = ["1.01 first visit (F-007)", "1.05 the session survives (F-021)"];
  assert.equal(build({ titles, register, strict: false }).code, 0);
  assert.equal(build({ titles, register, strict: true }).code, 0);
});

test("the no-exception list is validated: not a finding id, or a finding that also has an entry", () => {
  assert.match(validateTrackedExceptions({ noExceptionFindingIds: ["X-1"], entries: [] }).join("\n"), /'X-1' is not a finding id/);
  assert.match(validateTrackedExceptions({ noExceptionFindingIds: ["F-021"], entries: [entry("F-021")] }).join("\n"), /F-021 has a register entry/);
  assert.match(validateTrackedExceptions({ noExceptionFindingIds: "F-021", entries: [] }).join("\n"), /must be a list/);
});

test("the runner's -RequireNoBlocking switch reaches the evidence builder, and only when given", () => {
  const runner = path.join(root, "scripts", "Invoke-AccumulatedChain.ps1");
  // the repository path holds [ ]: escape it and call the script the way chain-runner-resilience.test.mjs does
  const call = (extra) => spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", `& ([WildcardPattern]::Escape($env:RUNNER)) -PrintBuilderArgs ${extra.join(" ")}; exit $LASTEXITCODE`],
    { encoding: "utf8", timeout: 60_000, env: { ...process.env, RUNNER: runner } });
  const strict = call(["-RequireNoBlocking"]);
  assert.equal(strict.status, 0, strict.stderr);
  assert.match(strict.stdout.trim(), /^BUILDER-ARGS --manifest \S+ALV-N028_G9_CHAIN_MANIFEST\.json --expect-manifest-sha [0-9a-f]{64} --require-no-blocking$/);
  const plain = call([]);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout.trim(), /^BUILDER-ARGS --manifest \S+ALV-N028_G9_CHAIN_MANIFEST\.json --expect-manifest-sha [0-9a-f]{64}$/);
  // ALV-N028 G9: a strict (certification) run with -OnlyStage is refused before anything starts
  const partialStrict = call(["-RequireNoBlocking", "-OnlyStage", "1"]);
  assert.equal(partialStrict.status, 2);
  assert.match(partialStrict.stderr + partialStrict.stdout, /PARTIAL run, which can never be certified/);
});

test("the committed register agrees with the disposition register and with every finding the committed chain specs name", () => {
  const register = loadTrackedExceptions(undefined, dispositionFindingIds());   // throws on any disagreement
  const chainDir = path.join(root, "src", "alveara-client", "chain");
  const titles = readdirSync(chainDir).filter((f) => /^stage-\d{2}[a-z]?\.spec\.ts$/.test(f))
    .flatMap((f) => [...readFileSync(path.join(chainDir, f), "utf8").matchAll(/\btest\(\s*["'`]([^"'`]+)["'`]/g)].map((m) => m[1]));
  assert.ok(titles.length > 0, "the chain specs have steps");
  const records = titles.filter((t) => findingIdsIn(t).length > 0).map((title) => ({ stepId: title.split(" ")[0], title }));
  assert.deepEqual(unregisteredStepFindings(records, register), []);
});
