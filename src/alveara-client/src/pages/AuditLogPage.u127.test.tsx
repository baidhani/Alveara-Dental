import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AuditLogPage } from "./AuditLogPage";
import { AUDIT_CODE_WORDS, auditDetailsInWords } from "./auditCodeWords";

// U-127 (ALV-N028 preflight, owner ruling 2026-12-13, Option A): known refusal codes in stored audit details are shown in plain words; the record itself is unchanged.
const entry = (details: string, reason: string | null = null) => ({
  id: crypto.randomUUID(), eventType: "AppointmentRejected", targetUserAccountId: "22222222-2222-2222-2222-222222222222",
  performedByUserAccountId: null, details, timestampUtc: "2026-01-15T15:00:00Z", entityType: "Appointment", reason, correlationId: null,
});

afterEach(() => vi.unstubAllGlobals());

describe("auditDetailsInWords (U-127)", () => {
  it("replaces each known code, keeps the rest of the stored text exactly", () => {
    expect(auditDetailsInWords("Appointment refused: provider_double_booked.")).toBe("Appointment refused: the provider already has an appointment then.");
    expect(auditDetailsInWords("Appointment refused: provider_unavailable (blocked_time).")).toBe("Appointment refused: the provider is not available then (the provider has blocked that time).");
    expect(auditDetailsInWords("Patient import file not imported: 2 problem(s) (duplicate_patient, file_empty); export 0f3a.")).toBe(
      "Patient import file not imported: 2 problem(s) (a patient with the same name and date of birth is already registered, the file is empty); export 0f3a.");
  });

  it("leaves unknown codes, ids, typed words and partial matches as stored", () => {
    for (const s of ["Role changed from Assistant to Hygienist.", "Code: some_unknown_code.", "file provider_double_booked_x and xprovider_double_booked", "IMG_XRAY moved", "id 3f2a_bc"])
      expect(auditDetailsInWords(s)).toBe(s);
    expect(auditDetailsInWords(null)).toBe("");
  });

  it("every word list entry is a real sentence fragment, never another code", () => {
    for (const [code, words] of Object.entries(AUDIT_CODE_WORDS)) {
      expect(code).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/);
      expect(words).not.toMatch(/_/);
    }
  });
});

describe("AuditLogPage shows refusal codes in words (U-127)", () => {
  it("negative control: the stored code never reaches the screen and the record is not changed", async () => {
    const stored = "Appointment refused: provider_double_booked.";
    const body = [entry(stored)];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } })));
    render(<AuditLogPage />);
    await waitFor(() => expect(screen.getByText(/the provider already has an appointment then/)).toBeInTheDocument());
    expect(document.body.textContent).not.toMatch(/provider_double_booked/);
    expect(body[0].details).toBe(stored);                         // the record handed to the page is not changed
  });
});
