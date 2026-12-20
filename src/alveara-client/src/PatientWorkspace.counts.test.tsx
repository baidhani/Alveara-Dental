import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakePatientServer, json, makePatient } from "./test/fakePatientServer";
import { countDescription, countPillText, permittedCountKinds, useWorkspaceCounts } from "./app/workspaceCounts";

// ALV-N039 Phase B (brief R03; count rules R02 section 2): counts on the workspace's destination tabs, through the real <App />.
const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
type FollowUpAnswer = { count: number; more?: boolean } | "fail";

class Server extends FakePatientServer {
  followUps: Record<string, FollowUpAnswer> = {};
  drafts: Record<string, number | "fail"> = {};
  countCalls: string[] = [];
  /** Open follow-up tasks served in the list, per patient (the count itself comes from `followUps`). */
  tasks: Record<string, Record<string, unknown>[]> = {};
  private holds = new Map<string, Promise<void>>();
  private heldUntilRelease = new Map<string, Promise<void>>();
  holdCount(path: string): () => void {
    let release!: () => void;
    this.holds.set(path, new Promise<void>((r) => (release = r)));
    return release;
  }
  /** Holds EVERY request to this path (the panel's list and the count share one) until released. */
  holdAll(path: string): () => void {
    let release!: () => void;
    this.heldUntilRelease.set(path, new Promise<void>((r) => (release = () => { this.heldUntilRelease.delete(path); r(); })));
    return release;
  }
  protected async handleExtra(path: string, method: string, _h: Record<string, string>, body: Record<string, unknown> | null, url: URL): Promise<Response | null> {
    if (path === "/api/auth/preferences/workspace-tab-layout" && method === "PUT") return json(200, { workspaceTabLayout: body?.layout });
    const done = /^\/api\/follow-ups\/([^/]+)\/complete$/.exec(path);
    if (done && method === "POST") {
      const gate = this.holds.get(path);
      if (gate) { this.holds.delete(path); await gate; }
      return json(200, { task: { ...task(done[1], A), status: "Completed" }, replayed: false, recallTaskId: null });
    }
    const fu = /^\/api\/patients\/([^/]+)\/follow-ups$/.exec(path);
    const rx = /^\/api\/patients\/([^/]+)\/prescription-drafts$/.exec(path);
    if (method !== "GET" || (!fu && !rx)) return null;
    this.countCalls.push(`${path}${url.search}`);
    const gate = this.holds.get(path);
    if (gate) { this.holds.delete(path); await gate; }
    const all = this.heldUntilRelease.get(path);
    if (all) await all;
    if (fu) {
      const a = this.followUps[fu[1]] ?? { count: 0 };
      if (a === "fail") return json(500, { error: "unexpected" });
      return json(200, { items: this.tasks[fu[1]] ?? [], count: a.count, more: a.more ?? false });
    }
    const d = this.drafts[rx![1]] ?? 0;
    if (d === "fail") return json(500, { error: "unexpected" });
    return json(200, { patientId: rx![1], drafts: Array.from({ length: d }, (_, i) => ({ id: `d${i}`, status: "Draft", medication: `Med ${i}` })) });
  }
}

const task = (id: string, patientId: string) => ({
  id, patientId, title: `Task ${id}`, note: null, dueAtUtc: "2030-01-20T15:00:00Z", status: "Open", overdue: false, assigneeUserId: null, assigneeName: null, recallIntervalDays: null,
  recallOfTaskId: null, recallTaskId: null, createdByUserId: null, createdAtUtc: "2030-01-01T00:00:00Z", closedAtUtc: null, closedByUserId: null, closureNote: null, rowVersion: "AAEC",
  priority: "Normal", kind: "Manual", appointmentId: null, sourcePlanItemId: null, closedBySystem: false,
});

let server: Server;
const BASE = ["ViewPatientRecords", "ViewSchedule", "ViewFollowUps", "ViewExternalCases", "ViewClinicalDocumentation", "ViewDocuments", "ViewSignedForms", "ViewBilling"];
const PRESCRIBER = [...BASE, "ViewPrescriptions", "ManagePrescriptions"];

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}
const topRow = () => screen.getByRole("tablist", { name: "Patient workspace sections" });
const subRow = (group: string) => screen.getByRole("tablist", { name: `${group} sections` });
const pillOf = (tab: HTMLElement) => tab.querySelector(".alv-tab-count");

beforeEach(() => {
  server = new Server();
  server.permissions = PRESCRIBER;
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.add(makePatient({ id: B, firstName: "Bo", lastName: "Hale" }));
  server.install();
  sessionStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe("the count rules", () => {
  it("shows 200+ only when the source reports more, and describes each count in words", () => {
    expect(countPillText({ value: 3, more: false })).toBe("3");
    expect(countPillText({ value: 200, more: true })).toBe("200+");
    expect(countDescription("follow-ups", { value: 1, more: false })).toBe("1 open follow-up");
    expect(countDescription("follow-ups", { value: 3, more: false })).toBe("3 open follow-ups");
    expect(countDescription("follow-ups", { value: 200, more: true })).toBe("more than 200 open follow-ups");
    expect(countDescription("prescriptions", { value: 1, more: false })).toBe("1 open prescription draft");
    expect(countDescription("prescriptions", { value: 12, more: false })).toBe("12 open prescription drafts");
  });

  it("asks for the drafts count only with both ViewPrescriptions and ManagePrescriptions (effective permissions)", () => {
    const has = (list: string[]) => (p: string) => list.includes(p);
    expect(permittedCountKinds(has(PRESCRIBER))).toEqual(["follow-ups", "prescriptions"]);
    expect(permittedCountKinds(has([...BASE, "ViewPrescriptions"]))).toEqual(["follow-ups"]);
    expect(permittedCountKinds(has(["ManagePrescriptions"]))).toEqual([]);
  });
});

describe("Grouped: counts on destination tabs only", () => {
  it("puts Follow-ups on its sub-tab and Prescriptions on its single-destination tab, keeps names as labels, and gives groups no totals", async () => {
    server.followUps[A] = { count: 3 };
    server.drafts[A] = 1;
    open(`/patients/${A}/follow-ups`);
    const followUps = await waitFor(() => within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }));
    await waitFor(() => expect(followUps).toHaveAccessibleDescription("3 open follow-ups"));
    expect(pillOf(followUps)).toHaveTextContent("3");
    expect(pillOf(followUps)).toHaveAttribute("aria-hidden", "true");
    const rx = within(topRow()).getByRole("tab", { name: "Prescriptions" });
    await waitFor(() => expect(rx).toHaveAccessibleDescription("1 open prescription draft"));
    expect(pillOf(rx)).toHaveTextContent("1");
    for (const g of within(topRow()).getAllByRole("tab").filter((t) => t !== rx)) {
      expect(pillOf(g)).toBeNull();
      expect(g).not.toHaveAttribute("aria-describedby");
    }
    expect(server.countCalls).toEqual(expect.arrayContaining([`/api/patients/${A}/follow-ups?status=open`, `/api/patients/${A}/prescription-drafts`]));
  });

  it("shows 200+ when the endpoint reports more results", async () => {
    server.followUps[A] = { count: 200, more: true };
    open(`/patients/${A}/follow-ups`);
    const followUps = await waitFor(() => within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }));
    await waitFor(() => expect(pillOf(followUps)).toHaveTextContent("200+"));
    expect(followUps).toHaveAccessibleDescription("more than 200 open follow-ups");
  });

  it("shows the plain label at zero and after a failed load", async () => {
    server.followUps[A] = { count: 0 };
    server.drafts[A] = "fail";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    open(`/patients/${A}/follow-ups`);
    await waitFor(() => expect(warn).toHaveBeenCalledWith("Loading the workspace prescriptions count failed", expect.anything()));
    const followUps = within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" });
    expect(pillOf(followUps)).toBeNull();
    expect(followUps).not.toHaveAttribute("aria-describedby");
    expect(pillOf(within(topRow()).getByRole("tab", { name: "Prescriptions" }))).toBeNull();
    warn.mockRestore();
  });

  it("shows the plain label while loading", async () => {
    server.followUps[A] = { count: 4 };
    const release = server.holdCount(`/api/patients/${A}/follow-ups`);
    open(`/patients/${A}/follow-ups`);
    const followUps = await waitFor(() => within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }));
    await waitFor(() => expect(server.countCalls).toContain(`/api/patients/${A}/follow-ups?status=open`));
    expect(pillOf(followUps)).toBeNull();
    await act(async () => release());
    await waitFor(() => expect(pillOf(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }))).toHaveTextContent("4"));
  });

  it("makes no draft-count request for a view-only account, and no follow-up request without ViewFollowUps", async () => {
    server.permissions = [...BASE.filter((p) => p !== "ViewFollowUps"), "ViewPrescriptions"];
    server.drafts[A] = 2;
    server.followUps[A] = { count: 2 };
    open(`/patients/${A}`);                                                                       // Details: no panel of its own asks for drafts or follow-ups
    const rx = await waitFor(() => within(topRow()).getByRole("tab", { name: "Prescriptions" }));
    await new Promise((r) => setTimeout(r, 50));
    expect(pillOf(rx)).toBeNull();
    expect(server.countCalls).toEqual([]);
  });
});

describe("All tabs", () => {
  it("puts each count on its own tab", async () => {
    server.sessionLayout = "AllTabs";
    server.followUps[A] = { count: 12 };
    server.drafts[A] = 1;
    open(`/patients/${A}`);
    const top = await waitFor(() => topRow());
    await waitFor(() => expect(within(top).getByRole("tab", { name: "Follow-ups" })).toHaveAccessibleDescription("12 open follow-ups"));
    expect(pillOf(within(top).getByRole("tab", { name: "Follow-ups" }))).toHaveTextContent("12");
    expect(within(top).getByRole("tab", { name: "Prescriptions" })).toHaveAccessibleDescription("1 open prescription draft");
    expect(top.querySelectorAll(".alv-tab-count")).toHaveLength(2);
    expect(screen.getAllByRole("tablist", { name: /sections$/ })).toEqual([top]);                   // one level: no sub-tab row
  });
});

describe("a patient switch", () => {
  it("clears the previous patient's counts at once and ignores a late answer for that patient", async () => {
    server.followUps[A] = { count: 7 };
    server.followUps[B] = { count: 2 };
    server.drafts[A] = 0;
    server.drafts[B] = 0;
    const releaseA = server.holdCount(`/api/patients/${A}/follow-ups`);
    open(`/patients/${A}/follow-ups`);
    await waitFor(() => expect(server.countCalls).toContain(`/api/patients/${A}/follow-ups?status=open`));
    // switch to B while A's answer is still held (a direct link, as the search or a bookmark would)
    act(() => { window.history.pushState({}, "", `/patients/${B}/follow-ups`); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(pillOf(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }))).toHaveTextContent("2"));
    await act(async () => releaseA());
    await new Promise((r) => setTimeout(r, 50));
    const followUps = within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" });
    expect(pillOf(followUps)).toHaveTextContent("2");                                                // never A's 7
    expect(followUps).toHaveAccessibleDescription("2 open follow-ups");
    expect(window.location.pathname).toBe(`/patients/${B}/follow-ups`);
  });

  it("never shows the previous patient's count on the new patient before the new count arrives", async () => {
    server.followUps[A] = { count: 7 };
    server.followUps[B] = { count: 2 };
    open(`/patients/${A}/follow-ups`);
    await waitFor(() => expect(pillOf(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }))).toHaveTextContent("7"));
    const releaseB = server.holdCount(`/api/patients/${B}/follow-ups`);
    act(() => { window.history.pushState({}, "", `/patients/${B}/follow-ups`); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(server.countCalls).toContain(`/api/patients/${B}/follow-ups?status=open`));
    await waitFor(() => expect(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" })).toBeInTheDocument());
    expect(pillOf(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }))).toBeNull();   // plain label while B loads
    await act(async () => releaseB());
    await waitFor(() => expect(pillOf(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }))).toHaveTextContent("2"));
  });
});

describe("refresh after the user's own change", () => {
  it("drops the old value at once (plain label), then shows the new one", async () => {
    server.followUps[A] = { count: 3 };
    const has = (p: string) => PRESCRIBER.includes(p);
    const { result } = renderHook(() => useWorkspaceCounts(A, has));
    await waitFor(() => expect(result.current.counts["follow-ups"]).toEqual({ value: 3, more: false }));
    server.followUps[A] = { count: 4 };
    const release = server.holdCount(`/api/patients/${A}/follow-ups`);
    act(() => result.current.refresh("follow-ups"));
    expect(result.current.counts["follow-ups"]).toBeUndefined();
    await act(async () => release());
    await waitFor(() => expect(result.current.counts["follow-ups"]).toEqual({ value: 4, more: false }));
  });

  it("ignores a refresh for a count the account may not see", async () => {
    const has = (p: string) => BASE.includes(p) || p === "ViewPrescriptions";
    const { result } = renderHook(() => useWorkspaceCounts(A, has));
    await waitFor(() => expect(server.countCalls).toHaveLength(1));
    act(() => result.current.refresh("prescriptions"));
    await new Promise((r) => setTimeout(r, 20));
    expect(server.countCalls.filter((c) => c.includes("prescription-drafts"))).toEqual([]);
  });
});

describe("review R01 finding: a write for the previous patient that finishes after a switch", () => {
  it("does not let patient A's late follow-up completion cancel, replace or reload anything for patient B", async () => {
    server.permissions = [...PRESCRIBER, "ManageFollowUps"];
    server.followUps[A] = { count: 1 };
    server.tasks[A] = [task("ta1", A)];
    server.followUps[B] = { count: 2 };
    // which fetches carry an AbortSignal: the count hook always passes one; the follow-ups panel's reload after a change does not
    const inner = globalThis.fetch;
    const signalled: { url: string; signal: AbortSignal }[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => { if (init?.signal) signalled.push({ url: String(url), signal: init.signal }); return inner(url, init); });
    const user = userEvent.setup();
    open(`/patients/${A}/follow-ups`);
    await waitFor(() => expect(pillOf(within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" }))).toHaveTextContent("1"));

    // A's completion starts and is held
    const releaseWrite = server.holdCount("/api/follow-ups/ta1/complete");
    await user.click(await screen.findByRole("button", { name: "Complete Task ta1" }));
    await user.click(screen.getByRole("button", { name: "Mark complete" }));

    // the user moves to B; B's count request is still pending when A's write finishes
    const releaseB = server.holdAll(`/api/patients/${B}/follow-ups`);
    act(() => { window.history.pushState({}, "", `/patients/${B}/follow-ups`); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(server.countCalls).toContain(`/api/patients/${B}/follow-ups?status=open`));
    const bRequests = () => signalled.filter((c) => c.url.startsWith(`/api/patients/${B}/follow-ups?`));
    await waitFor(() => expect(bRequests().length).toBeGreaterThanOrEqual(1));
    const countRequestsForA = () => signalled.filter((c) => c.url === `/api/patients/${A}/follow-ups?status=open`).length;
    const aBefore = countRequestsForA();

    await act(async () => releaseWrite());
    await new Promise((r) => setTimeout(r, 30));
    expect(countRequestsForA(), "A's late completion starts no count request for A").toBe(aBefore);
    expect(bRequests().every((c) => !c.signal.aborted), "B's pending count request survives").toBe(true);

    await act(async () => releaseB());
    const followUps = () => within(subRow("Visits & Orders")).getByRole("tab", { name: "Follow-ups" });
    await waitFor(() => expect(pillOf(followUps())).toHaveTextContent("2"));
    expect(followUps()).toHaveAccessibleDescription("2 open follow-ups");
    expect(window.location.pathname).toBe(`/patients/${B}/follow-ups`);
  });
});
