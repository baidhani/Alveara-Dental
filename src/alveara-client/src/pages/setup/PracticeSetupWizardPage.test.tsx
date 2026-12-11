import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationProvider } from "../../components/Notification";
import { AuthProvider } from "../../contexts/AuthContext";
import { signedInSession } from "../../test/signedInSession";
import { ConfigurationHubPage } from "../ConfigurationHubPage";
import { DashboardPage } from "../DashboardPage";
import { NOT_OWNER, PracticeSetupWizardPage } from "./PracticeSetupWizardPage";

/**
 * ALV-N034 (brief rev4 section 3, acceptance 7 and 8; Part A R02 focus points 1 and 2): the EXISTING tabs rendered inside the wizard. A dropped
 * response reaches the reload-and-compare BEFORE any retry; the staff retry carries the same Idempotency-Key; the same tab in manual Practice
 * Configuration keeps its old behaviour. A fake server keeps state, so "the POST committed but its answer was lost" is real. Disposable data only.
 */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

interface Call { method: string; url: string; headers: Record<string, string>; body: Record<string, unknown> | null }

function fakeServer(opts: { owner?: boolean; setup?: { state: string; lastStep: number | null }; operatories?: unknown[]; types?: unknown[];
  drop?: (c: Call) => "commit-and-drop" | "drop-before" | null; staffUsers?: { id: string; username: string; role: string }[] } = {}) {
  const calls: Call[] = [];
  let setup = { startedAtUtc: null, completedAtUtc: null, dismissedAtUtc: null, ...(opts.setup ?? { state: "InProgress", lastStep: 4 }) };
  const operatories = [...(opts.operatories ?? [])] as Record<string, unknown>[];
  const types = [...(opts.types ?? [])] as Record<string, unknown>[];
  const staff: Record<string, unknown>[] = [];
  const users = [...(opts.staffUsers ?? [])];
  const keys = new Map<string, Record<string, unknown>>();
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    const call: Call = { method, url, headers: { ...(init.headers as Record<string, string> ?? {}) }, body: init.body ? JSON.parse(String(init.body)) : null };
    calls.push(call);
    const drop = opts.drop?.(call) ?? null;
    if (drop === "drop-before") throw new TypeError("Failed to fetch");
    let answer: Response;
    if (url.includes("/api/auth/permissions")) answer = json(signedInSession({ username: "owner", role: "Admin", permissions: ["ManagePracticeConfiguration", "ManageUsers"], isPracticeOwner: opts.owner ?? true, practiceOwnerExists: true, mustChangePassword: false }));
    else if (url.includes("/api/auth/csrf-token")) answer = json({ token: "csrf" });
    else if (url.includes("/api/setup-wizard")) {
      if (opts.owner === false) answer = json({ error: "not_practice_owner", message: "no" }, 403);
      else {
        if (method === "PUT") setup = { ...setup, state: call.body!.action === "finish" ? "Completed" : call.body!.action === "dismiss" ? "Dismissed" : "InProgress", lastStep: (call.body!.step as number) ?? setup.lastStep };
        answer = json(setup);
      }
    } else if (url.includes("/api/config/locations")) answer = json([{ id: "l1", name: "Main", isActive: true, rowVersion: "lv" }]);
    else if (url.includes("/api/config/operatories") && method === "POST") {
      const row = { id: `o${operatories.length + 1}`, locationId: "l1", name: call.body!.name, isActive: true, rowVersion: "ov" };
      operatories.push(row);
      answer = json(row, 201);
    } else if (url.includes("/api/config/operatories")) answer = json(operatories);
    else if (url.includes("/api/config/appointment-types") && method === "POST") {
      if (types.some((t) => String(t.name).toLowerCase() === String(call.body!.name).toLowerCase())) answer = json({ error: "appointment_type_name_taken", message: "taken" }, 409);
      else { const row = { id: "t1", name: call.body!.name, defaultDurationMinutes: call.body!.defaultDurationMinutes, isActive: true, rowVersion: "tv" }; types.push(row); answer = json(row, 201); }
    } else if (url.includes("/api/config/appointment-types")) answer = json(types);
    else if (url.includes("/api/config/staff-members")) {
      const b = call.body!;
      const key = call.headers["Idempotency-Key"];
      const replay = keys.get(key);
      if (replay) { answer = json({ status: "already_created", ...replay }); return answer; }   // the server replays by key alone
      if (users.some((u) => u.username === b.username)) { answer = json({ error: "username_taken", message: "That username is already in use." }, 409); return answer; }
      const id = `s${staff.length + 1}`;
      keys.set(key, { staffProfileId: id, userAccountId: `u-${id}`, username: b.username, role: b.role });
      // ALV-N035: the server derives the display name from the separate names
      staff.push({ id, displayName: `${b.firstName} ${b.lastName}`, firstName: b.firstName, middleInitial: b.middleInitial, lastName: b.lastName, jobTitle: b.jobTitle,
        userAccountId: `u-${id}`, isActive: true, rowVersion: "sv" });
      users.push({ id: `u-${id}`, username: String(b.username), role: String(b.role) });
      answer = json({ staffProfileId: id, userAccountId: `u-${id}`, username: b.username, role: b.role, temporaryPassword: "Temp-Pass-1" }, 201);
    } else if (url.includes("/api/config/staff")) answer = json(staff);
    else if (url.includes("/api/auth/users") || url.match(/\/api\/auth$/) || url.includes("/api/users")) answer = json(users.map((u) => ({ ...u, isDisabled: false, mfaEnabled: false, sessionTimeoutMinutes: 30, createdAtUtc: "2030-01-01T00:00:00Z" })));
    else if (url.includes("/api/practice-owner")) answer = json({ owner: null });
    else answer = json([]);
    if (drop === "commit-and-drop") throw new TypeError("Failed to fetch");   // the server did the work; the answer never arrived
    return answer;
  }));
  return { calls, operatories, types, staff };
}

function renderAt(path: string) {
  render(
    <AuthProvider><NotificationProvider><MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/setup-wizard" element={<PracticeSetupWizardPage />} />
        <Route path="/admin/configuration" element={<ConfigurationHubPage />} />
      </Routes>
    </MemoryRouter></NotificationProvider></AuthProvider>
  );
}

const writes = (calls: Call[], part: string) => calls.filter((c) => c.method !== "GET" && c.url.includes(part));
const index = (calls: Call[], pred: (c: Call) => boolean) => calls.findIndex(pred);

async function addThrough(noun: string, values: Record<string, string>) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: `Add ${noun}` }));
  const form = within(await screen.findByRole("form", { name: new RegExp(noun) }));
  for (const [label, value] of Object.entries(values)) {
    const box = form.getByLabelText(new RegExp(label));
    await user.clear(box);
    await user.type(box, value);
  }
  await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
  return { user, form };
}

describe("ALV-N034 wizard: a reused tab's lost response is reconciled before any retry", () => {
  it("operatory (step 4): the POST committed but its answer was lost -> reload first, confirmed save, no second POST", async () => {
    const server = fakeServer({ drop: (c) => (c.method === "POST" && c.url.includes("/api/config/operatories") ? "commit-and-drop" : null) });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 4/ });
    await addThrough("operatory", { "Operatory name": "Room 1" });
    await screen.findByText("Added the operatory.");
    const post = index(server.calls, (c) => c.method === "POST" && c.url.includes("/operatories"));
    const reload = index(server.calls, (c) => c.method === "GET" && c.url.includes("/api/config/operatories?includeInactive=true"));
    expect(post).toBeGreaterThan(-1);
    expect(reload).toBeGreaterThan(post);                 // the reload-and-compare ran after the lost answer...
    expect(writes(server.calls, "/operatories")).toHaveLength(1);   // ...and nothing was sent again
    expect(server.operatories).toHaveLength(1);
  });

  it("the same tab in manual Practice Configuration keeps its current behaviour: the connection message, no reconcile", async () => {
    const server = fakeServer({ drop: (c) => (c.method === "POST" && c.url.includes("/api/config/operatories") ? "commit-and-drop" : null) });
    renderAt("/admin/configuration?tab=operatories");
    await addThrough("operatory", { "Operatory name": "Room 1" });
    expect(await screen.findByText("Could not save the operatory. Check your connection and try again.")).toBeInTheDocument();
    expect(server.calls.some((c) => c.url.includes("/api/config/operatories?includeInactive=true"))).toBe(false);
    expect(screen.queryByText("Added the operatory.")).toBeNull();
  });

  it("not found after a lost request: says it was not saved, and only then the retry is the first real write", async () => {
    let dropped = false;
    const server = fakeServer({ drop: (c) => (c.method === "POST" && c.url.includes("/operatories") && !dropped ? ((dropped = true), "drop-before") : null) });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 4/ });
    const { user, form } = await addThrough("operatory", { "Operatory name": "Room 2" });
    expect(await screen.findByText("The operatory was not saved. You can save it again.")).toBeInTheDocument();
    expect(index(server.calls, (c) => c.url.includes("/operatories?includeInactive=true"))).toBeGreaterThan(-1);
    await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
    await screen.findByText("Added the operatory.");
    expect(server.operatories).toHaveLength(1);
  });

  it("lost answer AND failed reload: the outcome stays pending; the next Save re-checks and sends no second write", async () => {
    let reloadFailures = 1;
    const server = fakeServer({ drop: (c) => {
      if (c.method === "POST" && c.url.includes("/api/config/operatories")) return "commit-and-drop";
      if (c.url.includes("/operatories?includeInactive=true") && reloadFailures > 0) { reloadFailures -= 1; return "drop-before"; }
      return null;
    } });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 4/ });
    const { user, form } = await addThrough("operatory", { "Operatory name": "Room 3" });
    expect(await screen.findByText(/Could not check whether the operatory was saved/)).toBeInTheDocument();
    expect(writes(server.calls, "/operatories")).toHaveLength(1);
    await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
    await screen.findByText("Added the operatory.");
    expect(writes(server.calls, "/operatories")).toHaveLength(1);   // the second Save only re-ran the check
    expect(server.operatories).toHaveLength(1);
  });

  it("same-name record with different details (step 5) is a conflict: never shown as saved, nothing written", async () => {
    const server = fakeServer({ setup: { state: "InProgress", lastStep: 5 }, types: [{ id: "t0", name: "Exam", defaultDurationMinutes: 30, isActive: true, rowVersion: "tv" }] });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 5/ });
    await addThrough("appointment type", { "Appointment type name": "Exam", "Default duration": "45" });
    expect(await screen.findByText(/An appointment type named Exam already exists with different details\. Nothing was saved\./)).toBeInTheDocument();
    expect(screen.queryByText("Added the appointment type.")).toBeNull();
    expect(server.types).toEqual([{ id: "t0", name: "Exam", defaultDurationMinutes: 30, isActive: true, rowVersion: "tv" }]);
    expect(writes(server.calls, "/appointment-types")).toHaveLength(1);
  });

  it("staff (step 2): a lost request is checked first, and the retry carries the SAME Idempotency-Key", async () => {
    let dropped = false;
    const server = fakeServer({ setup: { state: "InProgress", lastStep: 2 }, drop: (c) => (c.url.includes("/staff-members") && !dropped ? ((dropped = true), "drop-before") : null) });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 2/ });
    const { user, form } = await addThrough("staff member", { "First name": "Test", "Last name": "Hygienist", "^Phone": "555-010-4000", "Username": "test.hyg" });
    await user.selectOptions(form.getByLabelText(/^Role/), "Hygienist");
    await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
    expect(await screen.findByText("The staff member was not saved. You can save it again.")).toBeInTheDocument();
    await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
    await screen.findByTestId("temporary-password");
    const posts = writes(server.calls, "/staff-members");
    expect(posts).toHaveLength(2);
    expect(posts[0].headers["Idempotency-Key"]).toMatch(/^staff-member:[0-9a-f-]{36}$/);   // the wizard's own per-submission key
    expect(posts[1].headers["Idempotency-Key"]).toBe(posts[0].headers["Idempotency-Key"]);
    expect(index(server.calls, (c) => c.method === "GET" && c.url.includes("/api/config/staff?includeInactive=true"))).toBeLessThan(index(server.calls, (c) => c === posts[1]));
    expect(server.staff).toHaveLength(1);
  });
});

describe("ALV-N034 wizard: staff, same Practice Owner, same username", () => {
  it("a fresh submission with different details gets a NEW key and is shown as a conflict; nothing is created", async () => {
    const server = fakeServer({ setup: { state: "InProgress", lastStep: 2 } });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 2/ });
    const user = userEvent.setup();
    async function submit(firstName: string, role: string) {
      await user.click(await screen.findByRole("button", { name: "Add staff member" }));
      const form = within(await screen.findByRole("form", { name: /staff member/ }));
      await user.type(form.getByLabelText(/First name/), firstName);   // ALV-N035: separate names
      await user.type(form.getByLabelText(/Last name/), "Person");
      await user.type(form.getByLabelText(/^Phone/), "555-010-4001");
      await user.type(form.getByLabelText(/Username/), "same.user");
      await user.selectOptions(form.getByLabelText(/^Role/), role);
      await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
    }
    await submit("First", "Hygienist");
    await user.click(await screen.findByRole("button", { name: "Done, hide the password" }));
    await submit("Second", "Assistant");
    expect(await screen.findByText(/A staff member named same\.user already exists with different details\. Nothing was saved\./)).toBeInTheDocument();
    const posts = writes(server.calls, "/staff-members");
    expect(posts).toHaveLength(2);
    expect(posts[1].headers["Idempotency-Key"]).not.toBe(posts[0].headers["Idempotency-Key"]);
    expect(server.staff).toHaveLength(1);
  });

  it("manual Practice Configuration keeps the username-derived key", async () => {
    const server = fakeServer();
    renderAt("/admin/configuration?tab=staff");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add staff member" }));
    const form = within(await screen.findByRole("form", { name: /staff member/ }));
    await user.type(form.getByLabelText(/First name/), "Manual");   // ALV-N035: separate names
    await user.type(form.getByLabelText(/Last name/), "Person");
    await user.type(form.getByLabelText(/^Phone/), "555-010-4002");
    await user.type(form.getByLabelText(/Username/), "manual.user");
    await user.selectOptions(form.getByLabelText(/^Role/), "Hygienist");
    await user.click(form.getByRole("button", { name: /^(Save|Add)/ }));
    await screen.findByTestId("temporary-password");
    expect(writes(server.calls, "/staff-members")[0].headers["Idempotency-Key"]).toBe("staff-member:manual.user");
  });
});

describe("ALV-N034 wizard: progress, entry points and refusal", () => {
  it("resumes at the last visited step recorded by the server and records each step visited", async () => {
    const server = fakeServer({ setup: { state: "Dismissed", lastStep: 5 } });
    renderAt("/setup-wizard");
    await screen.findByRole("region", { name: /Step 5/ });
    expect(writes(server.calls, "/api/setup-wizard")[0].body).toEqual({ action: "visit", step: 5 });
    await userEvent.setup().click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("region", { name: /Step 6/ });
  });

  it("anyone but the Practice Owner is refused with the explanation", async () => {
    fakeServer({ owner: false });
    renderAt("/setup-wizard");
    expect(await screen.findByText(NOT_OWNER)).toBeInTheDocument();
  });

  it("the dashboard opens the wizard while NotStarted (opening records step 1, so it happens once)", async () => {
    fakeServer({ setup: { state: "NotStarted", lastStep: null } });
    renderAt("/");
    await screen.findByRole("region", { name: /Step 1/ });
  });

  it("the dashboard shows Continue practice setup while InProgress", async () => {
    fakeServer({ setup: { state: "InProgress", lastStep: 3 } });
    renderAt("/");
    expect(await screen.findByRole("link", { name: "Continue practice setup" })).toBeInTheDocument();
  });

  it("after a dismissal Practice Configuration offers Open guided setup", async () => {
    fakeServer({ setup: { state: "Dismissed", lastStep: 3 } });
    renderAt("/admin/configuration");
    expect(await screen.findByRole("link", { name: "Open guided setup" })).toBeInTheDocument();
  });

  it("Finish on the review step completes setup", async () => {
    const server = fakeServer({ setup: { state: "InProgress", lastStep: 7 } });
    renderAt("/setup-wizard");
    await userEvent.setup().click(await screen.findByRole("button", { name: "Finish setup" }));
    await waitFor(() => expect(writes(server.calls, "/api/setup-wizard").map((c) => c.body!.action)).toContain("finish"));
  });
});
