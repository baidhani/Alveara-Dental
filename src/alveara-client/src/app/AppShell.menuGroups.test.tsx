import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, within, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { AuthProvider } from "../contexts/AuthContext";
import { signedInSession } from "../test/signedInSession";
import { MENU_GROUPS, modulesFor } from "./moduleRegistry";

// ALV-N027 (D-05; owner 2026-11-27): the frozen menu order and groups. ALV-N039 review addendum R02: the groups' open state is temporary.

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
            <Route path="*" element={<div>Page <Link to="/calendar">go to calendar</Link> <Link to="/work-queue">go to work queue</Link></div>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const toggle = (name: string) => screen.findByRole("button", { name: new RegExp(`^.?${name}$`, "i") });
const toggleAll = () => screen.findByRole("button", { name: /^(Collapse|Expand) all groups$/ });
const groupButtons = () => [...document.querySelectorAll<HTMLButtonElement>(".alv-shell__nav-group-toggle")];
const items = (button: HTMLElement) => document.getElementById(button.getAttribute("aria-controls")!)!;

beforeEach(() => localStorage.clear());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

const expanded = () => groupButtons().filter((b) => b.getAttribute("aria-expanded") === "true").map((b) => b.textContent!.replace(/^[▾▸]/, "").trim());
const marker = () => document.querySelector(".alv-shell__nav-group-marker svg");

describe("collapsible menu groups (ALV-N039 addendum R02: temporary state)", () => {
  it("a standalone destination (Dashboard) starts with every group closed; Dashboard and Patients stay visible above the groups", async () => {
    renderShell("u1");
    const schedule = await toggle("Schedule");
    expect(schedule).toHaveAttribute("aria-expanded", "false");
    expect(items(schedule)).not.toBeVisible();
    expect(expanded()).toEqual([]);
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    const firstLinks = within(nav).getAllByRole("link").slice(0, 2).map((a) => a.textContent);
    expect(firstLinks).toEqual(["Dashboard", "Patients"]);
    expect(screen.getByRole("link", { name: "Patients" })).toBeVisible();
  });

  it("a grouped destination opens only its own group (reload or direct link)", async () => {
    renderShell("u1", "/calendar");
    await waitFor(() => expect(expanded()).toEqual(["Schedule"]));
  });

  it("collapses and expands by click and by keyboard; aria-expanded follows", async () => {
    renderShell("u1");
    const ue = userEvent.setup();
    const schedule = await toggle("Schedule");
    await ue.click(schedule);
    expect(schedule).toHaveAttribute("aria-expanded", "true");
    expect(items(schedule)).toBeVisible();
    schedule.focus();
    await ue.keyboard("{Enter}");
    expect(schedule).toHaveAttribute("aria-expanded", "false");
    await ue.keyboard(" ");
    expect(schedule).toHaveAttribute("aria-expanded", "true");
  });

  it("navigation resets the menu: every group closes except the destination's, whatever was toggled before", async () => {
    renderShell("u1", "/");
    const ue = userEvent.setup();
    await ue.click(await toggle("Daily work"));
    await ue.click(await toggle("Practice setup"));
    expect(expanded()).toEqual(["Daily work", "Practice setup"]);
    await ue.click(screen.getByRole("link", { name: "go to calendar" }));
    await waitFor(() => expect(expanded()).toEqual(["Schedule"]));
    await ue.click(screen.getByRole("link", { name: "go to work queue" }));
    await waitFor(() => expect(expanded()).toEqual(["Daily work"]));
  });

  it("toggles last while the person stays on the page: a re-render without navigation keeps them", async () => {
    renderShell("u1", "/calendar");
    const ue = userEvent.setup();
    await waitFor(() => expect(expanded()).toEqual(["Schedule"]));
    await ue.click(await toggle("Daily work"));
    await ue.click(await toggle("Schedule"));
    expect(expanded()).toEqual(["Daily work"]);
    await ue.click(screen.getByRole("button", { name: "☀ Light" }));                                 // an unrelated state change re-renders the shell
    expect(expanded()).toEqual(["Daily work"]);
  });

  it("reads and writes no sidebar preference in storage, and ignores one saved by an older build", async () => {
    localStorage.setItem("alveara-menu-collapsed:u1", JSON.stringify([]));                            // the Phase A / D-05 key: every group open
    const getItem = vi.spyOn(Storage.prototype, "getItem");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    renderShell("u1");
    const ue = userEvent.setup();
    await ue.click(await toggle("Schedule"));
    await ue.click(await toggleAll());
    expect(getItem.mock.calls.some(([k]) => String(k).startsWith("alveara-menu-collapsed"))).toBe(false);
    expect(setItem.mock.calls.some(([k]) => String(k).startsWith("alveara-menu-collapsed"))).toBe(false);
    cleanup();
    renderShell("u1");
    await screen.findByRole("link", { name: "Dashboard" });
    expect(expanded()).toEqual([]);                                                                    // a reload starts closed again
  });

  it("a closed group holding the current page shows a location marker described as Contains current page; its name is unchanged", async () => {
    renderShell("u1", "/calendar");
    const ue = userEvent.setup();
    const schedule = await toggle("Schedule");
    await waitFor(() => expect(schedule).toHaveAttribute("aria-expanded", "true"));
    expect(marker()).toBeNull();
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");  // the open group: aria-current on the page link
    await ue.click(schedule);
    expect(schedule).toHaveAttribute("aria-expanded", "false");
    expect(schedule.querySelector(".alv-shell__nav-group-marker svg")).not.toBeNull();             // inside the heading, at its trailing slot
    expect(schedule.lastElementChild).toHaveClass("alv-shell__nav-group-marker");
    expect(schedule).toHaveAccessibleName("Schedule");
    expect(schedule).toHaveAccessibleDescription("Contains current page");
    expect(screen.queryByText("Current page", { selector: ".alv-shell__nav-group-current" })).toBeNull();   // the Phase A text pill is gone
    await ue.click(schedule);
    expect(marker()).toBeNull();
    expect(schedule).not.toHaveAttribute("aria-describedby");
  });

  it("every group heading reserves the same fixed marker slot, so the marker never changes a heading's layout", async () => {
    renderShell("u1", "/calendar");
    await toggle("Schedule");
    for (const b of groupButtons()) expect(b.querySelector(".alv-shell__nav-group-marker")).not.toBeNull();
  });

  it("a closed group without the current page shows no marker", async () => {
    renderShell("u1", "/calendar");
    await toggle("Schedule");
    expect(marker()).toBeNull();
    expect(await toggle("Daily work")).not.toHaveAttribute("aria-describedby");
  });

  it("does not show a group with no visible entry", async () => {
    renderShell("u1", "/", ["ViewPatientRecords"]);
    await screen.findByRole("link", { name: "Patients" });
    expect(screen.queryByRole("button", { name: /Schedule$/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Practice setup$/i })).toBeNull();
    expect(await toggle("Daily work")).toBeInTheDocument();                                           // Messages needs no permission
  });
});

describe("ALV-N039 addendum R02: the expand/collapse-all toggle on the Dashboard row", () => {
  it("sits on the Dashboard row, right of the Dashboard link, as a separate icon-only control with a matching tooltip; no row above Dashboard", async () => {
    renderShell("u1", "/calendar");
    const all = await toggleAll();
    const nav = screen.getByRole("navigation", { name: "Primary navigation" });
    const row = nav.firstElementChild as HTMLElement;
    expect(row).toHaveClass("alv-shell__nav-row");
    const dashboard = within(row).getByRole("link", { name: "Dashboard" });
    expect([...row.children]).toEqual([dashboard, all]);                                              // link left, button right, siblings
    expect(dashboard).not.toContainElement(all);
    expect(all).toHaveAccessibleName("Collapse all groups");
    expect(all).toHaveAttribute("title", "Collapse all groups");
    expect(all.textContent?.trim()).toMatch(/^[^A-Za-z]+$/);                                           // icon only
    expect(document.querySelector(".alv-shell__nav-tools")).toBeNull();
  });

  it("Dashboard and the toggle are two keyboard stops, in that order", async () => {
    renderShell("u1");
    const ue = userEvent.setup();
    const all = await toggleAll();
    screen.getByRole("link", { name: "Dashboard" }).focus();
    await ue.tab();
    expect(all).toHaveFocus();
  });

  it("collapses every visible group from a mixed state, the current page's group included, then expands them all; focus stays on it", async () => {
    renderShell("u1", "/calendar");
    const ue = userEvent.setup();
    await waitFor(() => expect(expanded()).toEqual(["Schedule"]));
    await ue.click(await toggle("Daily work"));                                                        // mixed: two open, the rest closed
    const all = await toggleAll();
    expect(all).toHaveAccessibleName("Collapse all groups");
    all.focus();
    await ue.keyboard("{Enter}");
    expect(expanded()).toEqual([]);
    expect(all).toHaveFocus();
    expect(all).toHaveAccessibleName("Expand all groups");
    expect(all).toHaveAttribute("title", "Expand all groups");
    expect(marker()).not.toBeNull();                                                                   // Schedule holds /calendar
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Patients" })).toBeVisible();
    await ue.keyboard(" ");
    expect(groupButtons().every((b) => b.getAttribute("aria-expanded") === "true")).toBe(true);
    expect(all).toHaveFocus();
    expect(all).toHaveAccessibleName("Collapse all groups");
  });

  it("from fully collapsed (a standalone page) it reads Expand and opens every group", async () => {
    renderShell("u1");
    const ue = userEvent.setup();
    const all = await toggleAll();
    expect(all).toHaveAccessibleName("Expand all groups");
    await ue.click(all);
    expect(groupButtons().every((b) => b.getAttribute("aria-expanded") === "true")).toBe(true);
    expect(all).toHaveAccessibleName("Collapse all groups");
    await ue.click(await toggle("Schedule"));
    expect(all).toHaveAccessibleName("Collapse all groups");                                          // any one open: Collapse
  });

  it("acts on the visible groups only (permission filtering)", async () => {
    renderShell("u1", "/", ["ViewPatientRecords"]);                                                   // Schedule and Practice setup are not visible
    const ue = userEvent.setup();
    await ue.click(await toggleAll());
    expect(groupButtons().every((b) => b.getAttribute("aria-expanded") === "true")).toBe(true);
    expect(expanded()).toEqual(expect.arrayContaining(["Daily work", "My account"]));                // (a development build adds Administration: Showcase)
    expect(expanded()).not.toEqual(expect.arrayContaining(["Schedule"]));
    expect(expanded()).not.toEqual(expect.arrayContaining(["Practice setup"]));
    expect(screen.queryByRole("button", { name: /^.?Schedule$/ })).toBeNull();
  });
});
