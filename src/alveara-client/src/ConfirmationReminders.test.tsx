/**
 * ALV-N031 S4: the calendar and reminder settings tab, the paused message, the reminder badges in the notification centre and the confirmation list.
 * fetch is stubbed per URL; each test checks the request the screen sends (calendar version, saved range) as well as what it shows.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { NotificationProvider } from "./components/Notification";
import { CalendarRemindersTab, NOT_CONFIGURED } from "./pages/configuration/CalendarRemindersTab";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { ConfirmationListPage } from "./pages/scheduling/ConfirmationListPage";
import { reminderSummaryWords, PAUSED_MESSAGE } from "./services/confirmationRemindersApi";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const week = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, isOpen: d >= 1 && d <= 5, opensAt: d >= 1 && d <= 5 ? "08:00" : null }));
const calendar = (over: Record<string, unknown> = {}) => ({ configured: true, version: 3, confirmed: false, confirmedAtUtc: null, confirmedVersion: null, days: week, closures: [], ...over });
const settings = (over: Record<string, unknown> = {}) => ({ configured: true, enabled: true, individualEnabled: true, individualDays: 1, summaryEnabled: true, summaryDays: 1,
  calendarConfirmed: false, paused: true, rowVersion: "rv1", ...over });
type Call = { url: string; method: string; body: unknown };

function stub(routes: (url: string, method: string, body: unknown) => Response | undefined) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: String(url), method, body });
    if (String(url).includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    // ALV-N032 S4: the tab also loads the late and no-show settings; these tests are about the calendar and reminders, so that read gets its defaults
    if (String(url).endsWith("/late-and-no-show") && method === "GET") return Promise.resolve(routes(String(url), method, body) ?? json({ configured: true, lateMinutes: 10, noShowMinutes: 30,
      autoNoShowEnabled: false, autoNoShowEnabledAtUtc: null, feeEnabled: false, feeAmount: null, rowVersion: "rv1" }));
    return Promise.resolve(routes(String(url), method, body) ?? json({ error: "not_stubbed" }, 500));
  }));
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("ALV-N031 reminder settings in words", () => {
  it("states the summary as N + M and the reminder as N business days", () => {
    expect(reminderSummaryWords({ enabled: true, individualEnabled: true, individualDays: 1, summaryEnabled: true, summaryDays: 1 }))
      .toBe("Summary 2 business days before, reminder 1 business day before, at the practice's opening time.");
    expect(reminderSummaryWords({ enabled: false, individualEnabled: true, individualDays: 1, summaryEnabled: true, summaryDays: 1 })).toBe("Reminders are off.");
  });
});

describe("ALV-N031 calendar and reminders tab", () => {
  const renderTab = () => render(<NotificationProvider><CalendarRemindersTab /></NotificationProvider>);

  it("says reminders are paused until the calendar is confirmed, and confirms the version it shows", async () => {
    let confirmed = false;
    const calls = stub((url, method) => {
      if (url.endsWith("/calendar/confirm") && method === "POST") { confirmed = true; return json(calendar({ confirmed: true, confirmedVersion: 3, confirmedAtUtc: "2030-01-14T14:00:00Z" })); }
      if (url.endsWith("/api/config/practice/calendar")) return json(calendar());
      if (url.endsWith("/confirmation-reminders")) return json(confirmed ? settings({ calendarConfirmed: true, paused: false }) : settings());
    });
    renderTab();
    expect(await screen.findByText(PAUSED_MESSAGE)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Confirm practice calendar" }));
    await waitFor(() => expect(screen.queryByText(PAUSED_MESSAGE)).toBeNull());
    expect(calls.find((c) => c.url.endsWith("/calendar/confirm"))?.body).toEqual({ calendarVersion: 3 });
  });

  it("asks for a reload instead of overwriting when someone else changed the calendar", async () => {
    stub((url, method) => {
      if (url.endsWith("/calendar/confirm") && method === "POST") return json({ error: "calendar_changed", message: "changed" }, 409);
      if (url.endsWith("/api/config/practice/calendar")) return json(calendar());
      if (url.endsWith("/confirmation-reminders")) return json(settings());
    });
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: "Confirm practice calendar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Someone else changed the practice calendar");
    expect((screen.getByRole("button", { name: "Confirm practice calendar" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends the loaded calendar version with an opening-day change", async () => {
    const calls = stub((url, method) => {
      if (url.endsWith("/calendar/opening-days") && method === "PUT") return json(calendar({ version: 4 }));
      if (url.endsWith("/api/config/practice/calendar")) return json(calendar());
      if (url.endsWith("/confirmation-reminders")) return json(settings());
    });
    renderTab();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Saturday" }));
    await userEvent.click(screen.getByRole("button", { name: "Save opening days" }));
    await screen.findByText(/Showing version 4/);
    const put = calls.find((c) => c.method === "PUT")!.body as { calendarVersion: number; days: { dayOfWeek: number; isOpen: boolean; opensAt: string }[] };
    expect(put.calendarVersion).toBe(3);
    expect(put.days[6]).toEqual({ dayOfWeek: 6, isOpen: true, opensAt: "08:00" });
  });

  it("asks for the practice information first when the practice is not set up, and offers no calendar to edit", async () => {
    stub((url) => {
      if (url.endsWith("/api/config/practice/calendar")) return json(calendar({ configured: false, version: 0 }));
      if (url.endsWith("/confirmation-reminders")) return json(settings({ configured: false, rowVersion: null }));
    });
    renderTab();
    expect(await screen.findByText(NOT_CONFIGURED)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirm practice calendar" })).toBeNull();
  });

  it("keeps the confirmation and a disabled Confirm button after a confirmed calendar is edited (review R01 item 2)", async () => {
    const confirmedAt = "2030-01-15T14:05:00Z";
    const calls = stub((url, method) => {
      if (url.endsWith("/calendar/opening-days") && method === "PUT") return json(calendar({ version: 3, confirmed: true, confirmedVersion: 2, confirmedAtUtc: confirmedAt, days: week.map((d) => d.dayOfWeek === 6 ? { ...d, isOpen: true, opensAt: "08:00" } : d) }));
      if (url.endsWith("/api/config/practice/calendar")) return json(calendar({ version: 2, confirmed: true, confirmedVersion: 2, confirmedAtUtc: confirmedAt }));
      if (url.endsWith("/confirmation-reminders")) return json(settings({ calendarConfirmed: true, paused: false }));
    });
    renderTab();
    const confirm = await screen.findByRole("button", { name: "Confirm practice calendar" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "Saturday" }));
    await userEvent.click(screen.getByRole("button", { name: "Save opening days" }));
    await screen.findByText(/Showing version 3\./);
    expect(screen.getByText(/Confirmed \(version 2\)/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Confirm practice calendar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(PAUSED_MESSAGE)).toBeNull();
    expect(calls.some((c) => c.url.endsWith("/calendar/confirm"))).toBe(false);
  });

  it("shows a load failure with a retry", async () => {
    stub(() => undefined);
    renderTab();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("ALV-N031 reminder badges in the notification centre", () => {
  const reminder = (state: string, priority = "Important") => ({ id: `n-${state}`, kind: "appointment.confirm_reminder", priority: "Important", displayPriority: priority,
    createdAtUtc: "2030-01-14T14:00:00Z", readAtUtc: null, messageId: null, senderName: null, hasPatientLink: false, reminderState: state, hasConfirmationLink: true });

  it("shows Open reminders as Important and handled ones as Normal with their state", async () => {
    stub((url) => url.includes("/api/notifications?") ? json({ items: [reminder("Open"), reminder("Confirmed", "Normal"), reminder("NoLongerDue", "Normal")], total: 3, page: 1, pageSize: 25 }) : undefined);
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    const items = await screen.findAllByRole("listitem");
    expect(items[0].textContent).toContain("Important: An appointment needs confirming");
    expect(items[0].textContent).toContain("Not yet confirmed");
    expect(items[1].textContent).not.toContain("Important:");
    expect(items[1].textContent).toContain("Confirmed");
    expect(items[2].textContent).toContain("No longer due");
  });

  it("opens a summary at its saved range and marks it read", async () => {
    const summaryNote = { ...reminder("Open"), id: "s1", kind: "appointment.confirm_summary", reminderState: null };
    const calls = stub((url, method) => {
      if (url.includes("/api/notifications?")) return json({ items: [summaryNote], total: 1, page: 1, pageSize: 25 });
      if (url.endsWith("/s1/confirmation-link")) return json({ path: "/schedule/confirmations?from=2030-01-16&to=2030-01-17", from: "2030-01-16", to: "2030-01-17", appointmentId: null });
      if (url.endsWith("/s1/read") && method === "POST") return json({ changed: 1 });
    });
    render(<MemoryRouter initialEntries={["/notifications"]}><Routes>
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/schedule/confirmations" element={<p>list opened</p>} />
    </Routes></MemoryRouter>);
    await userEvent.click(await screen.findByRole("button", { name: "Open confirmations" }));
    expect(await screen.findByText("list opened")).toBeTruthy();
    expect(calls.some((c) => c.url.endsWith("/s1/read"))).toBe(true);
  });
});

describe("ALV-N031 confirmation list", () => {
  const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/schedule/confirmations" element={<ConfirmationListPage />} /></Routes></MemoryRouter>);

  it("asks for the exact saved range and highlights the reminder's appointment", async () => {
    const calls = stub((url) => url.includes("/api/schedule/confirmations") ? json({ from: "2030-01-16", to: "2030-01-17", items: [
      { appointmentId: "a1", startUtc: "2030-01-16T15:00:00Z", patientName: "Rivera, Ana", state: "Open" },
      { appointmentId: "a2", startUtc: "2030-01-17T15:00:00Z", patientName: "Kim, Jo", state: "Confirmed" }] }) : undefined);
    at("/schedule/confirmations?from=2030-01-16&to=2030-01-17&appointment=a2");
    const table = await screen.findByRole("table");
    expect(calls[0].url).toContain("from=2030-01-16&to=2030-01-17");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[2].getAttribute("aria-current")).toBe("true");
    expect(rows[1].textContent).toContain("Not yet confirmed");
  });

  it("refuses a link without a date range and does not call the server", async () => {
    const calls = stub(() => undefined);
    at("/schedule/confirmations?from=bad");
    expect(await screen.findByText("This link does not name a date range")).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});
