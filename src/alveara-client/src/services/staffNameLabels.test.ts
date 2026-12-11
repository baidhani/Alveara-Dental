import { describe, expect, it } from "vitest";
import { distinguishStaffNames } from "./staffNameLabels";

/** ALV-N035 (D-N35-2, review R02 check 1): duplicate display names are told apart for display only; selection stays by id. */
describe("distinguishStaffNames", () => {
  it("shows a unique name alone", () => {
    const labels = distinguishStaffNames([{ id: "a", displayName: "Pat Lee" }, { id: "b", displayName: "Sam Roe" }]);
    expect([...labels.values()]).toEqual(["Pat Lee", "Sam Roe"]);
  });

  it("qualifies shared names by job title and username", () => {
    const labels = distinguishStaffNames([
      { id: "a", displayName: "Pat Lee", jobTitle: "Hygienist", username: "pat.lee" },
      { id: "b", displayName: "Pat Lee", jobTitle: "Dentist", username: "pat.lee2" },
    ]);
    expect(labels.get("a")).toBe("Pat Lee (Hygienist, pat.lee)");
    expect(labels.get("b")).toBe("Pat Lee (Dentist, pat.lee2)");
  });

  it("same name, same job title and no login: the id tail keeps the labels distinct", () => {
    const labels = distinguishStaffNames([
      { id: "11111111-0000-0000-0000-00000000aaaa", displayName: "Pat Lee", jobTitle: "Assistant" },
      { id: "22222222-0000-0000-0000-00000000bbbb", displayName: "Pat Lee", jobTitle: "Assistant" },
    ]);
    expect(labels.get("11111111-0000-0000-0000-00000000aaaa")).toBe("Pat Lee (Assistant, staff aaaa)");
    expect(labels.get("22222222-0000-0000-0000-00000000bbbb")).toBe("Pat Lee (Assistant, staff bbbb)");
    expect(new Set(labels.values()).size).toBe(2);
  });

  it("no job title and no login: the id tail alone", () => {
    const labels = distinguishStaffNames([{ id: "x-1234", displayName: "Pat Lee" }, { id: "y-5678", displayName: "Pat Lee" }]);
    expect(labels.get("x-1234")).toBe("Pat Lee (staff 1234)");
    expect(labels.get("y-5678")).toBe("Pat Lee (staff 5678)");
  });

  it("empty list gives an empty map", () => {
    expect(distinguishStaffNames([]).size).toBe(0);
  });

  it("matching four-character id endings: the tail grows to eight characters (review R01 item 2)", () => {
    const a = "11111111-0000-0000-0000-00001234aaaa", b = "22222222-0000-0000-0000-00005678aaaa";
    const labels = distinguishStaffNames([
      { id: a, displayName: "Pat Lee", jobTitle: "Assistant" },
      { id: b, displayName: "Pat Lee", jobTitle: "Assistant" },
    ]);
    expect(labels.get(a)).toBe("Pat Lee (Assistant, staff 1234aaaa)");
    expect(labels.get(b)).toBe("Pat Lee (Assistant, staff 5678aaaa)");
  });

  it("matching eight-character id endings: the whole id is shown (review R01 item 2)", () => {
    const a = "11111111-0000-0000-0000-0000bbbbaaaa", b = "22222222-0000-0000-0000-0000bbbbaaaa";
    const labels = distinguishStaffNames([{ id: a, displayName: "Pat Lee" }, { id: b, displayName: "Pat Lee" }]);
    expect(labels.get(a)).toBe("Pat Lee (staff 11111111000000000000" + "0000bbbbaaaa)");
    expect(labels.get(b)).toBe("Pat Lee (staff 22222222000000000000" + "0000bbbbaaaa)");
    expect(new Set(labels.values()).size).toBe(2);
  });

  it("a short tail is kept when it is already unique, and a unique name next to the group stays alone", () => {
    const labels = distinguishStaffNames([
      { id: "a-0001", displayName: "Pat Lee" }, { id: "b-0002", displayName: "Pat Lee" }, { id: "c-0001", displayName: "Sam Roe" },
    ]);
    expect([...labels.values()]).toEqual(["Pat Lee (staff 0001)", "Pat Lee (staff 0002)", "Sam Roe"]);
  });
});
