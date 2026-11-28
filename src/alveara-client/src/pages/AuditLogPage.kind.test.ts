import { describe, it, expect } from "vitest";
import { kindInWords } from "./AuditLogPage";

describe("ALV-N027 (U-029): what an audit row is about, in words", () => {
  it.each([[null, "Account"], [undefined, "Account"], ["UserAccount", "User account"], ["StaffProfile", "Staff profile"], ["BillingAccount", "Billing account"], ["Patient", "Patient"]])(
    "%s reads %s", (kind, words) => expect(kindInWords(kind as string | null | undefined)).toBe(words));
});
