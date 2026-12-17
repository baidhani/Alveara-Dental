import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, within, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { AuthProvider } from "../contexts/AuthContext";
import { signedInSession } from "../test/signedInSession";
import { MENU_GROUPS, modulesFor } from "./moduleRegistry";
import { loadCollapsed, menuStorageKey } from "./menuGroups";

// ALV-N027 (D-05; owner 2026-11-27): the frozen menu order and groups, and the collapsible groups remembered per account in this browser.

const FROZEN: [string | null, string[]][] = [
  [null, ["Dashboard", "Patients"]],
  ["Patient records", ["Register patient", "Duplicate patients", "Import a patient", "Export patient data"]],
  ["Schedule", ["Calendar", "Visit board", "Schedule"]],
  ["Daily work", ["Work queue", "My follow-ups", "Referrals & labs", "Messages", "Reports"]],
  ["Practice setup", ["Practice configuration", "Procedures & fees", "Billing settings", "Patient registration requirements", "Form templates", "Recall settings", "Outside parties", "Document settings"]],   // slice 4: Billing settings (F-193)
  ["Administration", ["Security administration", "Permission matrix", "Audit log", "Notification history", "Data import", "Document storage", "Backup & recovery", "System status"]],
  ["My account", ["Multi-factor authentication"]],
];

describe("ALV-N027 slice 6 Part E (O-E7a): the sidebar brand is the product", () => {
  it("shows the product name DentalKeep and never reads the practice settings", async () => {
    renderShell("u1");
    await screen.findByRole("link", { name: "Dashboard" });
    expect(document.querySelector(".alv-shell__brand-text")?.firstChild?.textContent?.trim()).toBe("DentalKeep");
    expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).includes("/api/config/practice"))).toBe(false);
  });

  it("ALV-N027 (U-091): the compact brand mark reads DK, the product's initials, next to DentalKeep", async () => {
    renderShell("u1");
    await screen.findByRole("link", { name: "Dashboard" });
    const brand = document.querySelector(".alv-shell__brand");
    expect(brand?.querySelector(".alv-shell__brand-mark")?.textContent).toBe("DK");
    expect(brand?.querySelector(".alv-shell__brand-mark")?.nextElementSibling?.classList.contains("alv-shell__brand-text")).toBe(true);
    expect(within(brand as HTMLElement).queryByText("AD")).toBeNull();
  });
});

describe("the frozen menu (D-05)", () => {
  it("has exactly the approved entries, in order, in the approved groups (production build)", () => {
    const modules = modulesFor(false);
    const actual: [string | null, string[]][] = [[null, modules.filter((m) => !m.group).map((m) => m.label)]];
    for (const g of MENU_GROUPS) actual.push([g.label, modules.filter((m) => m.group === g.id).map((m) => m.label)]);
    expect(actual).toEqual(FROZEN);
  });
  it("keeps Component Showcase in a development build only", () => {
    expect(modulesFor(false).some((m) => m.label === "Component Showcase")).toBe(false);
    expect(modulesFor(true).some((m) => m.label === "Component Showcase")).toBe(true);
  });
});

const ALL = ["ViewPatientRecords", "RegisterPatients", "ViewSchedule", "ViewFollowUps", "ViewExternalCases", "ManagePracticeConfiguration", "ViewBilling", "ViewAuditLog", "ViewPermissionMatrix", "ManageUsers"];
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

function renderShell(userId: string | undefined, path = "/", permissions = ALL) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) =>
    Promise.resolve(String(url).includes("/api/auth/permissions")
      ? json({ ...signedInSession({ username: "user-a", role: "OfficeManager", permissions, sessionExpiresAtUtc: new Date(Date.now() + 1_800_000).toISOString() }), userId })
      : json({ status: "ok" }))));
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<div>Page</div>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const toggle = (name: string) => screen.findByRole("button", { name: new RegExp(`^.?${name}$`, "i") });
const items = (button: HTMLElement) => document.getElementById(button.getAttribute("aria-controls")!)!;

beforeEach(() => localStorage.clear());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

describe("collapsible menu groups (owner option A)", () => {
  it("shows every group open by default, with Dashboard and Patients above the groups and no heading of their own", async () => {
    renderShell("u1");
    const schedule = await toggle("Schedule");
    expect(schedule).toHaveAttribute("aria-expanded", "true");
    expect(items(schedule)).toBeVisible();
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    const firstLinks = within(nav).getAllByRole("link").slice(0, 2).map((a) => a.textContent);
    expect(firstLinks).toEqual(["Dashboard", "Patients"]);
  });

  it("collapses and expands by click and by keyboard; aria-expanded follows", async () => {
    renderShell("u1");
    const ue = userEvent.setup();
    const schedule = await toggle("Schedule");
    await ue.click(schedule);
    expect(schedule).toHaveAttribute("aria-expanded", "false");
    expect(items(schedule)).not.toBeVisible();
    schedule.focus();
    await ue.keyboard("{Enter}");
    expect(schedule).toHaveAttribute("aria-expanded", "true");
    await ue.keyboard(" ");
    expect(schedule).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the current page's group open whatever was saved, and it cannot be closed", async () => {
    localStorage.setItem(menuStorageKey("u1"), JSON.stringify(["schedule"]));
    renderShell("u1", "/calendar");
    const ue = userEvent.setup();
    const schedule = await toggle("Schedule");
    expect(schedule).toHaveAttribute("aria-expanded", "true");
    await ue.click(schedule);
    expect(schedule).toHaveAttribute("aria-expanded", "true");
  });

  it("survives a reload for the same account and is not applied to another account", async () => {
    const ue = userEvent.setup();
    renderShell("u1");
    await ue.click(await toggle("Daily work"));
    expect(JSON.parse(localStorage.getItem(menuStorageKey("u1"))!)).toEqual(["daily-work"]);
    cleanup();
    renderShell("u1");
    const again = await toggle("Daily work");
    await waitFor(() => expect(again).toHaveAttribute("aria-expanded", "false"));                     // applied once the account is known
    cleanup();
    renderShell("u2");
    expect(await toggle("Daily work")).toHaveAttribute("aria-expanded", "true");
  });

  it("falls back to every group open, and says so in the console, when storage cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("denied", "SecurityError"); });
    renderShell("u1");
    expect(await toggle("Schedule")).toHaveAttribute("aria-expanded", "true");
    // U-077: the shell mounts before sign-in (no user id, nothing read); the signed-in render shows the group, and the read that warns runs in the effect after it
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(loadCollapsed("u1").size).toBe(0);
  });

  it("does not show a group with no visible entry", async () => {
    renderShell("u1", "/", ["ViewPatientRecords"]);
    await screen.findByRole("link", { name: "Patients" });
    expect(screen.queryByRole("button", { name: /Schedule$/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Practice setup$/i })).toBeNull();
    expect(await toggle("Daily work")).toBeInTheDocument();                                           // Messages needs no permission
  });
});
