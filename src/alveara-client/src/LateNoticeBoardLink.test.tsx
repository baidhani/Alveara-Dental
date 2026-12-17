/**
 * ALV-N032 R02 (review R01, AC-4, brief 5.1): a late notice reads "An appointment at HH:mm is running late" from the time the server gives (the notice's stored start in
 * practice time), and "Open visit board" asks the server for the board link and goes to that day's board. A 403 (no ViewSchedule) says so and goes nowhere.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { boardDayFrom } from "./pages/flow/boardDay";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const late = { id: "l1", kind: "appointment.late", priority: "Important", displayPriority: "Important", createdAtUtc: "2030-01-14T14:10:00Z", readAtUtc: null,
  messageId: null, senderName: null, hasPatientLink: false, reminderState: "Open", hasConfirmationLink: false, appointmentTime: "09:00", hasBoardLink: true };

function stub(link: Response) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
    urls.push(String(url));
    if (String(url).includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (String(url).includes("/api/notifications?")) return Promise.resolve(json({ items: [late], total: 1, page: 1, pageSize: 25 }));
    if (String(url).endsWith("/l1/board-link")) return Promise.resolve(link);
    if (String(url).endsWith("/l1/read")) return Promise.resolve(json({ changed: 1 }));
    return Promise.resolve(json({ error: "not_stubbed" }, 500));
  }));
  return urls;
}
afterEach(() => vi.unstubAllGlobals());

function Board() { const l = useLocation(); return <p>board {l.search}</p>; }
const page = () => render(<MemoryRouter initialEntries={["/notifications"]}><Routes>
  <Route path="/notifications" element={<NotificationsPage />} /><Route path="/flow" element={<Board />} /></Routes></MemoryRouter>);

describe("ALV-N032 R02 late notice time and board link", () => {
  it("names the appointment's time and no patient", async () => {
    stub(json({ path: "/flow?date=2030-01-14", date: "2030-01-14" }));
    page();
    const item = await screen.findByRole("listitem");
    expect(item.textContent).toContain("Important: An appointment at 09:00 is running late");
    expect(item.textContent).not.toContain("A patient is late");
  });

  it("opens the visit board on the notice's day and marks the notice read", async () => {
    const urls = stub(json({ path: "/flow?date=2030-01-14", date: "2030-01-14" }));
    page();
    await userEvent.click(await screen.findByRole("button", { name: "Open visit board" }));
    expect(await screen.findByText("board ?date=2030-01-14")).toBeTruthy();
    expect(urls.some((u) => u.endsWith("/l1/read"))).toBe(true);
  });

  it("says the schedule cannot be opened when the server refuses (403), and stays", async () => {
    stub(json({ error: "forbidden" }, 403));
    page();
    await userEvent.click(await screen.findByRole("button", { name: "Open visit board" }));
    expect(await screen.findByText("You cannot open the schedule from here.")).toBeTruthy();
    expect(screen.queryByText(/^board/)).toBeNull();
  });

  it("the board takes a real date from the URL and ignores anything else", () => {
    expect(boardDayFrom(new URLSearchParams("date=2030-01-14"))).toBe("2030-01-14");
    for (const bad of ["", "date=", "date=2030-02-30", "date=14-01-2030", "date=2030-01-14x"]) expect(boardDayFrom(new URLSearchParams(bad))).toBe("");
  });
});
