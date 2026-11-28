import { describe, it, expect } from "vitest";
import { showsPatientBar } from "./patientBarRoutes";

describe("where the patient bar shows (ALV-N027, F-034, F-035; N27-6)", () => {
  it.each(["/admin/users", "/admin/configuration", "/admin/permissions", "/reports", "/reports/production", "/system-status", "/settings/mfa", "/patients/register"])(
    "is hidden on %s", (path) => expect(showsPatientBar(path)).toBe(false));
  it.each(["/", "/patients", "/patients/abc", "/patients/abc/billing", "/calendar", "/flow", "/work-queue", "/messages", "/administrator-notes"])(
    "shows on %s", (path) => expect(showsPatientBar(path)).toBe(true));
});
