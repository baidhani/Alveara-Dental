import { describe, expect, it } from "vitest";
import { reviewRows } from "./mergeReviewRows";
import type { MergePreview, PatientBrief } from "../../services/patientMergesApi";

// ALV-N027 slice 6 Part D (U-027): the rows of the one review table, from the review response only (owner D3 option (a)).
const brief = (over: Partial<PatientBrief> = {}) => ({
  id: "a", firstName: "Ann", middleName: null, lastName: "Lee", dateOfBirth: "1985-03-09", phone: "(555) 010-0001", email: null, city: "Austin", state: "TX", isActive: true,
  createdAtUtc: "2026-01-01T10:00:00Z", householdId: null, ...over,
}) as PatientBrief;
const preview = (over: Partial<MergePreview> = {}) => ({
  source: brief({ id: "b", firstName: "Anne" }), survivor: brief(), conflicts: [], autoFills: [], moves: [], leftBehind: [], blockers: [], canMerge: true,
  sourceRowVersion: "VS", survivorRowVersion: "VV", identityConflicts: [], ...over,
}) as MergePreview;
const kinds = (p: MergePreview) => reviewRows(p).map((r) => `${r.label}:${r.kind}`);

describe("reviewRows", () => {
  it("boundary: no differences gives the six comparison rows, name and date of birth fixed", () => {
    expect(kinds(preview())).toEqual(["Name:fixed", "Date of birth:fixed", "Phone:same", "Email:same", "City:same", "Status:same"]);
    expect(reviewRows(preview())[3]).toMatchObject({ source: "None", survivor: "None" });
  });

  it("turns differing and filled fields into choice and filled rows, splits City and State when either differs, and appends the other fields in the server's order", () => {
    const rows = reviewRows(preview({
      conflicts: [{ field: "PostalCode", survivorValue: "78701", sourceValue: "78702" }, { field: "Phone", survivorValue: "1", sourceValue: "2" }, { field: "City", survivorValue: "Austin", sourceValue: null }],
      autoFills: [{ field: "AddressLine1", sourceValue: "9 Oak Ave" }, { field: "MiddleName", sourceValue: "Jo" }],
    }));
    expect(rows.map((r) => `${r.label}:${r.kind}`)).toEqual([
      "Name:fixed", "Date of birth:fixed", "Phone:choice", "Email:same", "City:choice", "State:same", "Status:same", "Middle name:filled", "Address line 1:filled", "Postal code:choice",
    ]);
    expect(rows.find((r) => r.key === "City")).toMatchObject({ source: "None", survivor: "Austin" });
    expect(rows.find((r) => r.key === "AddressLine1")).toMatchObject({ source: "9 Oak Ave", survivor: "None" });
  });

  it("a field the screen does not know still gets a row under its own name, last", () => {
    expect(kinds(preview({ conflicts: [{ field: "Nickname", survivorValue: "A", sourceValue: "B" }] })).at(-1)).toBe("Nickname:choice");
  });
});
