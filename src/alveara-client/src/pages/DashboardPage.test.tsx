import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DashboardPage } from "./DashboardPage";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationProvider } from "../components/Notification";
import { signedInSession } from "../test/signedInSession";
import { listMessages } from "../services/notificationsApi";
import fixture from "../test/defaultTabPermissions.json";

/**
 * ALV-N027 S3-01 (Amendment A3 R02 tests T-C1 to T-C9 and the API unit test): the real dashboard. Per role, it requests only what that role holds and never a safety,
 * notification-summary or backup endpoint; each widget loads, empties, fails and retries on its own; no number comes from a capped list; "today" is the practice day;
 * an unknown practice zone makes no schedule or follow-up request; the placeholder is gone; leaving the page aborts the requests.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

type Call = { url: string; init?: RequestInit };
type Handler = (url: string) => Response | Promise<Response> | undefined;

const appt = (id: string, startUtc: string, endUtc: string, patientName = `Patient ${id}`) => ({
  id, patientId: `p-${id}`, patientName, providerId: "pr", providerName: "Dr Lee", operatoryId: "o", operatoryName: "Op 1", appointmentTypeId: "t", appointmentTypeName: "Exam",
  startUtc, endUtc, startLocal: `2026-11-28T${startUtc.slice(11, 16)}`, endLocal: `2026-11-28T${endUtc.slice(11, 16)}`, durationMinutes: 30, status: "Scheduled", createdAtUtc: "2026-11-01T00:00:00Z",
});
const task = (id: string, dueAtUtc: string, overdue = false, title = `Task ${id}`) => ({
  id, patientId: "p1", title, note: null, dueAtUtc, status: "Open", overdue, assigneeUserId: "u1", assigneeName: "Me", recallIntervalDays: null, recallOfTaskId: null, recallTaskId: null,
  createdByUserId: null, createdAtUtc: "2026-11-01T00:00:00Z", closedAtUtc: null, closedByUserId: null, closureNote: null, rowVersion: "AA==", priority: "Normal", kind: "Manual",
  appointmentId: null, sourcePlanItemId: null, closedBySystem: false,
});
const msg = (id: string, subject: string | null = `Subject ${id}`, priority = "Normal") => ({
  id, threadId: `t-${id}`, senderName: "Dr Lee", isFromMe: false, subject, priority, sentAtUtc: "2026-11-28T15:00:00Z", recipientCount: 1, readCount: 0, isUnread: true,
});
const messagesPage = (items: unknown[], total = items.length) => ({ items, total, page: 1, pageSize: 5 });

function stubFetch(permissions: string[], handler: Handler = () => undefined, sessionFields: Record<string, unknown> = {}) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((input: RequestInfo, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("/api/auth/permissions")) return Promise.resolve(json(signedInSession({ username: "u", role: "Dentist", permissions, ...sessionFields })));
    const handled = handler(url);
    if (handled) return Promise.resolve(handled);
    if (url.includes("/api/appointments")) return Promise.resolve(json([]));
    if (url.includes("/api/follow-ups/mine")) return Promise.resolve(json({ items: [], count: 0, more: false }));
    if (url.includes("/api/messages")) return Promise.resolve(json(messagesPage([])));
    return Promise.resolve(json({}));
  }));
  return calls;
}

function renderDashboard() {
  return render(<AuthProvider><NotificationProvider><MemoryRouter><DashboardPage /></MemoryRouter></NotificationProvider></AuthProvider>);
}
const widget = (name: string) => screen.findByRole("region", { name });
const apiCalls = (calls: Call[]) => calls.map((c) => c.url).filter((u) => !u.includes("/api/auth/"));

describe("T-C1, T-C2: per role, only the endpoints the role holds", () => {
  const roles = Object.entries(fixture.roles as Record<string, string[]>);
  it.each(roles)("%s", async (_role, permissions) => {
    const calls = stubFetch(permissions);
    renderDashboard();
    await widget("Unread messages");
    await waitFor(() => expect(apiCalls(calls).some((u) => u.includes("/api/messages"))).toBe(true));
    const urls = apiCalls(calls);
    const allowed = (u: string) =>
      (u.startsWith("/api/appointments") && permissions.includes("ViewSchedule")) ||
      (u.startsWith("/api/follow-ups/mine") && permissions.includes("ViewFollowUps")) ||
      u.startsWith("/api/messages?");
    expect(urls.filter((u) => !allowed(u))).toEqual([]);
    expect(urls.some((u) => u.startsWith("/api/appointments"))).toBe(permissions.includes("ViewSchedule"));
    expect(urls.some((u) => u.startsWith("/api/follow-ups/mine"))).toBe(permissions.includes("ViewFollowUps"));
    expect(urls.filter((u) => u.includes("/api/safety/") || u.includes("/api/notifications/summary") || u.includes("/api/backup/status"))).toEqual([]);
    expect(screen.queryByRole("region", { name: "Today's schedule" }) !== null).toBe(permissions.includes("ViewSchedule"));
    expect(screen.queryByRole("region", { name: "My follow-ups due" }) !== null).toBe(permissions.includes("ViewFollowUps"));
  });
});

describe("T-C3: what the schedule and follow-up widgets select", () => {
  it("lists the next appointments in start order and leaves out one that has ended", async () => {
    const now = Date.now();
    const iso = (min: number) => new Date(now + min * 60_000).toISOString();
    stubFetch(["ViewSchedule"], (u) => (u.startsWith("/api/appointments") ? json([appt("ended", iso(-90), iso(-60), "Ended Patient"), appt("now", iso(-10), iso(20), "In Chair"), appt("next", iso(30), iso(60), "Next Patient")]) : undefined));
    renderDashboard();
    const box = await widget("Today's schedule");
    await within(box).findByText("In Chair");
    const rows = within(box).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("In Chair");
    expect(rows[1]).toContain("Next Patient");
    expect(within(box).queryByText(/Ended Patient/)).toBeNull();
    expect(within(box).getByRole("link", { name: "Open Calendar" })).toHaveAttribute("href", "/calendar");
  });

  it("lists overdue and due-today follow-ups and leaves out a future one", async () => {
    const day = 86_400_000;
    stubFetch(["ViewFollowUps"], (u) => (u.startsWith("/api/follow-ups/mine") ? json({
      items: [task("late", new Date(Date.now() - 2 * day).toISOString(), true, "Call about crown"), task("today", new Date(Date.now() + 60_000).toISOString(), false, "Send x-rays"), task("future", new Date(Date.now() + 5 * day).toISOString(), false, "Recall next week")],
      count: 3, more: false,
    }) : undefined));
    renderDashboard();
    const box = await widget("My follow-ups due");
    await within(box).findByText(/Call about crown/);
    expect(within(box).getByText(/Call about crown/).textContent).toContain("Overdue");
    expect(within(box).queryByText(/Recall next week/)).toBeNull();
    expect(within(box).getByRole("link", { name: "Open My follow-ups" })).toHaveAttribute("href", "/follow-ups");
  });
});

describe("T-C4: each widget on its own", () => {
  it("shows the empty states", async () => {
    stubFetch(["ViewSchedule", "ViewFollowUps"]);
    renderDashboard();
    expect(await within(await widget("Today's schedule")).findByText("No more appointments today.")).toBeInTheDocument();
    expect(await within(await widget("My follow-ups due")).findByText("Nothing overdue or due today.")).toBeInTheDocument();
    expect(await within(await widget("Unread messages")).findByText("No unread messages.")).toBeInTheDocument();
  });

  it("a failing widget shows Retry while the others still render, and Retry sends exactly one new request", async () => {
    let failSchedule = true;
    const calls = stubFetch(["ViewSchedule", "ViewFollowUps"], (u) => {
      if (u.startsWith("/api/appointments")) return failSchedule ? json({ error: "boom", message: "Server text that must not show" }, 500) : json([]);
      if (u.startsWith("/api/messages")) return json(messagesPage([msg("m1")], 1));
    });
    renderDashboard();
    const schedule = await widget("Today's schedule");
    expect(await within(schedule).findByText("This could not be loaded.")).toBeInTheDocument();
    expect(screen.queryByText(/Server text that must not show/)).toBeNull();
    expect(await within(await widget("Unread messages")).findByText("1 unread")).toBeInTheDocument();
    expect(await within(await widget("My follow-ups due")).findByText("Nothing overdue or due today.")).toBeInTheDocument();

    const before = calls.filter((c) => c.url.startsWith("/api/appointments")).length;
    failSchedule = false;
    fireEvent.click(within(schedule).getByRole("button", { name: "Retry" }));
    expect(await within(schedule).findByText("No more appointments today.")).toBeInTheDocument();
    expect(calls.filter((c) => c.url.startsWith("/api/appointments")).length).toBe(before + 1);
  });

  // Repair of S3-01: a response of the wrong shape (an older server, an array where a page was declared) failed only that widget, not the whole page.
  it("a response of the wrong shape fails only its own widget; the page and the other widgets still render", async () => {
    stubFetch(["ViewSchedule", "ViewFollowUps"], (u) => {
      if (u.startsWith("/api/messages")) return json([]);                       // an array, not a page
      if (u.startsWith("/api/follow-ups/mine")) return json({ count: 0 });     // no items
      if (u.startsWith("/api/appointments")) return json({ items: [] });       // a page, not a list
    });
    renderDashboard();
    for (const title of ["Unread messages", "My follow-ups due", "Today's schedule"])
      expect(await within(await widget(title)).findByText("This could not be loaded.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(3);
  });
});

describe("T-C5: unread messages", () => {
  it("asks for exactly the unread inbox page and shows the server's total, not the item count", async () => {
    const calls = stubFetch([], (u) => (u.startsWith("/api/messages") ? json(messagesPage([msg("1"), msg("2", null), msg("3", "Urgent one", "Urgent"), msg("4"), msg("5")], 12)) : undefined));
    renderDashboard();
    const box = await widget("Unread messages");
    expect(await within(box).findByText("12 unread")).toBeInTheDocument();
    expect(within(box).getAllByRole("listitem")).toHaveLength(5);
    expect(within(box).getByText(/\(no subject\)/)).toBeInTheDocument();
    expect([...box.querySelectorAll(".alv-dashboard-widget__priority")].map((e) => e.textContent?.trim())).toEqual(["Urgent"]);
    expect(calls.map((c) => c.url)).toContain("/api/messages?box=inbox&unread=true&page=1&pageSize=5");
    expect(within(box).getByRole("link", { name: "Open Messages" })).toHaveAttribute("href", "/messages");
  });
});

describe("T-C6: a capped server list is never shown as a total (CR-3)", () => {
  it("500 appointments and a 200-row follow-up page show five rows and a 'More' line, with no number from either", async () => {
    const now = Date.now();
    const many = Array.from({ length: 500 }, (_, i) => appt(`a${i}`, new Date(now + (i + 1) * 60_000).toISOString(), new Date(now + (i + 31) * 60_000).toISOString()));
    const tasks = Array.from({ length: 200 }, (_, i) => task(`t${i}`, new Date(now - (i + 1) * 3_600_000).toISOString(), true));
    stubFetch(["ViewSchedule", "ViewFollowUps"], (u) => {
      if (u.startsWith("/api/appointments")) return json(many);
      if (u.startsWith("/api/follow-ups/mine")) return json({ items: tasks, count: 200, more: true });
    });
    renderDashboard();
    const schedule = await widget("Today's schedule");
    const followUps = await widget("My follow-ups due");
    expect(await within(schedule).findByText("More appointments today in the Calendar.")).toBeInTheDocument();
    expect(await within(followUps).findByText("More in My follow-ups.")).toBeInTheDocument();
    expect(within(schedule).getAllByRole("listitem")).toHaveLength(5);
    expect(within(followUps).getAllByRole("listitem")).toHaveLength(5);
    for (const box of [schedule, followUps]) {
      const text = box.textContent ?? "";
      expect(text).not.toMatch(/\b(500|200|495|195)\b/);
    }
  });
});

describe("T-C7, T-C8: today is the practice day (CR-4)", () => {
  it("uses the practice day when it differs from the browser's day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-28T20:00:00Z")); // 29 November 09:00 in Auckland; 28 November in UTC and in the Americas
    const calls = stubFetch(["ViewSchedule", "ViewFollowUps"], (u) => (u.startsWith("/api/follow-ups/mine")
      ? json({ items: [task("t29", "2026-11-29T03:00:00Z", false, "Due on the 29th, practice time")], count: 1, more: false }) : undefined), { practiceTimeZoneId: "Pacific/Auckland" });
    renderDashboard();
    await waitFor(() => expect(calls.some((c) => c.url.startsWith("/api/appointments"))).toBe(true));
    expect(calls.find((c) => c.url.startsWith("/api/appointments"))!.url).toBe("/api/appointments?from=2026-11-29&to=2026-11-29");
    const box = await widget("My follow-ups due");
    expect((await within(box).findByText(/Due on the 29th/)).textContent).toContain("Due today");
  });

  it("with no practice zone the schedule and follow-up widgets say so and make no request; messages still load", async () => {
    const calls = stubFetch(["ViewSchedule", "ViewFollowUps"], (u) => (u.startsWith("/api/messages") ? json(messagesPage([msg("1")], 1)) : undefined), { practiceTimeZoneId: null });
    renderDashboard();
    expect(await within(await widget("Unread messages")).findByText("1 unread")).toBeInTheDocument();
    for (const name of ["Today's schedule", "My follow-ups due"])
      expect(within(await widget(name)).getByText("Practice time is unavailable, so today's items cannot be shown.")).toBeInTheDocument();
    expect(calls.filter((c) => c.url.startsWith("/api/appointments") || c.url.startsWith("/api/follow-ups"))).toEqual([]);
  });
});

describe("T-C9: placeholder gone; leaving the page aborts", () => {
  it("has no placeholder text", async () => {
    stubFetch([]);
    renderDashboard();
    await widget("Unread messages");
    expect(screen.queryByText(/Nothing to show yet/)).toBeNull();
    expect(screen.queryByText(/Real content arrives with later feature stories/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
  });

  it("aborts in-flight widget requests when the page is left, and a late answer changes nothing", async () => {
    const pending: ((r: Response) => void)[] = [];
    const calls = stubFetch(["ViewSchedule", "ViewFollowUps"], (u) => (u.startsWith("/api/") ? new Promise<Response>((resolve) => pending.push(resolve)) : undefined));
    const view = renderDashboard();
    await waitFor(() => expect(calls.filter((c) => c.init?.signal).length).toBe(3));
    view.unmount();
    for (const c of calls.filter((c) => c.init?.signal)) expect(c.init!.signal!.aborted).toBe(true);
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    pending.forEach((resolve) => resolve(json([])));
    await new Promise((r) => setTimeout(r, 0));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("listMessages (API unit)", () => {
  it("without options builds the same URL as before; with options adds unread and the page size", async () => {
    const calls = stubFetch([], () => json(messagesPage([])));
    await listMessages("inbox");
    await listMessages("sent", 2);
    await listMessages("inbox", 1, { unread: true, pageSize: 5 });
    expect(calls.map((c) => c.url)).toEqual(["/api/messages?box=inbox&page=1", "/api/messages?box=sent&page=2", "/api/messages?box=inbox&unread=true&page=1&pageSize=5"]);
  });
});
