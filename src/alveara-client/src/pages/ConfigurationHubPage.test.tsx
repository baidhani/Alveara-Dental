import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { ConfigurationHubPage } from "./ConfigurationHubPage";
import { validateWindows } from "./configuration/availabilityRules";
import type { WindowRow } from "./configuration/availabilityRules";
import { addDaysToDate, practiceToday } from "../time/practiceTime";
import { formatDateOnly } from "../components/dateOnly";
import { NotificationProvider } from "../components/Notification";
import { AuthProvider } from "../contexts/AuthContext";  // ALV-N020: the staff tab reads the signed-in permissions, as in the app
import { signedInSession } from "../test/signedInSession";
import { getRenderDateFormat } from "../time/dateFormat";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** ALV-N027 S3-11 (A4 F3c, row 53): "Add blocked time" opens the blocked-time form in a side panel; opened here when it is not open yet. */
async function openBlock() {
  if (screen.queryByRole("form", { name: "Add blocked time" })) return;
  await userEvent.click(await screen.findByRole("button", { name: "Add blocked time" }));
  await screen.findByRole("form", { name: "Add blocked time" });
}
const blockForm = () => within(screen.getByRole("form", { name: "Add blocked time" }));
const provider = { id: "p1", staffProfileId: "s1", displayName: "Dr. Rivera", specialty: "Dentistry", isActive: true, rowVersion: "v" };

function stubApi(overrides: Record<string, (init?: RequestInit) => Response> = {}) {
  const fetchMock = vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    for (const [fragment, handler] of Object.entries(overrides)) {
      if (u.includes(fragment)) return Promise.resolve(handler(init));
    }
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "csrf" }));
    if (u.includes("/api/config/practice")) {
      return Promise.resolve(jsonResponse({ id: null, name: null, phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: false, rowVersion: null }));
    }
    if (u.includes("/api/config/locations")) return Promise.resolve(jsonResponse([]));
    if (u.includes("/api/config/providers/p1/availability")) return Promise.resolve(jsonResponse({ revision: 3, windows: [{ dayOfWeek: 2, startLocal: "09:00", endLocal: "17:00" }] }));
    if (u.includes("/api/config/providers/p1/blocked-time")) return Promise.resolve(jsonResponse([]));
    if (u.includes("/api/config/providers")) return Promise.resolve(jsonResponse([provider]));
    if (u.includes("/api/config/scheduling")) {
      return Promise.resolve(
        jsonResponse({
          timeZoneId: "America/Chicago", activeLocationId: "l1", activeLocationName: "Main Office",
          providers: [{ providerId: "p1", displayName: "Dr. Rivera", specialty: "Dentistry", weeklyAvailability: [{ dayOfWeek: 2, startLocal: "09:00", endLocal: "17:00" }] }],
          operatories: [{ id: "o1", name: "Op 1" }],
          appointmentTypes: [{ id: "t1", name: "Exam", defaultDurationMinutes: 30 }],
        })
      );
    }
    return Promise.resolve(jsonResponse([]));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderHub() {
  return render(
    <NotificationProvider>
      <AuthProvider>
        <MemoryRouter><ConfigurationHubPage /></MemoryRouter>
      </AuthProvider>
    </NotificationProvider>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ConfigurationHubPage (ALV-N003)", () => {
  it("shows every configuration section as a tab and starts on practice information", async () => {
    stubApi();
    renderHub();
    for (const name of ["Practice", "Staff", "Providers", "Operatories", "Appointment types", "Availability", "Scheduling preview"]) {
      expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByLabelText("Practice name")).toBeInTheDocument();
    // Time zone and currency are reflected read-only from the deployment, never editable here.
    expect(screen.getByLabelText("Time zone")).toHaveValue("America/Chicago");
    expect(screen.getByLabelText("Time zone")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Currency")).toHaveValue("USD");
  });

  it("surfaces permission-denied rather than a blank or generic error when the server returns 403", async () => {
    stubApi({ "/api/config/practice": () => jsonResponse({ error: "permission_denied", required: "ManagePracticeConfiguration" }, 403) });
    renderHub();
    expect(await screen.findAllByText(/don't have permission/i)).not.toHaveLength(0);
  });

  it("asks before discarding unsaved practice edits when switching tabs, and stays put if declined", async () => {
    stubApi();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderHub();
    await userEvent.type(await screen.findByLabelText("Practice name"), "Alveara");
    await waitFor(() => expect(screen.getByText("Unsaved changes")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("tab", { name: "Staff" }));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Practice name")).toHaveValue("Alveara");

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("tab", { name: "Staff" }));
    expect(screen.getByRole("tab", { name: "Staff" })).toHaveAttribute("aria-selected", "true");
  });

  it("requires a practice name before saving and sends the version it read", async () => {
    const fetchMock = stubApi({
      "/api/config/practice": (init) =>
        init?.method === "PUT"
          ? jsonResponse({ id: "x", name: "Alveara", phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: true, rowVersion: "v2" })
          : jsonResponse({ id: null, name: null, phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: false, rowVersion: null }),
    });
    renderHub();
    const save = await screen.findByRole("button", { name: "Save practice information" });
    expect(save).toBeDisabled(); // nothing to save yet

    await userEvent.type(screen.getByLabelText("Phone"), "555");
    await userEvent.click(save);
    expect(await screen.findByText("Practice name is required.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PUT")).toBe(false);

    await userEvent.type(screen.getByLabelText("Practice name"), "Alveara");
    await userEvent.click(save);
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
      expect(put).toBeDefined();
      expect(JSON.parse((put![1] as RequestInit).body as string)).toMatchObject({ name: "Alveara", phone: "555", rowVersion: null });
    });
  });

  it("shows the visit workflow settings once the practice exists and saves both with the version it read (ALV-N021 A2, OD-03, OD-04)", async () => {
    const practice = { id: "x", name: "Alveara", phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: true, rowVersion: "v1" };
    const fetchMock = stubApi({
      "/api/config/visit-workflow": () => jsonResponse({ ...practice, rowVersion: "v2", confirmationRequired: false, markReadyRequired: true }),
      "/api/config/practice": () => jsonResponse({ ...practice, confirmationRequired: true, markReadyRequired: true }),
    });
    renderHub();
    const form = within(await screen.findByRole("form", { name: "Visit workflow" }));
    const confirm = form.getByRole("checkbox", { name: /Confirm before check-in/ });
    const ready = form.getByRole("checkbox", { name: /Mark ready before seating/ });
    expect(confirm).toBeChecked();
    expect(ready).toBeChecked();
    const save = form.getByRole("button", { name: "Save visit workflow" });
    expect(save).toBeDisabled();
    expect(form.getByText("Changes apply from the next move; visits already moved stay as they are.")).toBeInTheDocument();

    await userEvent.click(confirm);
    await userEvent.click(save);
    expect(await screen.findByText("Visit workflow saved. It applies from the next move.")).toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([u]) => String(u).includes("/api/config/visit-workflow"));
    expect((put![1] as RequestInit).method).toBe("PUT");
    expect(JSON.parse((put![1] as RequestInit).body as string)).toEqual({ confirmationRequired: false, markReadyRequired: true, rowVersion: "v1" });
    expect(confirm).not.toBeChecked();
    expect(save).toBeDisabled();
  });

  it("ALV-N027 slice 8: saves the practice date format with the version it read, then refreshes the identity so every screen uses it", async () => {
    const practice = { id: "x", name: "Alveara", phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: true, rowVersion: "v1", dateFormat: "MDY" };
    let identity = 0;
    const fetchMock = stubApi({
      "/api/auth/permissions": () => jsonResponse(signedInSession({ username: "u", role: "Administrator", permissions: [], practiceDateFormat: identity++ === 0 ? "MDY" : "DMY" })),
      "/api/config/practice/date-format": () => jsonResponse({ ...practice, rowVersion: "v2", dateFormat: "DMY" }),
      "/api/config/practice": () => jsonResponse(practice),
    });
    renderHub();
    const form = within(await screen.findByRole("form", { name: "Date format" }));
    expect(form.getByRole("radio", { name: /MM\/DD\/YYYY/ })).toBeChecked();
    const save = form.getByRole("button", { name: "Save date format" });
    expect(save).toBeDisabled();                                                                   // nothing changed yet
    expect(form.getByText(/Printed documents always show dates as 14 Mar 1985\./)).toBeInTheDocument();

    await userEvent.click(form.getByRole("radio", { name: /DD\/MM\/YYYY/ }));
    const identityCallsBefore = fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/auth/permissions")).length;
    await userEvent.click(save);
    expect(await screen.findByText("Date format saved. Printed documents are unchanged.")).toBeInTheDocument();
    const put = fetchMock.mock.calls.find(([u]) => String(u).includes("/api/config/practice/date-format"));
    expect((put![1] as RequestInit).method).toBe("PUT");
    expect(JSON.parse((put![1] as RequestInit).body as string)).toEqual({ dateFormat: "DMY", rowVersion: "v1" });
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/auth/permissions")).length).toBeGreaterThan(identityCallsBefore);   // the identity was refreshed
    await waitFor(() => expect(getRenderDateFormat()).toBe("DMY"));
  });

  it("ALV-N027 slice 8: a stale date-format save shows the conflict and changes nothing", async () => {
    const practice = { id: "x", name: "Alveara", phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: true, rowVersion: "v1", dateFormat: "MDY" };
    stubApi({
      "/api/config/practice/date-format": () => jsonResponse({ error: "concurrency_conflict", message: "Someone else changed this practice. Reload to see the current version.", entityType: "PracticeSettings", entityId: "x", currentRowVersion: "v9" }, 409),
      "/api/config/practice": () => jsonResponse(practice),
    });
    renderHub();
    const form = within(await screen.findByRole("form", { name: "Date format" }));
    await userEvent.click(form.getByRole("radio", { name: /YYYY-MM-DD/ }));
    await userEvent.click(form.getByRole("button", { name: "Save date format" }));
    expect(await form.findByRole("button", { name: /Reload/ })).toBeInTheDocument();
    expect(getRenderDateFormat()).toBe("MDY");
  });

  it("does not offer the visit workflow settings before the practice is saved", async () => {
    stubApi();
    renderHub();
    await screen.findByRole("button", { name: "Save practice information" });
    expect(screen.queryByRole("form", { name: "Visit workflow" })).not.toBeInTheDocument();
  });

  it("disables the practice form while a save is in flight, so its response cannot overwrite newer typing", async () => {
    let finish!: (r: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "csrf" }));
        if (u.includes("/api/config/practice")) {
          if (init?.method === "PUT") return new Promise<Response>((resolve) => (finish = resolve));
          return Promise.resolve(jsonResponse({ id: null, name: null, phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: false, rowVersion: null }));
        }
        return Promise.resolve(jsonResponse([]));
      })
    );
    renderHub();
    await userEvent.type(await screen.findByLabelText("Practice name"), "Alveara");
    await userEvent.click(screen.getByRole("button", { name: "Save practice information" }));

    await waitFor(() => expect(screen.getByLabelText("Practice name")).toBeDisabled());
    expect(screen.getByLabelText("Phone")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save practice information" })).toBeDisabled();

    await act(async () =>
      finish(jsonResponse({ id: "x", name: "Alveara", phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: true, rowVersion: "v2" }))
    );
    await waitFor(() => expect(screen.getByLabelText("Practice name")).toBeEnabled());
    expect(screen.getByLabelText("Practice name")).toHaveValue("Alveara");
  });

  // ALV-N027 slice 6 Part E (O-E7a; section 9 Amendment 01): each name keeps its meaning. The Practice tab shows the practice (PracticeSettings.Name); the preview's
  // "Active location" shows the location's own name and never the practice name.
  it("Part E (O-E7a): the practice name and a location's own name are shown as what they are", async () => {
    stubApi({
      "/api/config/practice": () => jsonResponse({ id: "x", name: "Baghdad Test Dental", phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: true, rowVersion: "v1" }),
      "/api/config/scheduling": () => jsonResponse({ timeZoneId: "America/Chicago", activeLocationId: "l1", activeLocationName: "Mansor White Dental", providers: [], operatories: [{ id: "o1", name: "Op 1" }], appointmentTypes: [] }),
    });
    renderHub();
    await waitFor(() => expect(screen.getByLabelText("Practice name")).toHaveValue("Baghdad Test Dental"));
    await userEvent.click(screen.getByRole("tab", { name: "Scheduling preview" }));
    expect(await screen.findByText(/Active location: Mansor White Dental/)).toBeInTheDocument();
    expect(screen.getByRole("tabpanel").textContent).not.toContain("Baghdad Test Dental");
  });

  it("previews exactly what scheduling will be offered, from the scheduling read model", async () => {
    stubApi();
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Scheduling preview" }));
    expect(await screen.findByText(/Active location: Main Office/)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Rivera/)).toBeInTheDocument();
    expect(screen.getByText(/Tuesday 09:00-17:00/)).toBeInTheDocument();
    expect(screen.getByText("Op 1")).toBeInTheDocument();
    expect(screen.getByText("Exam - 30 min")).toBeInTheDocument();
  });

  // ALV-N027 slice 6 Part C (F-026, N27-7; owner 2026-12-03): blocked time for today through day 13, labels and local times only; a failed read leaves the summary.
  it("Part C: shows each provider's blocked time for 14 practice days (today through day 13) with its label and local times", async () => {
    const today = practiceToday("America/Chicago")!;
    const fetchMock = stubApi({
      "/api/calendar/blocked-time": () => jsonResponse([
        { id: "b1", providerId: "p1", providerName: "Dr. Rivera", startUtc: "x", endUtc: "x", startLocal: `${today}T12:00`, endLocal: `${today}T13:00`, displayLabel: "Lunch" },
        { id: "b2", providerId: "p1", providerName: "Dr. Rivera", startUtc: "x", endUtc: "x", startLocal: `${addDaysToDate(today, 13)}T16:00`, endLocal: `${addDaysToDate(today, 14)}T09:00`, displayLabel: "Training" },
        { id: "b3", providerId: "other", providerName: "Someone", startUtc: "x", endUtc: "x", startLocal: `${today}T08:00`, endLocal: `${today}T09:00`, displayLabel: "Meeting" },
      ]),
    });
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Scheduling preview" }));
    const list = await screen.findByRole("list", { name: "Blocked time" });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      `${formatDateOnly(today)} 12:00-13:00 Lunch`,   // ALV-N027 slice 8 step 3b: the dates in the practice format (MDY); the days are relative to today
      `${formatDateOnly(addDaysToDate(today, 13))} 16:00 to ${formatDateOnly(addDaysToDate(today, 14))} 09:00 Training`,
    ]);
    expect(screen.queryByText(/Meeting/)).not.toBeInTheDocument();     // another provider's block is not listed under Dr. Rivera
    const call = fetchMock.mock.calls.map(([u]) => String(u)).find((u) => u.includes("/api/calendar/blocked-time"))!;
    expect(call.endsWith(`/api/calendar/blocked-time?from=${today}&to=${addDaysToDate(today, 13)}`)).toBe(true);   // 14 dates, inclusive; every provider
    expect(screen.getByText(`Blocked time is shown for 14 days, ${formatDateOnly(today)} to ${formatDateOnly(addDaysToDate(today, 13))}.`)).toBeInTheDocument();
  });

  it("Part C: says when a provider has no blocked time in the 14 days", async () => {
    stubApi({ "/api/calendar/blocked-time": () => jsonResponse([]) });
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Scheduling preview" }));
    expect(await screen.findByText("No blocked time in the next 14 days.")).toBeInTheDocument();
  });

  it("Part C failure path: when the blocked-time read fails the summary stays usable, says so, and Retry reads again", async () => {
    let fail = true;
    const fetchMock = stubApi({ "/api/calendar/blocked-time": () => (fail ? new Response(JSON.stringify({ error: "server_error" }), { status: 500 }) : jsonResponse([])) });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Scheduling preview" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Blocked time could not be loaded, so it is not shown below; the rest of this summary is current.");
    expect(screen.getByText(/Tuesday 09:00-17:00/)).toBeInTheDocument();
    expect(screen.getByText("Op 1")).toBeInTheDocument();
    expect(screen.getByText("Exam - 30 min")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Retry blocked time" }));
    expect(await screen.findByText("No blocked time in the next 14 days.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes("/api/calendar/blocked-time"))).toHaveLength(2);
  });

  it("states plainly when nothing is schedulable yet instead of showing an empty table", async () => {
    stubApi({ "/api/config/scheduling": () => jsonResponse({ timeZoneId: "America/Chicago", activeLocationId: null, activeLocationName: null, providers: [], operatories: [], appointmentTypes: [] }) });
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Scheduling preview" }));
    expect(await screen.findByText("Nothing is schedulable yet")).toBeInTheDocument();
  });
});

describe("Accessibility (ALV-N003)", () => {
  it("has no detectable axe violations on the practice tab, a list with an open edit form, and the availability editor", async () => {
    stubApi({
      "/api/config/operatories": () => jsonResponse([{ id: "o1", locationId: "l1", name: "Op 1", isActive: true, rowVersion: "v" }]),
    });
    const { container } = renderHub();
    await screen.findByLabelText("Practice name");
    expect(await axe(container)).toHaveNoViolations();

    await userEvent.click(screen.getByRole("tab", { name: "Operatories" }));
    await userEvent.click(await screen.findByRole("button", { name: "Edit Op 1" }));
    expect(await screen.findByRole("form", { name: "Edit operatory" })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("tab", { name: "Availability" }));
    await userEvent.selectOptions(await screen.findByLabelText("Provider"), "p1");
    await screen.findByRole("group", { name: "Window 1" });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Availability tab", () => {
  async function openAvailability() {
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Availability" }));
    await userEvent.selectOptions(await screen.findByLabelText("Provider"), "p1");
    expect(await screen.findByRole("group", { name: "Window 1" })).toBeInTheDocument();
  }

  it("loads a provider's weekly hours and saves an edited schedule atomically", async () => {
    const fetchMock = stubApi({
      "/api/config/providers/p1/availability": (init) =>
        init?.method === "PUT"
          ? jsonResponse({ revision: 4, windows: [{ dayOfWeek: 2, startLocal: "08:00", endLocal: "17:00" }] })
          : jsonResponse({ revision: 3, windows: [{ dayOfWeek: 2, startLocal: "09:00", endLocal: "17:00" }] }),
    });
    await openAvailability();
    const save = screen.getByRole("button", { name: "Save weekly hours" });
    expect(save).toBeDisabled(); // unchanged

    const start = screen.getByLabelText("Start time for window 1") as HTMLInputElement;
    await userEvent.clear(start);
    await userEvent.type(start, "08:00");
    expect(await screen.findByText("Unsaved changes")).toBeInTheDocument();
    await userEvent.click(save);

    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([u, init]) => String(u).includes("/availability") && (init as RequestInit | undefined)?.method === "PUT");
      expect(put).toBeDefined();
      // The revision the schedule was read at travels with the replacement (R02: versioned aggregate).
      expect(JSON.parse((put![1] as RequestInit).body as string)).toEqual({ windows: [{ dayOfWeek: 2, startLocal: "08:00", endLocal: "17:00" }], revision: 3 });
    });
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
  });

  // ALV-N027 slice 6 Part C (owner-approved adaptation 2026-12-03): the errors show as the rows change and Save is disabled, instead of appearing on a Save click;
  // the messages and "no save request" are unchanged.
  it("refuses to save a window that ends before it starts or overlaps another, without calling the server", async () => {
    const fetchMock = stubApi();
    await openAvailability();
    await userEvent.click(screen.getByRole("button", { name: "Add window" }));
    // New window defaults to Monday 09:00-17:00; make it Tuesday and overlapping the existing one.
    await userEvent.selectOptions(screen.getAllByRole("combobox", { name: /Day for window 2/ })[0], "2");
    expect(await screen.findByText(/Overlaps another Tuesday window/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toBeDisabled();

    const end = screen.getByLabelText("End time for window 2") as HTMLInputElement;
    await userEvent.clear(end);
    await userEvent.type(end, "08:00");
    expect(await screen.findByText("A window must end after it starts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toHaveAccessibleDescription("Correct the marked windows to save.");
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PUT")).toBe(false);
  });

  it("Part C (F-025): a row error leaves as soon as the row is corrected or reverted, and Save is enabled again only for valid changed rows", async () => {
    stubApi();
    await openAvailability();
    const end = screen.getByLabelText("End time for window 1") as HTMLInputElement;
    await userEvent.clear(end);
    await userEvent.type(end, "08:00");
    expect(await screen.findByText("A window must end after it starts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toBeDisabled();
    await userEvent.clear(end);
    await userEvent.type(end, "17:00");                                 // back to the saved hours
    expect(screen.queryByText("A window must end after it starts.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toBeDisabled();   // nothing to save
    await userEvent.clear(end);
    await userEvent.type(end, "16:00");                                 // a valid change
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).not.toHaveAccessibleDescription();
  });

  it("Part C: removing an invalid row never moves its error to the row that takes its place (errors follow the row, not its position)", async () => {
    stubApi();
    await openAvailability();
    await userEvent.click(screen.getByRole("button", { name: "Add window" }));
    await userEvent.click(screen.getByRole("button", { name: "Add window" }));
    // window 2 (Monday) is made invalid; window 3 is made a valid Wednesday
    const end2 = screen.getByLabelText("End time for window 2") as HTMLInputElement;
    await userEvent.clear(end2);
    await userEvent.type(end2, "08:00");
    await userEvent.selectOptions(screen.getAllByRole("combobox", { name: /Day for window 3/ })[0], "3");
    expect(within(screen.getByRole("group", { name: "Window 2" })).getByText("A window must end after it starts.")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Window 3" })).queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Remove window 2" }));
    const moved = screen.getByRole("group", { name: "Window 2" });       // the former window 3, now in second place
    expect((within(moved).getByLabelText("End time for window 2") as HTMLInputElement).value).toBe("17:00");
    expect(within(moved).queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("A window must end after it starts.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save weekly hours" })).toBeEnabled();
  });

  it("shows the server's reason when blocked time lands in a daylight-saving gap", async () => {
    stubApi({
      "/api/config/providers/p1/blocked-time": (init) =>
        init?.method === "POST"
          ? jsonResponse({ error: "invalid_local_time", message: "2026-03-08 02:30 does not exist in America/Chicago (DST spring-forward gap). Ask the user to pick a valid time." }, 400)
          : jsonResponse([]),
    });
    await openAvailability();
    const user = userEvent.setup();
    await openBlock(); await user.type(screen.getByLabelText("Blocked from"), "2026-03-08T02:30");
    await user.type(screen.getByLabelText("Blocked until"), "2026-03-08T04:00");
    await user.selectOptions(screen.getByLabelText("Shown on the calendar as *"), "unavailable");
    await user.click(blockForm().getByRole("button", { name: "Add blocked time" }));
    expect(await screen.findByText(/does not exist in America\/Chicago/)).toBeInTheDocument();
  });

  // ---------- ALV-N021 A2 (OD-17): blocked time over appointments ----------

  const covered = [{ appointmentId: "a9", startLocal: "2030-01-14T09:00", endLocal: "2030-01-14T10:00", providerName: "Dr. Rivera", operatoryName: "Op 1", flowState: "Confirmed", patientName: "Ann Lee" }];
  const blockPosts = (fetchMock: ReturnType<typeof stubApi>) =>
    fetchMock.mock.calls.filter(([u, init]) => String(u).includes("/blocked-time") && (init as RequestInit | undefined)?.method === "POST").map(([, init]) => JSON.parse((init as RequestInit).body as string));

  async function tryBlock(user: ReturnType<typeof userEvent.setup>) {
    await openBlock(); await user.type(screen.getByLabelText("Blocked from"), "2030-01-14T08:00");
    await user.type(screen.getByLabelText("Blocked until"), "2030-01-14T12:00");
    await user.selectOptions(screen.getByLabelText("Shown on the calendar as *"), "training");
    await user.click(blockForm().getByRole("button", { name: "Add blocked time" }));
  }

  // ALV-N021 A2 (F-052): a new block says how the calendar shows it, from the controlled list; the reason is private
  it("needs a calendar label before sending, sends it with the block, and lists it apart from the private reason", async () => {
    const fetchMock = stubApi({
      "/api/config/providers/p1/blocked-time": (init) =>
        init?.method === "POST"
          ? jsonResponse({ id: "b1", startUtc: "", endUtc: "", startLocal: "2030-01-14T12:00", endLocal: "2030-01-14T13:00", reason: "Rep visit", calendarLabel: "lunch" }, 201)
          : jsonResponse(blockPosts(fetchMock).length ? [{ id: "b1", startUtc: "", endUtc: "", startLocal: "2030-01-14T12:00", endLocal: "2030-01-14T13:00", reason: "Rep visit", calendarLabel: "lunch" }] : []),
    });
    await openAvailability();
    const user = userEvent.setup();
    await openBlock(); await user.type(screen.getByLabelText("Blocked from"), "2030-01-14T12:00");
    await user.type(screen.getByLabelText("Blocked until"), "2030-01-14T13:00");
    await user.type(screen.getByLabelText(/^Private reason \(optional/), "Rep visit");
    await user.click(blockForm().getByRole("button", { name: "Add blocked time" }));
    expect(await screen.findByText("Choose how the blocked time is shown on the calendar.")).toBeInTheDocument();
    expect(blockPosts(fetchMock)).toHaveLength(0);

    await user.selectOptions(screen.getByLabelText("Shown on the calendar as *"), "lunch");
    await user.click(blockForm().getByRole("button", { name: "Add blocked time" }));
    expect(await screen.findByText("Blocked time added.")).toBeInTheDocument();
    expect(blockPosts(fetchMock)[0]).toEqual({ startLocal: "2030-01-14T12:00", endLocal: "2030-01-14T13:00", reason: "Rep visit", calendarLabel: "lunch" });
    const row = within(await screen.findByRole("row", { name: /01\/14\/2030 12:00/ }));
    expect(row.getByText("Lunch")).toBeInTheDocument();
    expect(row.getByText("Rep visit")).toBeInTheDocument();
    expect(row.getByRole("button", { name: "Remove blocked time starting 01/14/2030 12:00" })).toBeInTheDocument();   // ALV-N027 slice 8 step 3b (code review R01): the Remove button's name, in the practice format
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();                                          // ALV-N027 F3c (row 53): the panel closed after the add
    expect(row.getByText("Just saved")).toBeInTheDocument();
  });

  it("lists the booked appointments a block would cover, needs a reason to add it anyway, and then sends the confirmation", async () => {
    const fetchMock = stubApi({
      "/api/config/providers/p1/blocked-time": (init) => {
        if (init?.method !== "POST") return jsonResponse([]);
        const body = JSON.parse(init.body as string);
        return body.confirmOverlaps
          ? jsonResponse({ id: "b1", startLocal: body.startLocal, endLocal: body.endLocal, reason: body.reason }, 201)
          : jsonResponse({ error: "block_overlaps_appointments", message: "This blocked time covers booked appointments.", overlaps: covered }, 409);
      },
    });
    await openAvailability();
    const user = userEvent.setup();
    await tryBlock(user);

    const notice = within(await screen.findByRole("alert", { name: "This blocked time covers booked appointments" }));
    expect(notice.getByRole("row", { name: /01\/14\/2030 09:00–10:00 Ann Lee Dr. Rivera Op 1 Confirmed/ })).toBeInTheDocument();
    expect(blockForm().queryByRole("button", { name: "Add blocked time" })).not.toBeInTheDocument();   // the choice is now in the notice

    await user.click(notice.getByRole("button", { name: "Add blocked time and flag these appointments" }));
    expect(await screen.findByText("Give a reason for blocking time over booked appointments.")).toBeInTheDocument();
    expect(blockPosts(fetchMock)).toHaveLength(1);   // nothing sent without a reason

    await user.type(screen.getByLabelText(/^Private reason \(required over booked appointments/), "CPD course");
    await user.click(notice.getByRole("button", { name: "Add blocked time and flag these appointments" }));
    expect(await screen.findByText("Blocked time added; the appointments it covers are flagged for the front desk.")).toBeInTheDocument();
    expect(blockPosts(fetchMock).at(-1)).toEqual({ startLocal: "2030-01-14T08:00", endLocal: "2030-01-14T12:00", reason: "CPD course", calendarLabel: "training", confirmOverlaps: true });
    expect(blockPosts(fetchMock)[0]).not.toHaveProperty("confirmOverlaps");   // the first try never confirms on the user's behalf
  });

  it("over a patient who is already here, shows who is covered and offers no way to add it", async () => {
    stubApi({
      "/api/config/providers/p1/blocked-time": (init) =>
        init?.method === "POST"
          ? jsonResponse({ error: "block_overlaps_active_visit", message: "This blocked time covers a patient who is already here; it cannot be added.", overlaps: [{ ...covered[0], flowState: "Seated" }] }, 409)
          : jsonResponse([]),
    });
    await openAvailability();
    const user = userEvent.setup();
    await tryBlock(user);

    const notice = within(await screen.findByRole("alert", { name: "This blocked time covers a patient who is already here" }));
    expect(notice.getByRole("cell", { name: "Seated" })).toBeInTheDocument();
    expect(notice.queryByRole("button", { name: /Add blocked time/ })).not.toBeInTheDocument();
    expect(notice.getByText(/Nothing was saved/)).toBeInTheDocument();

    await user.click(notice.getByRole("button", { name: "Choose another time" }));
    expect(screen.queryByRole("alert", { name: /covers/ })).not.toBeInTheDocument();
    expect(blockForm().getByRole("button", { name: "Add blocked time" })).toBeEnabled();
  });

  it("changing the time after a refusal clears the old list, so a confirmation never applies to a different request", async () => {
    stubApi({
      "/api/config/providers/p1/blocked-time": (init) =>
        init?.method === "POST" ? jsonResponse({ error: "block_overlaps_appointments", message: "Covers booked appointments.", overlaps: covered }, 409) : jsonResponse([]),
    });
    await openAvailability();
    const user = userEvent.setup();
    await tryBlock(user);
    await screen.findByRole("alert", { name: "This blocked time covers booked appointments" });

    await user.type(screen.getByLabelText("Blocked until"), "{backspace}");
    expect(screen.queryByRole("alert", { name: /covers/ })).not.toBeInTheDocument();
    expect(blockForm().getByRole("button", { name: "Add blocked time" })).toBeInTheDocument();
  });

  it("explains how to proceed when there are no providers yet", async () => {
    stubApi({ "/api/config/providers": () => jsonResponse([]) });
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Availability" }));
    expect(await screen.findByText("No active providers yet")).toBeInTheDocument();
  });
});

describe("Availability tab provider binding and revisions (ALV-N003 R02)", () => {
  const p2 = { id: "p2", staffProfileId: "s2", displayName: "Dr. Chen", specialty: "Hygiene", isActive: true, rowVersion: "v" };

  /** Per-provider availability responses the test completes by hand, so ordering is fully deterministic. */
  function deferredApi() {
    const pending: Record<string, ((r: Response) => void)[]> = {};
    const requests: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        requests.push({ url: u, init });
        if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "csrf" }));
        const availability = u.match(/providers\/(p\d)\/availability/);
        if (availability && init?.method !== "PUT") {
          return new Promise<Response>((resolve) => {
            (pending[availability[1]] ??= []).push(resolve);
          });
        }
        if (availability && init?.method === "PUT") {
          const body = JSON.parse(init.body as string);
          return Promise.resolve(jsonResponse({ revision: body.revision + 1, windows: body.windows }));
        }
        if (/providers\/p\d\/blocked-time/.test(u)) return Promise.resolve(jsonResponse([]));
        if (u.includes("/api/config/providers")) return Promise.resolve(jsonResponse([provider, p2]));
        return Promise.resolve(jsonResponse([]));
      })
    );
    const complete = (id: string, revision: number, start: string, end = "17:00") =>
      act(async () => {
        pending[id].shift()!(jsonResponse({ revision, windows: [{ dayOfWeek: 1, startLocal: start, endLocal: end }] }));
      });
    return { complete, requests };
  }

  async function openAvailability() {
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Availability" }));
    return screen.findByLabelText("Provider");
  }

  it("discards a delayed response for a provider that is no longer selected, and never shows or saves its rows under the new one", async () => {
    const { complete, requests } = deferredApi();
    const picker = await openAvailability();

    await userEvent.selectOptions(picker, "p1"); // A: response left pending
    await userEvent.selectOptions(picker, "p2"); // B selected meanwhile
    await complete("p2", 7, "13:00");            // B's response arrives first
    expect(await screen.findByLabelText("Start time for window 1")).toHaveValue("13:00");

    await complete("p1", 2, "09:00");            // A's older response arrives last
    expect(screen.getByLabelText("Provider")).toHaveValue("p2");
    expect(screen.getByLabelText("Start time for window 1")).toHaveValue("13:00"); // still B's hours, not A's 09:00

    // Editing and saving submits B's rows to B at B's revision - never A's.
    await userEvent.clear(screen.getByLabelText("End time for window 1"));
    await userEvent.type(screen.getByLabelText("End time for window 1"), "18:00");
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" }));
    await waitFor(() => expect(requests.some((r) => r.init?.method === "PUT")).toBe(true));
    const put = requests.find((r) => r.init?.method === "PUT")!;
    expect(put.url).toContain("/providers/p2/availability");
    expect(JSON.parse(put.init!.body as string)).toEqual({ windows: [{ dayOfWeek: 1, startLocal: "13:00", endLocal: "18:00" }], revision: 7 });
  });

  it("hides the previous provider's editor immediately while the newly selected provider loads", async () => {
    const { complete } = deferredApi();
    const picker = await openAvailability();
    await userEvent.selectOptions(picker, "p1");
    await complete("p1", 1, "09:00");
    expect(await screen.findByRole("group", { name: "Window 1" })).toBeInTheDocument();

    await userEvent.selectOptions(picker, "p2");
    // p2 still pending: nothing of p1's schedule may remain visible or savable.
    expect(screen.queryByRole("group", { name: "Window 1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save weekly hours" })).not.toBeInTheDocument();
    expect(screen.getByText("Loading schedule…")).toBeInTheDocument();
  });

  it("still asks before discarding a dirty schedule when switching providers", async () => {
    const { complete } = deferredApi();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const picker = await openAvailability();
    await userEvent.selectOptions(picker, "p1");
    await complete("p1", 1, "09:00");
    await userEvent.clear(await screen.findByLabelText("Start time for window 1"));
    await userEvent.type(screen.getByLabelText("Start time for window 1"), "08:00");

    await userEvent.selectOptions(picker, "p2");
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByLabelText("Provider")).toHaveValue("p1");
    expect(screen.getByLabelText("Start time for window 1")).toHaveValue("08:00");
  });

  const conflictBody = { error: "concurrency_conflict", entityType: "ProviderAvailability", entityId: "p1" };

  it("presents a stale schedule save with the shared conflict banner, keeps the draft if the reload fails, and recovers on retry", async () => {
    let reads = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "csrf" }));
        if (u.includes("/providers/p1/availability")) {
          if (init?.method === "PUT") return Promise.resolve(jsonResponse(conflictBody, 409));
          reads += 1;
          if (reads === 1) return Promise.resolve(jsonResponse({ revision: 1, windows: [{ dayOfWeek: 1, startLocal: "09:00", endLocal: "17:00" }] }));
          if (reads === 2) return Promise.reject(new Error("network down"));
          return Promise.resolve(jsonResponse({ revision: 2, windows: [{ dayOfWeek: 1, startLocal: "10:00", endLocal: "16:00" }] }));
        }
        if (u.includes("/providers/p1/blocked-time")) return Promise.resolve(jsonResponse([]));
        if (u.includes("/api/config/providers")) return Promise.resolve(jsonResponse([provider]));
        return Promise.resolve(jsonResponse([]));
      })
    );
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Availability" }));
    await userEvent.selectOptions(await screen.findByLabelText("Provider"), "p1");
    await userEvent.clear(await screen.findByLabelText("Start time for window 1"));
    await userEvent.type(screen.getByLabelText("Start time for window 1"), "08:00");
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" }));

    expect(await screen.findByText("Someone else changed this while you were editing")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Reload current version" })); // reload fails
    expect(await screen.findByText(/Could not reload|network down/)).toBeInTheDocument();
    expect(screen.getByLabelText("Start time for window 1")).toHaveValue("08:00");          // draft intact
    expect(screen.getByText("Someone else changed this while you were editing")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Reload current version" })); // retry succeeds
    await waitFor(() => expect(screen.getByLabelText("Start time for window 1")).toHaveValue("10:00"));
    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();
  });
});

describe("Availability editing-session completion protection (ALV-N003 R03)", () => {
  const p2 = { id: "p2", staffProfileId: "s2", displayName: "Dr. Chen", specialty: "Hygiene", isActive: true, rowVersion: "v" };
  const monday = (start: string, end = "17:00") => ({ dayOfWeek: 1, startLocal: start, endLocal: end });
  const block = { id: "b1", startUtc: "2026-05-04T14:00:00Z", endUtc: "2026-05-04T15:00:00Z", startLocal: "2026-05-04T09:00", endLocal: "2026-05-04T10:00", reason: "Meeting" };
  type Windows = ReturnType<typeof monday>[];

  /**
   * Fully hand-driven API: GET availability answers from a per-provider queue (the last answer repeats);
   * the first `hold.*` writes of each kind are held until the test completes them, so a response can be
   * delivered in a different editing session than the one that issued it.
   */
  function drivenApi(availability: Record<string, Windows[]>, revisions: Record<string, number[]>, blocked: (typeof block)[] = []) {
    const held = { put: [] as ((r: Response) => void)[], post: [] as ((r: Response) => void)[], del: [] as ((r: Response) => void)[] };
    const hold = { put: 0, post: 0, del: 0 };
    const puts: { url: string; body: { windows: unknown[]; revision: number } }[] = [];
    const reads: Record<string, number> = {};
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "csrf" }));
        const avail = u.match(/providers\/(p\d)\/availability/);
        if (avail) {
          const id = avail[1];
          if (init?.method === "PUT") {
            const body = JSON.parse(init.body as string);
            puts.push({ url: u, body });
            if (hold.put > 0) {
              hold.put -= 1;
              return new Promise<Response>((resolve) => held.put.push(resolve));
            }
            return Promise.resolve(jsonResponse({ revision: body.revision + 1, windows: body.windows }));
          }
          const n = (reads[id] = (reads[id] ?? 0) + 1);
          const windows = availability[id][Math.min(n, availability[id].length) - 1];
          const revision = revisions[id][Math.min(n, revisions[id].length) - 1];
          return Promise.resolve(jsonResponse({ revision, windows }));
        }
        if (/providers\/p\d\/blocked-time/.test(u)) {
          if (init?.method === "POST") {
            if (hold.post > 0) {
              hold.post -= 1;
              return new Promise<Response>((resolve) => held.post.push(resolve));
            }
            return Promise.resolve(jsonResponse(block, 201));
          }
          if (init?.method === "DELETE") {
            if (hold.del > 0) {
              hold.del -= 1;
              return new Promise<Response>((resolve) => held.del.push(resolve));
            }
            return Promise.resolve(new Response(null, { status: 204 }));
          }
          return Promise.resolve(jsonResponse(blocked));
        }
        if (u.includes("/api/config/providers")) return Promise.resolve(jsonResponse([provider, p2]));
        return Promise.resolve(jsonResponse([]));
      })
    );
    return { held, hold, puts };
  }

  async function select(id: string) {
    await userEvent.selectOptions(screen.getByLabelText("Provider"), id);
  }

  async function openTab() {
    renderHub();
    await userEvent.click(screen.getByRole("tab", { name: "Availability" }));
    await screen.findByLabelText("Provider");
  }

  /** A-save (held) -> B -> A (fresh read, revision 2) and returns the reopened A editor's start input. */
  async function abandonSaveAndReopenSameProvider(api: ReturnType<typeof drivenApi>) {
    api.hold.put = 1;
    await openTab();
    await select("p1");
    const start = await screen.findByLabelText("Start time for window 1");
    await userEvent.clear(start);
    await userEvent.type(start, "08:00");
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" })); // response held; server has "committed" revision 2
    await select("p2");
    await screen.findByDisplayValue("13:00");
    await select("p1");
    await waitFor(() => expect(screen.getByLabelText("Start time for window 1")).toHaveValue("08:00"));
    return screen.getByLabelText("Start time for window 1");
  }

  it("ignores a delayed save response from an abandoned session when the same provider is reopened and edited again (A-save -> B -> A -> new draft -> old response)", async () => {
    const api = drivenApi({ p1: [[monday("09:00")], [monday("08:00")]], p2: [[monday("13:00")]] }, { p1: [1, 2], p2: [5] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fresh = await abandonSaveAndReopenSameProvider(api);
    await userEvent.clear(fresh);
    await userEvent.type(fresh, "10:00"); // a NEW unsaved draft
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    await act(async () => api.held.put[0](jsonResponse({ revision: 2, windows: [monday("08:00")] }))); // the abandoned session's response lands

    expect(screen.getByLabelText("Start time for window 1")).toHaveValue("10:00"); // draft not overwritten
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument(); // still dirty
    expect(screen.queryByText("Weekly availability saved.")).not.toBeInTheDocument(); // no success notice from the dead session

    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" })); // still saveable, at the revision this session loaded
    await waitFor(() => expect(api.puts).toHaveLength(2));
    expect(api.puts[1].body).toEqual({ windows: [monday("10:00")], revision: 2 });
  });

  it("ignores a delayed save ERROR from an abandoned session too", async () => {
    const api = drivenApi({ p1: [[monday("09:00")], [monday("08:00")]], p2: [[monday("13:00")]] }, { p1: [1, 2], p2: [5] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await abandonSaveAndReopenSameProvider(api);

    await act(async () => api.held.put[0](jsonResponse({ error: "concurrency_conflict", entityType: "ProviderAvailability", entityId: "p1" }, 409)));

    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();
  });

  it("keeps edits typed while a save is in flight, and advances the baseline and revision so they remain dirty and saveable", async () => {
    const api = drivenApi({ p1: [[monday("09:00")]] }, { p1: [1] });
    api.hold.put = 1;
    await openTab();
    await select("p1");
    const start = await screen.findByLabelText("Start time for window 1");
    await userEvent.clear(start);
    await userEvent.type(start, "08:00");
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" })); // in flight, snapshot = 08:00-17:00
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled(); // no second concurrent save

    const end = screen.getByLabelText("End time for window 1");
    await userEvent.clear(end);
    await userEvent.type(end, "16:00"); // typed after the snapshot

    await act(async () => api.held.put[0](jsonResponse({ revision: 2, windows: [monday("08:00", "17:00")] })));

    expect(screen.getByLabelText("End time for window 1")).toHaveValue("16:00"); // not clobbered by the response
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save weekly hours" }));
    await waitFor(() => expect(api.puts).toHaveLength(2));
    expect(api.puts[1].body).toEqual({ windows: [monday("08:00", "16:00")], revision: 2 });
  });

  async function startBlockDraft() {
    await openBlock(); await userEvent.type(screen.getByLabelText("Blocked from"), "2026-05-04T09:00");
    await userEvent.type(screen.getByLabelText("Blocked until"), "2026-05-04T10:00");
    await userEvent.type(screen.getByLabelText(/^Private reason \(optional/), "Meeting");
    await userEvent.selectOptions(screen.getByLabelText("Shown on the calendar as *"), "meeting");
  }

  async function abandonBlockedAddAndReopenSameProvider(api: ReturnType<typeof drivenApi>) {
    api.hold.post = 1;
    await openTab();
    await select("p1");
    await openBlock(); await screen.findByLabelText("Blocked from");
    await startBlockDraft();
    await userEvent.click(blockForm().getByRole("button", { name: "Add blocked time" })); // POST held
    await select("p2");
    await screen.findByDisplayValue("13:00");
    await select("p1");
    await openBlock(); await screen.findByLabelText("Blocked from");
  }

  it("a delayed blocked-time ADD from an abandoned session does not wipe the new draft or announce success", async () => {
    const api = drivenApi({ p1: [[monday("09:00")]], p2: [[monday("13:00")]] }, { p1: [1], p2: [5] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await abandonBlockedAddAndReopenSameProvider(api);
    await userEvent.type(screen.getByLabelText(/^Private reason \(optional/), "new draft");

    await act(async () => api.held.post[0](jsonResponse(block, 201)));

    expect(screen.getByLabelText(/^Private reason \(optional/)).toHaveValue("new draft");
    expect(screen.queryByText("Blocked time added.")).not.toBeInTheDocument();
  });

  it("a delayed blocked-time ADD error from an abandoned session is not shown in the new session", async () => {
    const api = drivenApi({ p1: [[monday("09:00")]], p2: [[monday("13:00")]] }, { p1: [1], p2: [5] });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await abandonBlockedAddAndReopenSameProvider(api);

    await act(async () => api.held.post[0](jsonResponse({ error: "invalid_local_time", message: "Stale session error" }, 400)));

    expect(screen.queryByText("Stale session error")).not.toBeInTheDocument();
  });

  it("a delayed blocked-time REMOVE from an abandoned session does not notify or replace the fresh list", async () => {
    const api = drivenApi({ p1: [[monday("09:00")]], p2: [[monday("13:00")]] }, { p1: [1], p2: [5] }, [block]);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.hold.del = 1;
    await openTab();
    await select("p1");
    await userEvent.click(await screen.findByRole("button", { name: /Remove blocked time starting/ })); // DELETE held
    await select("p2");
    await screen.findByDisplayValue("13:00");
    await select("p1");
    await screen.findByRole("cell", { name: "Meeting" });

    await act(async () => api.held.del[0](new Response(null, { status: 204 })));

    expect(screen.queryByText("Blocked time removed.")).not.toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Meeting" })).toBeInTheDocument(); // the new session's own (fresh) list is untouched
  });
});

describe("validateWindows", () => {
  const w = (dayOfWeek: number, startLocal: string, endLocal: string, key = 1): WindowRow => ({ key, dayOfWeek: String(dayOfWeek), startLocal, endLocal });

  it("accepts adjacent windows on the same day and the same hours on different days", () => {
    expect(validateWindows([w(1, "08:00", "12:00"), w(1, "12:00", "17:00", 2), w(2, "08:00", "12:00", 3)])).toEqual({});
  });

  it("flags empty, inverted, and overlapping windows by row (keyed by each row's stable key, ALV-N027 slice 6 Part C)", () => {
    const errors = validateWindows([w(1, "", "12:00", 11), w(1, "10:00", "09:00", 12), w(3, "08:00", "12:00", 13), w(3, "11:00", "15:00", 14)]);
    expect(errors[11]).toMatch(/both a start and an end/);
    expect(errors[12]).toMatch(/end after it starts/);
    expect(errors[14]).toMatch(/Overlaps another Wednesday window/);
    expect(errors[13]).toBeUndefined();
    expect(Object.keys(errors).sort()).toEqual(["11", "12", "14"]);   // never a position
  });
});

describe("ALV-N027 (F-200): a configuration tab can be opened by its address", () => {
  it("opens the tab named in ?tab=, and an unknown name falls back to Practice", async () => {
    stubApi();
    const { unmount } = render(
      <NotificationProvider><AuthProvider><MemoryRouter initialEntries={["/admin/configuration?tab=providers"]}><ConfigurationHubPage /></MemoryRouter></AuthProvider></NotificationProvider>
    );
    expect(screen.getByRole("tab", { name: "Providers" })).toHaveAttribute("aria-selected", "true");
    unmount();
    render(
      <NotificationProvider><AuthProvider><MemoryRouter initialEntries={["/admin/configuration?tab=nonsense"]}><ConfigurationHubPage /></MemoryRouter></AuthProvider></NotificationProvider>
    );
    expect(screen.getByRole("tab", { name: "Practice" })).toHaveAttribute("aria-selected", "true");
  });
});
