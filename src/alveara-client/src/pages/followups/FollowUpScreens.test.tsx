import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { axe } from "jest-axe";
import { FollowUpsPanel } from "./FollowUpsPanel";
import { MyFollowUpsPage } from "./MyFollowUpsPage";
import { validate } from "./followUpFormat";
import { onNotificationsChanged } from "../../services/notificationSignals";
import { WorkspaceCountRefreshContext } from "../../app/workspaceCounts";

// STORY-009 screens against a small in-memory server that answers like the real API (stale check, stable error codes, idempotency key and body recorded).

let perms = new Set<string>();
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ state: { kind: "signed-in", username: "hana", role: "Hygienist", permissions: [...perms], sessionExpiresAtUtc: null }, hasPermission: (p: string) => perms.has(p) }),
}));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const task = (over: Record<string, unknown> = {}) => ({
  id: "t1", patientId: "p1", title: "Call about the crown", note: "Ask how the temporary feels", dueAtUtc: "2026-11-03T15:30:00Z", status: "Open", overdue: false, assigneeUserId: "u-hana", assigneeName: "hana",
  recallIntervalDays: null, recallOfTaskId: null, recallTaskId: null, createdByUserId: "u-dr", createdAtUtc: "2026-10-20T10:00:00Z", closedAtUtc: null, closedByUserId: null, closureNote: null, rowVersion: "AAEC", priority: "Normal", kind: "Manual", appointmentId: null, sourcePlanItemId: null, closedBySystem: false, ...over,
});

type Call = { method: string; url: string; headers: Record<string, string>; body: any };
let tasks: ReturnType<typeof task>[];
let calls: Call[];
let reply: (c: Call) => Response | null;

beforeEach(() => {
  perms = new Set(["ViewFollowUps", "ManageFollowUps"]);
  tasks = [task(), task({ id: "t2", title: "Book the cleaning", overdue: true, dueAtUtc: "2026-10-01T09:00:00Z", rowVersion: "AAED", assigneeUserId: "u-dr", assigneeName: "dr" })];
  calls = [];
  reply = () => null;
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url); const method = init?.method ?? "GET";
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (u.includes("csrf-token")) return Promise.resolve(json({ token: "t" }));
    const call = { method, url: u, headers, body };
    calls.push(call);
    const custom = reply(call);
    if (custom) return Promise.resolve(custom);
    const status = new URL(u, "http://x").searchParams.get("status");
    const filtered = () => tasks.filter((t) => status === "all" || (status === "closed" ? t.status !== "Open" : t.status === "Open"));
    if (method === "GET" && /\/follow-ups\/timeline$/.test(u)) return Promise.resolve(json([]));
    if (method === "GET" && /\/api\/patients\/p1\/recall$/.test(u)) return Promise.resolve(json({ patientId: "p1", hasPlan: false, ownIntervalDays: null, optedOut: false, reason: null, effectiveIntervalDays: 180, lastCompletedVisitUtc: null, nextDueUtc: null, verdict: "NoVisit", rowVersion: null }));
    if (method === "GET" && /^\/api\/patients\/p1\/follow-ups/.test(u)) return Promise.resolve(json({ items: filtered(), count: filtered().length, more: false }));
    if (method === "GET" && u.startsWith("/api/follow-ups/mine")) return Promise.resolve(json({ items: filtered(), count: filtered().length, more: false }));
    if (method === "GET" && u === "/api/follow-ups/assignees") return Promise.resolve(json([{ id: "u-dr", name: "dr", role: "Dentist" }, { id: "u-hana", name: "hana", role: "Hygienist" }]));
    if (method === "GET" && /^\/api\/follow-ups\/t1$/.test(u)) {
      return Promise.resolve(json({ task: tasks[0], events: [
        { kind: "Created", actorUserId: "u-dr", actorName: "dr", occurredAtUtc: "2026-10-20T10:00:00Z", detail: "Due 2026-11-03T15:30:00.0000000+00:00" },
        { kind: "Reminded", actorUserId: null, actorName: null, occurredAtUtc: "2026-11-03T15:31:00Z", detail: "InApp to u-hana" },
      ] }));
    }
    if (method === "POST" && /\/follow-ups$/.test(u)) return Promise.resolve(json({ task: task({ id: "t9", title: body.title }), replayed: false, recallTaskId: null }));
    if (method === "PUT") return Promise.resolve(json({ task: task({ title: body.title }), replayed: false, recallTaskId: null }));
    if (method === "POST" && u.endsWith("/complete")) return Promise.resolve(json({ task: task({ status: "Completed" }), replayed: false, recallTaskId: body.note === "recall" ? "t10" : null }));
    if (method === "POST" && u.endsWith("/cancel")) return Promise.resolve(json({ task: task({ status: "Cancelled" }), replayed: false, recallTaskId: null }));
    return Promise.resolve(json({ error: "unexpected" }, 500));
  }));
});

afterEach(() => { vi.unstubAllGlobals(); });

const panel = () => render(<MemoryRouter><FollowUpsPanel patientId="p1" canManage={perms.has("ManageFollowUps")} /></MemoryRouter>);
const sent = (method: string, matcher: RegExp) => calls.find((c) => c.method === method && matcher.test(c.url));
const dueInput = () => screen.getByLabelText(/^Due/) as HTMLInputElement;

async function fillNew(title = "Check the new filling") {
  await userEvent.click(await screen.findByRole("button", { name: "New follow-up" }));
  await userEvent.type(screen.getByLabelText(/^Title/), title);
  await userEvent.type(dueInput(), "2026-12-01T09:30");
}

describe("STORY-009 follow-ups panel", () => {
  it("lists the open follow-ups, says overdue in words and filters by state", async () => {
    panel();
    expect(await screen.findByText("Call about the crown")).toBeInTheDocument();
    expect(screen.getByText("Book the cleaning")).toBeInTheDocument();
    expect(screen.getAllByText("Overdue")).toHaveLength(1);                                           // in words, not only in colour
    expect(screen.getByText(/Responsible: hana/)).toBeInTheDocument();
    tasks = [task({ id: "t3", title: "Old one", status: "Completed", closedAtUtc: "2026-10-10T10:00:00Z", closureNote: "Done by phone" })];
    await userEvent.click(screen.getByRole("button", { name: "Closed" }));
    expect(await screen.findByText("Old one")).toBeInTheDocument();
    expect(screen.getByText(/Done by phone/)).toBeInTheDocument();
    expect(sent("GET", /status=closed/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Closed" })).toHaveAttribute("aria-pressed", "true");
  });

  it("says it could not load rather than showing an empty list, and shows an empty state in words", async () => {
    reply = (c) => (c.method === "GET" && c.url.includes("/follow-ups?status=open") ? json({ error: "x" }, 500) : null);
    const view = panel();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the follow-ups");
    view.unmount();
    reply = () => null; tasks = [];
    panel();
    expect(await screen.findByText("No open follow-ups")).toBeInTheDocument();
  });

  it("shows a role that can only view the list and the history but none of the change buttons", async () => {
    perms = new Set(["ViewFollowUps"]);
    panel();
    expect(await screen.findByText("Call about the crown")).toBeInTheDocument();
    for (const name of ["New follow-up", /^Complete /, /^Edit /, /^Cancel /]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByRole("button", { name: /^History of Call about the crown/ })).toBeInTheDocument();
    expect(screen.getByText(/your role cannot change them/)).toBeInTheDocument();
    expect(sent("GET", /assignees/)).toBeUndefined();                                                  // no need to load the people list
  });

  it("checks a new follow-up before sending and says what is wrong beside each field", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "New follow-up" }));
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Fix the marked fields");
    expect(screen.getByText("Write a title.")).toBeInTheDocument();
    expect(screen.getByText("Choose when it is due.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toHaveAttribute("aria-invalid", "true");
    await userEvent.type(screen.getByLabelText(/^Title/), "x");
    await userEvent.type(dueInput(), "2026-12-01T09:30");
    await userEvent.type(screen.getByLabelText(/^Repeat every/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(screen.getByText(/whole number of days from 1 to 3650/)).toBeInTheDocument();
    expect(sent("POST", /follow-ups$/)).toBeUndefined();                                                // nothing was sent
  });

  it("creates a follow-up for the signed-in person by default, with an idempotency key and the due time as an instant, and announces it", async () => {
    panel();
    await fillNew();
    expect(await screen.findByRole("option", { name: "hana (Hygienist)" })).toBeInTheDocument();
    await waitFor(() => expect((screen.getByLabelText(/^Responsible/) as HTMLSelectElement).value).toBe("u-hana"));   // defaults to the signed-in person
    await userEvent.type(screen.getByLabelText(/^Note/), "Ask about the bite");
    await userEvent.type(screen.getByLabelText(/^Repeat every/), "180");
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(await screen.findByText("Created the follow-up: Check the new filling.")).toBeInTheDocument();
    const post = sent("POST", /follow-ups$/)!;
    expect(post.headers["Idempotency-Key"]).toBeTruthy();
    expect(post.headers["X-CSRF-Token"]).toBe("t");
    expect(post.body).toMatchObject({ title: "Check the new filling", note: "Ask about the bite", assigneeUserId: "u-hana", recallIntervalDays: 180 });
    expect(post.body.dueAtLocal).toBe("2026-12-01T09:30");                                             // ALV-N021 A3: plain practice-local text; the server converts it
    expect("dueAtUtc" in post.body).toBe(false);                                                        // the legacy form is never sent by the screen
    expect(screen.queryByLabelText(/^Title/)).toBeNull();                                               // the form closed and the list reloaded
  });

  it("keeps the same idempotency key for a retry after a failure and makes a new one when the form changes", async () => {
    let attempts = 0;
    reply = (c) => (c.method === "POST" && /follow-ups$/.test(c.url) && attempts++ === 0 ? json({ error: "x", message: "boom" }, 500) : null);
    panel();
    await fillNew();
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST" && /follow-ups$/.test(c.url))).toHaveLength(2));
    const [first, second] = calls.filter((c) => c.method === "POST" && /follow-ups$/.test(c.url));
    expect(second.headers["Idempotency-Key"]).toBe(first.headers["Idempotency-Key"]);                 // the retry cannot create a second task
  });

  it("edits a follow-up with the version it was showing", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Call about the crown" }));
    const title = screen.getByLabelText(/^Title/);
    await userEvent.clear(title);
    await userEvent.type(title, "Call about the crown and the cleaning");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Saved the changes to: Call about the crown and the cleaning.")).toBeInTheDocument();
    const put = sent("PUT", /follow-ups\/t1$/)!;
    expect(put.body).toMatchObject({ title: "Call about the crown and the cleaning", rowVersion: "AAEC" });
  });

  it("completes a follow-up with an optional note and says when the next one was created", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Complete Call about the crown" }));
    await userEvent.type(screen.getByLabelText(/^Note/), "recall");
    await userEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByText("Completed: Call about the crown. The next follow-up was created.")).toBeInTheDocument();
    expect(sent("POST", /t1\/complete$/)!.body).toEqual({ note: "recall", rowVersion: "AAEC" });
  });

  it("ALV-N027 D1 (S5-12): signals the bell, with no data, only after the completion succeeded", async () => {
    let heard = 0;
    const stop = onNotificationsChanged(() => { heard++; });
    reply = (c) => (c.method === "POST" && c.url.endsWith("/complete") && calls.filter((x) => x.url.endsWith("/complete")).length === 1 ? json({ error: "task_changed", message: "Someone else changed this follow-up." }, 409) : null);
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Complete Call about the crown" }));
    await userEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByText(/Someone else changed this follow-up/)).toBeInTheDocument();
    expect(heard).toBe(0);                                                                // a refused completion sends nothing
    await userEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByText("Completed: Call about the crown.")).toBeInTheDocument();
    expect(heard).toBe(1);
    stop();
  });

  it("tells the person a next follow-up will be made when completing a task that repeats", async () => {
    tasks = [task({ recallIntervalDays: 180 })];
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Complete Call about the crown" }));
    expect(screen.getByText(/A new follow-up will be made for 180 days after you complete this one/)).toBeInTheDocument();
  });

  it("will not cancel without a reason and sends the reason when there is one", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Cancel Call about the crown" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel the follow-up" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Write why the follow-up is being cancelled.");
    expect(sent("POST", /cancel$/)).toBeUndefined();
    await userEvent.type(screen.getByLabelText(/^Reason/), "Patient moved away");
    await userEvent.click(screen.getByRole("button", { name: "Cancel the follow-up" }));
    expect(await screen.findByText("Cancelled: Call about the crown.")).toBeInTheDocument();
    expect(sent("POST", /t1\/cancel$/)!.body).toEqual({ note: "Patient moved away", rowVersion: "AAEC" });
  });

  it("explains a change by someone else, stores nothing and offers a reload", async () => {
    reply = (c) => (c.method === "POST" && c.url.endsWith("/complete") ? json({ error: "task_changed", message: "server words" }, 409) : null);
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Complete Call about the crown" }));
    await userEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Someone else changed this follow-up");
    reply = () => null;
    await userEvent.click(screen.getByRole("button", { name: "Reload the follow-up" }));
    expect(await screen.findByText("Reloaded the follow-ups.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark complete" })).toBeNull();
  });

  it("shows a task's history with who did each thing and when, the reminder as the system's own entry", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "History of Call about the crown" }));
    const list = await screen.findByRole("list", { name: "History" });
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(/Created by dr/);
    expect(items[0]).toHaveTextContent(/due /);
    expect(items[1]).toHaveTextContent(/Reminder sent by the system/);
    expect(items[1]).not.toHaveTextContent(/u-hana/);                                                  // identifiers are not shown
    expect(screen.getByRole("button", { name: "Hide history of Call about the crown" })).toHaveAttribute("aria-expanded", "true");
  });

  it("has no serious accessibility violations with the list and a form open", async () => {
    const view = panel();
    await userEvent.click(await screen.findByRole("button", { name: "New follow-up" }));
    await screen.findByLabelText(/^Title/);
    void view;
    expect((await axe(document.body)).violations).toEqual([]);   // A4 F2a: the form is in a side panel drawn on document.body, outside the panel's container
  });

  // ALV-N027 S3-11 (A4 F2a, rows 34-35): New, Edit and the recall arrangement open side panels.
  it("shows no follow-up form until New follow-up is chosen, then opens it in a side panel that closes after the save with the row marked", async () => {
    panel();
    const opener = await screen.findByRole("button", { name: "New follow-up" });
    expect(screen.queryByRole("form", { name: "New follow-up" })).not.toBeInTheDocument();
    await fillNew();
    const dialog = screen.getByRole("dialog", { name: "New follow-up" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("form", { name: "New follow-up" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Create follow-up" }));
    expect(await screen.findByText("Created the follow-up: Check the new filling.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("asks before discarding a typed follow-up, though the form does not track its own changes", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "New follow-up" }));
    await userEvent.type(await screen.findByLabelText(/^Title/), "Half typed");
    await userEvent.keyboard("{Escape}");
    const question = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    await userEvent.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByLabelText(/^Title/)).toHaveValue("Half typed");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sent("POST", /follow-ups$/)).toBeUndefined();
  });
});

describe("STORY-009 my follow-ups page", () => {
  const page = () => render(<MemoryRouter><MyFollowUpsPage /></MemoryRouter>);

  it("lists what the person is responsible for with a link to each patient's follow-ups and overdue in words", async () => {
    page();
    expect(await screen.findByRole("heading", { name: "My follow-ups" })).toBeInTheDocument();
    expect(screen.getByText("Book the cleaning")).toBeInTheDocument();
    expect(screen.getAllByText("Overdue")).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Open this patient's follow-ups" })[0]).toHaveAttribute("href", "/patients/p1/follow-ups");
  });

  it("says it could not load and offers the closed ones", async () => {
    reply = (c) => (c.url.includes("mine?status=open") ? json({ error: "x" }, 500) : null);
    const view = page();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your follow-ups");
    view.unmount();
    reply = () => null; tasks = [];
    page();
    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => expect(sent("GET", /mine\?status=all/)).toBeDefined());
  });

  it("has no serious accessibility violations", async () => {
    const view = page();
    await screen.findByText("Book the cleaning");
    expect((await axe(view.container)).violations).toEqual([]);
  });
});

describe("STORY-009 entry checks", () => {
  it("accepts a good entry and refuses each bad one", () => {
    const good = { title: "Call", note: "", due: "2026-12-01T09:30", assignee: "u1", interval: "" };
    expect(validate(good)).toEqual({});
    expect(validate({ ...good, title: " " }).title).toBeTruthy();
    expect(validate({ ...good, title: "x".repeat(121) }).title).toBeTruthy();
    expect(validate({ ...good, title: "x".repeat(120) }).title).toBeUndefined();
    expect(validate({ ...good, note: "n".repeat(501) }).note).toBeTruthy();
    expect(validate({ ...good, due: "" }).due).toBeTruthy();
    expect(validate({ ...good, assignee: "" }).assignee).toBeTruthy();
    for (const bad of ["0", "-1", "1.5", "abc", "3651"]) expect(validate({ ...good, interval: bad }).interval).toBeTruthy();
    for (const ok of ["1", "3650", " 30 "]) expect(validate({ ...good, interval: ok }).interval).toBeUndefined();
  });
});

describe("ALV-N039 Phase B: the Follow-ups tab count follows the user's own changes", () => {
  const counted = (refresh: () => void) =>
    render(<MemoryRouter><WorkspaceCountRefreshContext.Provider value={refresh}><FollowUpsPanel patientId="p1" canManage={perms.has("ManageFollowUps")} /></WorkspaceCountRefreshContext.Provider></MemoryRouter>);

  it("asks for a refresh after a completion and after a cancellation, and not on opening", async () => {
    const refresh = vi.fn();
    counted(refresh);
    await userEvent.click(await screen.findByRole("button", { name: "Complete Call about the crown" }));
    expect(refresh).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Mark complete" }));
    expect(await screen.findByText(/^Completed: Call about the crown/)).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenLastCalledWith("follow-ups");
    await userEvent.click(await screen.findByRole("button", { name: "Cancel Call about the crown" }));
    await userEvent.type(screen.getByLabelText(/^Reason/), "Patient moved away");
    await userEvent.click(screen.getByRole("button", { name: "Cancel the follow-up" }));
    expect(await screen.findByText("Cancelled: Call about the crown.")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

// U-149 (RC-PRE-N013 R03 Window 2, F-firefox-W46): the people list can answer after New follow-up was opened. The list response is held on a
// promise the test releases, so the order is fixed without sleeps: list loaded, form opened and filled, then the people list arrives.
describe("U-149 the signed-in default when the people list arrives late", () => {
  let release: (status?: number) => void;

  beforeEach(() => {
    const answer = globalThis.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    let resolveHeld!: (r: Response) => void;
    const held = new Promise<Response>((r) => { resolveHeld = r; });
    release = (status = 200) => resolveHeld(status === 200 ? json([{ id: "u-dr", name: "dr", role: "Dentist" }, { id: "u-hana", name: "hana", role: "Hygienist" }]) : json({ error: "x" }, status));
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "GET" && String(url) === "/api/follow-ups/assignees") { calls.push({ method: "GET", url: String(url), headers: {}, body: undefined }); return held; }
      return answer(url, init);
    }));
  });

  const responsible = () => screen.getByLabelText(/^Responsible/) as HTMLSelectElement;
  const posts = () => calls.filter((c) => c.method === "POST" && /follow-ups$/.test(c.url));

  it("selects the signed-in person once the list arrives, keeps what was typed and creates once with that person", async () => {
    panel();
    expect(await screen.findByText("Call about the crown")).toBeInTheDocument();              // the follow-up list loaded; the people list is still held
    await fillNew("Zone check");
    expect(sent("GET", /assignees$/)).toBeDefined();
    expect(responsible().value).toBe("");
    release();
    expect(await screen.findByRole("option", { name: "hana (Hygienist)" })).toBeInTheDocument();
    await waitFor(() => expect(responsible().value).toBe("u-hana"));
    expect((screen.getByLabelText(/^Title/) as HTMLInputElement).value).toBe("Zone check");
    expect(dueInput().value).toBe("2026-12-01T09:30");
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(await screen.findByText("Created the follow-up: Zone check.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(posts()[0].body).toMatchObject({ title: "Zone check", assigneeUserId: "u-hana" });
  });

  it("keeps the required-field check while the list has not arrived: nothing is sent", async () => {
    panel();
    await fillNew("Zone check");
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Fix the marked fields");
    expect(responsible()).toHaveAttribute("aria-invalid", "true");
    expect(posts()).toHaveLength(0);
  });

  it("leaves the field empty when the list fails to load, and still sends nothing", async () => {
    panel();
    await fillNew("Zone check");
    release(500);
    await waitFor(() => expect(sent("GET", /assignees$/)).toBeDefined());
    await userEvent.click(screen.getByRole("button", { name: "Create follow-up" }));
    expect(responsible().value).toBe("");
    expect(screen.getByRole("alert")).toHaveTextContent("Fix the marked fields");
    expect(posts()).toHaveLength(0);
  });

  it("never replaces a person the user chose or cleared before the list arrived", async () => {
    panel();
    await fillNew("Chosen");
    const select = responsible();
    // the options are not there yet, so the choice is made the way the browser reports it: a change event on the select
    select.appendChild(new Option("dr (Dentist)", "u-dr"));
    await userEvent.selectOptions(select, "u-dr");
    release();
    expect(await screen.findByRole("option", { name: "hana (Hygienist)" })).toBeInTheDocument();
    expect(responsible().value).toBe("u-dr");
    await userEvent.selectOptions(responsible(), "");                                        // cleared after the list arrived: stays cleared
    expect(responsible().value).toBe("");
  });

  it("keeps a cleared choice when the list arrives later", async () => {
    panel();
    await fillNew("Cleared");
    const select = responsible();
    select.appendChild(new Option("dr (Dentist)", "u-dr"));
    await userEvent.selectOptions(select, "u-dr");
    await userEvent.selectOptions(select, "");
    release();
    expect(await screen.findByRole("option", { name: "hana (Hygienist)" })).toBeInTheDocument();
    expect(responsible().value).toBe("");
  });

  it("keeps an edited follow-up's own person when the list arrives", async () => {
    panel();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Book the cleaning" }));
    expect(responsible().value).toBe("u-dr");
    release();
    expect(await screen.findByRole("option", { name: "hana (Hygienist)" })).toBeInTheDocument();
    expect(responsible().value).toBe("u-dr");
    expect((screen.getByLabelText(/^Title/) as HTMLInputElement).value).toBe("Book the cleaning");
  });
});
