import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { AUDIT_CODE_CATALOGUE } from "./auditCodeCatalogue.generated";
import { AUDIT_CODE_WORDS, auditCodeInWords, auditDetailsInWords } from "./auditCodeWords";

// U-127 completion (ALV-N028 preflight G9, owner approval 2026-12-13): every system-generated code that can reach an audit record is shown in words.
const API = resolve(__dirname, "../../../Alveara.Api/Architecture");
const sources = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const full = join(dir, n);
  return statSync(full).isDirectory() ? sources(full) : n.endsWith(".cs") ? [readFileSync(full, "utf8")] : [];
});
const ALL = sources(API).join("\n");
const SNAKE = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;
const CATALOGUE = new Set(AUDIT_CODE_CATALOGUE);

/** Codes of the families whose refusals are written into audit details, read from the server source (not from the word table). */
function auditFamilies(): Record<string, string[]> {
  const scheduling = [...ALL.matchAll(/(?:SchedulingException|BlockedTimeRefusedException)\("([a-z0-9_]+)"/g)].map((m) => m[1]);
  const ownerGuard = readFileSync(join(API, "Identity/PracticeOwnerGuard.cs"), "utf8");
  const account = [
    ...[...ownerGuard.matchAll(/const string \w+ = "([a-z0-9_]+)"/g)].map((m) => m[1]),
    ...[...ALL.matchAll(/RecordRefusalAsync\([^;]*"([a-z0-9_]+)"/g)].map((m) => m[1]),
    ...[...ALL.matchAll(/(?:TargetExceedsActor|TargetIsAdmin|LastAdmin|SelfDisable|SelfMfaReset|AccountTargetNotAllowed|ActorMfaRequired|NotPracticeOwner|RequiresDeploymentAdministrator)\s*=\s*"([a-z0-9_]+)"/g)].map((m) => m[1]),
  ];
  const notif = readFileSync(join(API, "Notifications/NotificationAdminService.cs"), "utf8");
  const breakGlass = [...notif.matchAll(/refusal = "([a-z0-9_]+)"|refused: ([a-z0-9_]+)\./g)].map((m) => m[1] ?? m[2]);
  return { scheduling, account, breakGlass };
}

describe("U-127 audit code coverage", () => {
  it("the catalogue is large and includes every audit family code", () => {
    expect(AUDIT_CODE_CATALOGUE.length).toBeGreaterThan(500);
    for (const [family, codes] of Object.entries(auditFamilies())) {
      expect(codes.length, family).toBeGreaterThan(0);
      for (const c of codes) expect(CATALOGUE.has(c), `${family}: ${c}`).toBe(true);
    }
  });

  it("every code of a family that writes audit records has a written entry (not only the fallback)", () => {
    const missing = Object.entries(auditFamilies()).flatMap(([f, codes]) => codes.filter((c) => !AUDIT_CODE_WORDS[c] && auditCodeInWords(c) === c.replace(/_/g, " ")).map((c) => `${f}:${c}`));
    expect([...new Set(missing)]).toEqual([]);
  });

  it("no catalogue code is ever shown raw, alone or inside stored details", () => {
    for (const code of AUDIT_CODE_CATALOGUE) {
      const words = auditCodeInWords(code);
      expect(words, code).not.toMatch(/_/);
      const shown = auditDetailsInWords(`Something refused: ${code} (${code}).`);
      for (const t of shown.match(/[a-z][a-z0-9]*(?:_[a-z0-9]+)+/g) ?? []) expect(CATALOGUE.has(t), `${code} left ${t}`).toBe(false);
    }
  });

  it("written entries are only for real system codes and read as words", () => {
    for (const [code, words] of Object.entries(AUDIT_CODE_WORDS)) {
      expect(code).toMatch(SNAKE);
      expect(CATALOGUE.has(code), code).toBe(true);
      expect(words).not.toMatch(/_/);
    }
  });

  it("user-entered text and non-code tokens are preserved exactly", () => {
    for (const s of ["Moved because the patient asked; see note my_own_note.", "Reason: Patient running late", "IMG_XRAY_001 imported", "File scan_2026_01.pdf", "Notes: reason_required_extra"])
      expect(auditDetailsInWords(s)).toBe(s);
  });

  it("the stored string is not changed by showing it", () => {
    const stored = "Appointment refused: reason_required.";
    const copy = stored.slice();
    expect(auditDetailsInWords(stored)).toBe("Appointment refused: a reason is required.");
    expect(stored).toBe(copy);
  });
});
