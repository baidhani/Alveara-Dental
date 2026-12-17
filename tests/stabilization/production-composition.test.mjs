// ALV-N019 R02 (review correction 01, decisions O-1 and PD-32): the production application is not changed by the chain, and never references it.
//
// Run with: node --test tests/stabilization/production-composition.test.mjs
// The behavioural proof (the production host resolves the real PracticeClock and has no chain route) is in src/Alveara.Api.Tests/ChainClockSeamTests.cs; this is the repository-level guard.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

test("Program.cs still registers the real PracticeClock and knows nothing of the chain", () => {
  const program = read("src/Alveara.Api/Program.cs");
  // U-121 (ALV-N028 G9 R01): the zone lookup moved to a local in b263e31; the registration is still the real PracticeClock on the configured zone.
  assert.match(program, /var practiceTimeZone = TimeZoneInfo\.FindSystemTimeZoneById\(practiceTimeZoneId\);/);
  assert.match(program, /AddSingleton<IPracticeClock>\(\s*_ => new PracticeClock\(practiceTimeZone\)\)/);
  assert.equal((program.match(/IPracticeClock/g) ?? []).length, 1, "exactly one clock registration in the production host");
  assert.doesNotMatch(program, /ChainHost|ChainPracticeClock|clock-mode|CHAIN_/i);
});

test("the production project does not reference the chain host, and no production source mentions it", () => {
  assert.doesNotMatch(read("src/Alveara.Api/Alveara.Api.csproj"), /ChainHost/);
  const hits = [];
  const walk = (rel) => {
    for (const name of readdirSync(path.join(root, rel))) {
      const next = path.join(rel, name), full = path.join(root, next);
      if (/^(obj|bin|Migrations)$/.test(name)) continue;
      if (statSync(full).isDirectory()) walk(next);
      else if (/\.(cs|csproj|json)$/.test(name) && /ChainHost|ChainPracticeClock/.test(readFileSync(full, "utf8"))) hits.push(next.split(path.sep).join("/"));
    }
  };
  walk("src/Alveara.Api");
  assert.deepEqual(hits, [], "production source refers to the chain host");
});

test("the chain host replaces the clock and adds the one route, and says so", () => {
  const factory = read("src/Alveara.Api.ChainHost/ChainHostFactory.cs");
  assert.match(factory, /RemoveAll<IPracticeClock>\(\)/);
  assert.match(factory, /AddSingleton<IPracticeClock>\(Clock\)/);
  // U-121 (ALV-N028 G9 R01): the approved set grew with the clock-advance route (ALV-N021 A2) and test support (ALV-N030); pin it exactly so any extra change fails.
  const changes = (factory.match(/services\.(?:Add|Remove|PostConfigure)\w*(?:<[^>]+>)?\([^;]*\)/g) ?? []).map((c) => c.replace(/\s+/g, " "));
  // ALV-N028 Amendment A-H1 (owner approval 2026-12-15, review condition 2): the walkthrough request diagnostics, test host only, registered only when
  // the runner sets CHAIN_REQUEST_LOG (asserted below); they record and never change a request (ChainRequestDiagnosticsTests).
  assert.deepEqual(changes, [
    "services.AddSingleton(requestLog)",
    "services.AddTransient<IStartupFilter, RequestDiagnosticsStartupFilter>()",
    "services.RemoveAll<IPracticeClock>()",
    "services.AddSingleton<IPracticeClock>(Clock)",
    "services.AddSingleton(Clock)",
    "services.AddSingleton(Control)",
    "services.AddTransient<IStartupFilter, ClockAdvanceStartupFilter>()",
    "services.AddTransient<IStartupFilter, ClockModeStartupFilter>()",
    "services.PostConfigure<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme, o => o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest)",
    "services.AddTestSupport(Settings.TestSupport)",
  ], "the chain host must make exactly the approved registration changes");
  assert.match(factory, /if \(RequestDiagnosticsLog\.FromEnvironment\(\) is \{ \} requestLog\)\s*\{\s*services\.AddSingleton\(requestLog\);/, "diagnostics only when the runner asks for them");
  assert.match(read("src/Alveara.Api.ChainHost/RequestDiagnostics.cs"), /Environment\.GetEnvironmentVariable\(EnvironmentVariable\) is \{ Length: > 0 \} path/);
  assert.match(factory, /if \(Clock is not null\)\s*\{\s*services\.RemoveAll<IPracticeClock>/, "the clock is replaced only in injected mode");
  assert.match(read("src/Alveara.Api.ChainHost/ClockModeEndpoint.cs"), /Route = "\/api\/chain\/clock-mode"/);
});

test("idempotent: the checks read the same files twice with the same result", () => {
  assert.equal(read("src/Alveara.Api/Program.cs"), read("src/Alveara.Api/Program.cs"));
});
