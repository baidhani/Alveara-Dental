import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { axe } from "jest-axe";
import { NotificationBell, NOTIFICATION_POLL_MS } from "../../components/NotificationBell";
import { NotificationsPage } from "./NotificationsPage";
import { onNotificationsChanged, signalNotificationsChanged } from "../../services/notificationSignals";

/**
 * ALV-N027 slice 5 Part B (Addendum 03, F-134, Q-5bx): the Hidden view and Show again; Clear history asks first (Cancel sends nothing); the page signals the
 * bell only after its own action succeeded; the signal carries no data; the bell listens for the component's lifetime only, refreshes at once on a signal,
 * and a late, older answer never replaces a newer count.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const summary = (unread: number) => ({ unread, unreadImportant: 0, unreadUrgent: 0, newestBannerAtUtc: null });
const item = (id: string, readAtUtc: string | null, hiddenAtUtc: string | null = null) =>
  ({ id, kind: "message.received", priority: "Normal", createdAtUtc: "2026-10-01T10:00:00Z", readAtUtc, messageId: `m-${id}`, senderName: "Dentist Dee", hasPatientLink: false, hiddenAtUtc });
const page = (items: unknown[]) => ({ items, total: items.length, page: 1, pageSize: 25 });

type Call = { url: string; method: string };

/** A fetch that answers the CSRF token, the lists and the writes; every non-GET call is recorded. */
function server(lists: Record<string, unknown[]>, write: (call: Call) => Response = () => json({ changed: 1 })) {
  const writes: Call[] = [];
  const fetchMock = vi.fn().mockImplementation((input: string, init?: RequestInit) => {
    const url = String(input); const method = init?.method ?? "GET";
    if (url.includes("csrf-token")) return Promise.resolve(json({ token: "t" }));
    if (method !== "GET") { writes.push({ url, method }); return Promise.resolve(write({ url, method })); }
    const status = /status=(\w+)/.exec(url)?.[1] ?? "unread";
    return Promise.resolve(json(page(lists[status] ?? [])));
  });
  vi.stubGlobal("fetch", fetchMock);
  return writes;
}

/** Counts the signals sent while it listens. */
function signals() {
  let count = 0;
  const stop = onNotificationsChanged(() => { count++; });
  return { get count() { return count; }, stop };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("ALV-N027 slice 5 Part B: the notifications page", () => {
  it("lists hidden notices with when they were hidden, and Show again sends the request and signals the bell", async () => {
    const writes = server({ hidden: [item("h1", "2026-10-01T11:00:00Z", "2026-10-02T09:00:00Z")] });
    const heard = signals();
    const { container } = render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("tab", { name: "Hidden" }));
    const row = (await screen.findByText(/^hidden /)).closest("li")!;
    expect(row.textContent).toContain("Dentist Dee");
    expect((await axe(container)).violations).toEqual([]);
    await userEvent.click(within(row).getByRole("button", { name: "Show again" }));
    await waitFor(() => expect(writes).toEqual([{ url: "/api/notifications/h1/unhide", method: "POST" }]));
    expect(await screen.findByText("Shown again in History.")).toBeTruthy();
    expect(heard.count).toBe(1);
    heard.stop();
  });

  it("says when nothing is hidden", async () => {
    server({});
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("tab", { name: "Hidden" }));
    expect(await screen.findByText("Nothing hidden")).toBeTruthy();
  });

  it("asks before Clear history: Cancel sends nothing and no signal; confirming sends it once and then signals", async () => {
    const writes = server({ history: [item("r1", "2026-10-01T11:00:00Z")] });
    const heard = signals();
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("tab", { name: "History" }));
    await userEvent.click(await screen.findByRole("button", { name: "Clear history" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Clear your notification history?" });
    expect(dialog.textContent).toContain("Nothing is deleted");
    expect((await axe(document.body)).violations).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(writes).toEqual([]);
    expect(heard.count).toBe(0);

    await userEvent.click(screen.getByRole("button", { name: "Clear history" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Clear history" }));
    await waitFor(() => expect(writes).toEqual([{ url: "/api/notifications/history", method: "DELETE" }]));
    await waitFor(() => expect(heard.count).toBe(1));
    heard.stop();
  });

  it("sends no signal when the server refuses the action", async () => {
    server({ history: [item("r1", "2026-10-01T11:00:00Z")] }, () => json({ error: "notification_unread", message: "Read this notification before removing it from your list." }, 409));
    const heard = signals();
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    await userEvent.click(screen.getByRole("tab", { name: "History" }));
    await userEvent.click(await screen.findByRole("button", { name: "Hide" }));
    expect(await screen.findByText("Read this notification before removing it from your list.")).toBeTruthy();
    expect(heard.count).toBe(0);
    heard.stop();
  });

  it("signals after Mark all read succeeds, and says that a due follow-up does not repeat", async () => {
    server({ unread: [item("u1", null)] });
    const heard = signals();
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    expect(screen.getByText(/A due follow-up sends one notice per task and due time; changing the due time sends a new one\. It does not repeat\./)).toBeTruthy();
    await userEvent.click(await screen.findByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(heard.count).toBe(1));
    heard.stop();
  });
});

describe("ALV-N027 slice 5 Part B: the signal and the bell (F-134)", () => {
  it("the signal carries no data", () => {
    const seen: Event[] = [];
    const handler = (e: Event) => seen.push(e);
    window.addEventListener("alveara:notifications-changed", handler);
    signalNotificationsChanged();
    window.removeEventListener("alveara:notifications-changed", handler);
    expect(seen).toHaveLength(1);
    expect(seen[0].constructor).toBe(Event);                         // a plain Event: no detail
    expect((seen[0] as CustomEvent).detail).toBeUndefined();
  });

  it("checks at once on a signal, without waiting for the minute", async () => {
    const answers = [summary(4), summary(0)];
    let i = 0;
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(json(answers[Math.min(i++, 1)]))));
    render(<MemoryRouter><NotificationBell /></MemoryRouter>);
    expect(await screen.findByRole("link", { name: "Notifications, 4 unread" })).toBeTruthy();
    await act(async () => { signalNotificationsChanged(); });
    expect(await screen.findByRole("link", { name: "Notifications, 0 unread" })).toBeTruthy();
  });

  it("listens only while mounted: a rerender adds no listener and unmounting removes it", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(json(summary(1))));
    vi.stubGlobal("fetch", fetchMock);
    const view = render(<MemoryRouter><NotificationBell /></MemoryRouter>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    view.rerender(<MemoryRouter><NotificationBell /></MemoryRouter>);
    view.rerender(<MemoryRouter><NotificationBell /></MemoryRouter>);
    await act(async () => { signalNotificationsChanged(); });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));          // one check per signal, not one per render
    view.unmount();
    await act(async () => { signalNotificationsChanged(); });
    expect(fetchMock).toHaveBeenCalledTimes(2);                               // no listener left behind
  });

  it("never lets a late answer from an older check replace a newer count", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pending: Array<(r: Response) => void> = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { pending.push(resolve); })));
    render(<MemoryRouter><NotificationBell /></MemoryRouter>);
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => { pending[0](json(summary(5))); });
    expect(await screen.findByRole("link", { name: "Notifications, 5 unread" })).toBeTruthy();

    await act(async () => { vi.advanceTimersByTime(NOTIFICATION_POLL_MS); });   // the poll starts (older) ...
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => { signalNotificationsChanged(); });                    // ... then the signal's check (newer)
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => { pending[2](json(summary(0))); });                   // the newer one answers first
    expect(await screen.findByRole("link", { name: "Notifications, 0 unread" })).toBeTruthy();
    await act(async () => { pending[1](json(summary(3))); });                   // the older one answers late
    expect(screen.getByRole("link", { name: "Notifications, 0 unread" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Notifications, 3 unread" })).toBeNull();
  });

  it("after rapid signals the bell shows the newest completed server state", async () => {
    const pending: Array<(r: Response) => void> = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise<Response>((resolve) => { pending.push(resolve); })));
    render(<MemoryRouter><NotificationBell /></MemoryRouter>);
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => { signalNotificationsChanged(); signalNotificationsChanged(); signalNotificationsChanged(); });
    await waitFor(() => expect(pending).toHaveLength(4));
    await act(async () => { pending[0](json(summary(9))); pending[1](json(summary(6))); pending[3](json(summary(1))); pending[2](json(summary(4))); });
    expect(await screen.findByRole("link", { name: "Notifications, 1 unread" })).toBeTruthy();
  });
});
