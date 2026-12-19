import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { AuthProvider } from "../contexts/AuthContext";
import { signedInSession } from "../test/signedInSession";
import { modulesFor } from "./moduleRegistry";
import fixture from "../test/defaultMenuPermissions.json";

/**
 * ALV-N027 S3-06 (F-022, F-031, F-159, O-G1b; chain row 1.07): the side menu each default role sees, table-driven against the default matrix.
 * The permissions come from `defaultMenuPermissions.json`, which DefaultMenuPermissionsFixtureTests proves equal to the server's default matrix. The EXPECTED menus below are
 * written by hand from that matrix - not computed from the registry, which would only repeat the code under test. A group with no visible entry is absent; System status shows for
 * the Admin role only; Component Showcase never appears in a production build (the test runs a development build, so it is excluded here and checked through `modulesFor(false)`).
 */

type Menu = [string | null, string[]][];
const SCHEDULE: [string, string[]] = ["Schedule", ["Calendar", "Visit board", "Schedule"]];
const MFA: [string, string[]] = ["My account", ["Multi-factor authentication"]];
const TOP: [null, string[]] = [null, ["Dashboard", "Patients"]];

const EXPECTED: Record<string, Menu> = {
  Admin: [
    TOP,
    ["Patient records", ["Register patient", "Duplicate patients", "Import a patient", "Export patient data"]],
    SCHEDULE,
    ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages", "Reports"]],
    ["Practice setup", ["Practice configuration", "Procedures & fees", "Billing settings", "Patient registration requirements", "Form templates", "Recall settings", "Outside parties", "Document settings"]],   // slice 4 (F-193): ManageBilling
    ["Administration", ["Security administration", "Permission matrix", "Audit log", "Notification history", "Data import", "Document storage", "Backup & recovery", "System status"]],
    MFA,
  ],
  Dentist: [TOP, SCHEDULE, ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages", "Reports"]], ["Practice setup", ["Procedures & fees"]], MFA],
  Hygienist: [TOP, SCHEDULE, ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages"]], MFA],
  Assistant: [TOP, SCHEDULE, ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages"]], MFA],
  FrontDesk: [TOP, ["Patient records", ["Register patient"]], SCHEDULE, ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages", "Reports"]], ["Practice setup", ["Procedures & fees"]], MFA],
  Billing: [TOP, ["Daily work", ["Messages", "Reports"]], ["Practice setup", ["Procedures & fees", "Billing settings"]], MFA],   // slice 4 (F-193): ManageBilling
  OfficeManager: [
    TOP,
    ["Patient records", ["Register patient", "Import a patient"]],
    SCHEDULE,
    ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages", "Reports"]],
    ["Practice setup", ["Practice configuration", "Procedures & fees", "Billing settings", "Patient registration requirements", "Form templates", "Recall settings", "Outside parties"]],   // slice 4 (F-193): ManageBilling
    ["Administration", ["Permission matrix", "Audit log", "Document storage", "Backup & recovery"]],
    MFA,
  ],
};

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const DEV_ONLY = "Component Showcase";

function renderShell(role: string, permissions: string[]) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) =>
    Promise.resolve(String(url).includes("/api/auth/permissions") ? json(signedInSession({ username: "u", role, permissions, userId: `u-${role}` })) : json({ status: "ok" }))));
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes><Route element={<AppShell />}><Route path="*" element={<div>Page</div>} /></Route></Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

/** The menu as rendered: the stand-alone links, then each group heading with its links (hidden groups' links included, so a collapsed group still counts). */
function renderedMenu(): Menu {
  const nav = screen.getByRole("navigation", { name: "Primary navigation" });
  const names = (el: Element) => [...el.querySelectorAll("a")].map((a) => a.textContent?.trim() ?? "").filter((n) => n !== DEV_ONLY);
  const top = [...nav.querySelectorAll("a")].filter((a) => !a.closest(".alv-shell__nav-group")).map((a) => a.textContent?.trim() ?? "");   // Dashboard sits in its row with the toggle (N039 R02)
  const groups: Menu = [...nav.querySelectorAll(".alv-shell__nav-group")]
    .map((g) => [g.querySelector("button")!.textContent!.replace(/^[▾▸]/, "").trim(), names(g)] as [string, string[]])
    .filter(([, links]) => links.length > 0); // in a development build Administration may hold only the Showcase
  return [[null, top], ...groups];
}

beforeEach(() => localStorage.clear());
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe("the side menu per default role (chain row 1.07)", () => {
  it("covers every default role in the fixture, and no other", () => {
    expect(Object.keys(fixture.roles).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(Object.keys(EXPECTED))("%s sees exactly the expected entries, in the expected groups", async (role) => {
    renderShell(role, (fixture.roles as Record<string, string[]>)[role]);
    await screen.findByRole("link", { name: "Dashboard" });
    expect(renderedMenu()).toEqual(EXPECTED[role]);
    const systemStatus = within(screen.getByRole("navigation", { name: "Primary navigation" })).queryByRole("link", { name: "System status", hidden: true });
    expect(systemStatus !== null).toBe(role === "Admin");
  });

  it("System status stays hidden from a non-administrator who holds every menu permission (the rule is by role)", async () => {
    renderShell("OfficeManager", fixture.permissions);
    await screen.findByRole("link", { name: "Dashboard" });
    expect(screen.queryByRole("link", { name: "System status", hidden: true })).toBeNull();
    expect(screen.getByRole("link", { name: "Security administration", hidden: true })).toBeInTheDocument();
  });

  it("a production build has no Component Showcase for any role", () => {
    expect(modulesFor(false).map((m) => m.label)).not.toContain(DEV_ONLY);
  });
});
