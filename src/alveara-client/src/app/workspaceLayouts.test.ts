import { describe, it, expect } from "vitest";
import fixture from "../test/defaultTabPermissions.json";
import { arrangeWorkspace, groupOfPath, layoutOrDefault, visibleWorkspaceTabs } from "./workspaceLayouts";
import type { WorkspaceTabLayout } from "./workspaceLayouts";

// ALV-N042: the Prescriptions group is one tab ("Write a prescription" retired).
// ALV-N027 (brief 5.2-5.4): the exact visible tabs for every default role x every layout, and that a layout only arranges the permission-filtered set.
const roles = fixture.roles as Record<string, string[]>;
const holder = (role: string) => (p: string) => roles[role].includes(p);
const shape = (layout: WorkspaceTabLayout, role: string) => arrangeWorkspace(layout, visibleWorkspaceTabs(holder(role))).map((g) => [g.label, g.tabs.map((t) => t.label)]);

const GROUPED: Record<string, [string, string[]][]> = {
  Admin: [["Patient", ["Details", "Household & guarantor", "Record history"]], ["Visits & Orders", ["Appointments", "Follow-ups", "Referrals & labs"]], ["Clinical", ["Safety", "Clinical notes", "Diagnoses", "Treatment plan"]], ["Tooth chart", ["Odontogram", "Periodontal"]], ["Prescriptions", ["Prescriptions"]], ["Documents & forms", ["Documents", "Forms"]], ["Billing", ["Billing"]]],
  Hygienist: [["Patient", ["Details", "Household & guarantor", "Record history"]], ["Visits & Orders", ["Appointments", "Follow-ups", "Referrals & labs"]], ["Clinical", ["Safety", "Clinical notes", "Diagnoses", "Treatment plan"]], ["Tooth chart", ["Odontogram", "Periodontal"]], ["Prescriptions", ["Prescriptions"]], ["Documents & forms", ["Documents", "Forms"]]],
  FrontDesk: [["Patient", ["Details", "Household & guarantor", "Record history"]], ["Visits & Orders", ["Appointments", "Follow-ups", "Referrals & labs"]], ["Documents & forms", ["Documents", "Forms"]], ["Billing", ["Billing"]]],
  Billing: [["Patient", ["Details", "Household & guarantor", "Record history"]], ["Documents & forms", ["Documents", "Forms"]], ["Billing", ["Billing"]]],
};
GROUPED.Dentist = GROUPED.Admin;
GROUPED.Assistant = GROUPED.Hygienist;
GROUPED.OfficeManager = GROUPED.FrontDesk;

describe("workspace layouts (D-07, 5.2-5.4)", () => {
  it.each(Object.keys(roles))("Grouped: %s sees exactly the frozen groups", (role) => {
    expect(shape("Grouped", role)).toEqual(GROUPED[role]);
  });

  it.each(Object.keys(roles))("All tabs: %s sees the same tabs, each at top level, in the same order", (role) => {
    const all = shape("AllTabs", role);
    expect(all.every(([, tabs]) => tabs.length === 1)).toBe(true);
    expect(all.map(([label]) => label)).toEqual(GROUPED[role].flatMap(([, tabs]) => tabs));
  });

  it.each(Object.keys(roles).flatMap((r) => (["Grouped", "AllTabs"] as const).map((l) => [r, l] as const)))("%s x %s arranges exactly the permission-filtered set", (role, layout) => {
    const filtered = visibleWorkspaceTabs(holder(role)).map((t) => t.id).sort();
    expect(arrangeWorkspace(layout, visibleWorkspaceTabs(holder(role))).flatMap((g) => g.tabs.map((t) => t.id)).sort()).toEqual(filtered);
  });

  it("a group with nothing visible disappears, and a missing or unknown layout means Grouped", () => {
    expect(arrangeWorkspace("Grouped", visibleWorkspaceTabs(() => false)).map((g) => g.label)).toEqual(["Patient"]);
    expect([layoutOrDefault(undefined), layoutOrDefault(null), layoutOrDefault("Columns"), layoutOrDefault("AllTabs")]).toEqual(["Grouped", "Grouped", "Grouped", "AllTabs"]);
  });

  it("every existing tab address belongs to exactly one group", () => {
    const groups = arrangeWorkspace("Grouped", visibleWorkspaceTabs(holder("Admin")));
    for (const path of ["", "household", "history", "appointments", "follow-ups", "external-cases", "safety", "clinical", "diagnoses", "treatment-plan", "odontogram", "periodontal", "prescriptions", "documents", "forms", "billing"])
      expect(groupOfPath(groups, path), path).toBeDefined();
  });

  it("ALV-N042: the Prescriptions group holds one tab, so no sub-tab row is drawn, and the retired composer tab belongs to no group", () => {
    for (const layout of ["Grouped", "AllTabs"] as const) {
      const groups = arrangeWorkspace(layout, visibleWorkspaceTabs(holder("Admin")));
      const rx = groups.find((g) => g.tabs.some((t) => t.id === "prescriptions"));
      expect(rx?.tabs.map((t) => t.label)).toEqual(layout === "Grouped" ? ["Prescriptions"] : rx?.tabs.map((t) => t.label));
      expect(groups.flatMap((g) => g.tabs).filter((t) => /prescri/i.test(t.label)).map((t) => t.label)).toEqual(["Prescriptions"]);
    }
    expect(groupOfPath(arrangeWorkspace("Grouped", visibleWorkspaceTabs(holder("Admin"))), "prescription-composer")).toBeUndefined();
  });
});
