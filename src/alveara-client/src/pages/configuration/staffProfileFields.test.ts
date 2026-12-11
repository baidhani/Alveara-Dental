import { describe, expect, it } from "vitest";
import { staffDetailsInput, staffProfileFields, staffProfileValues, toCompleteText } from "./staffProfileFields";
import type { StaffRecord } from "../../services/configApi";

/** ALV-N035 (D-N35-5): the private group is shown only with Manage users, and an ordinary edit never sends (so never clears) it. */
const record = (over: Partial<StaffRecord> = {}): StaffRecord => ({
  id: "s1", displayName: "Pat Lee", firstName: "Pat", middleInitial: null, lastName: "Lee", jobTitle: "Hygienist", userAccountId: null, isActive: true,
  rowVersion: "AA==", displayNameKept: false, profileComplete: true, missingFields: [], hasPhoto: false,
  private: { phone: "555-010-1000", email: null, dateOfBirth: null, emergencyContactName: null, emergencyContactRelationship: null, emergencyContactPhone: null },
  ...over,
} as StaffRecord);

describe("staffProfileFields", () => {
  it("leaves the private fields out without Manage users", () => {
    expect(staffProfileFields(false).map((f) => f.name)).not.toContain("phone");
    expect(staffProfileFields(true).map((f) => f.name)).toEqual(expect.arrayContaining(["phone", "email", "dateOfBirth", "emergencyContactPhone"]));
  });
});

describe("staffDetailsInput", () => {
  it("an edit of the names alone sends no private group", () => {
    const initial = staffProfileValues(record());
    expect(staffDetailsInput({ ...initial, jobTitle: "Lead hygienist" }, initial, true).private).toBeUndefined();
  });

  it("a changed private field sends the whole group when allowed", () => {
    const initial = staffProfileValues(record());
    expect(staffDetailsInput({ ...initial, email: "pat@example.test" }, initial, true).private)
      .toEqual({ phone: "555-010-1000", email: "pat@example.test", dateOfBirth: null, emergencyContact: null });
  });

  it("never sends the private group without permission, even if values differ", () => {
    const initial = staffProfileValues(record({ private: undefined }));
    expect(staffDetailsInput({ ...initial, phone: "555-010-9999" }, initial, false).private).toBeUndefined();
  });
});

describe("toCompleteText", () => {
  it("names the missing required fields", () => {
    expect(toCompleteText(record({ missingFields: ["firstName", "phone"] }))).toBe("To complete: first name, phone");
    expect(toCompleteText(record())).toBeNull();
  });
});
