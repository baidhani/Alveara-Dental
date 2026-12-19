import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakePatientServer, json, makePatient } from "./test/fakePatientServer";

// ALV-N027 (D-07, brief 5.2-5.4; F-083; U-034): the grouped workspace through the real <App />.
const A = "aaaaaaaa-0000-0000-0000-000000000001";

class Server extends FakePatientServer {
  layoutPuts: unknown[] = [];
  failLayoutPut = false;
  appointments = [{ id: "ap1", patientId: A, patientName: "Ann Lee", providerId: "p1", providerName: "Dr. Rivera", operatoryId: "o1", operatoryName: "Op 1", appointmentTypeId: "t1",
    appointmentTypeName: "Cleaning", startUtc: "2030-01-14T15:00:00Z", endUtc: "2030-01-14T15:30:00Z", startLocal: "2030-01-14T09:00", endLocal: "2030-01-14T09:30", durationMinutes: 30,
    status: "Scheduled", createdAtUtc: "2030-01-01T00:00:00Z" }];
  protected async handleExtra(path: string, method: string, _h: Record<string, string>, body: Record<string, unknown> | null): Promise<Response | null> {
    if (path === "/api/auth/preferences/workspace-tab-layout" && method === "PUT") {
      this.layoutPuts.push(body);
      return this.failLayoutPut ? json(500, { error: "unexpected" }) : json(200, { workspaceTabLayout: body?.layout });
    }
    if (path === `/api/patients/${A}/appointments` && method === "GET") return json(200, { items: this.appointments, page: 1, pageSize: 25, total: this.appointments.length });
    return null;
  }
}

let server: Server;
const CLINICAL = ["ViewPatientRecords", "ViewSchedule", "ManageAppointments", "ViewFollowUps", "ViewExternalCases", "ViewClinicalDocumentation", "ViewPrescriptions", "ViewDocuments",
  "ViewSignedForms", "ViewBilling", "ExportPatientData", "ExportPatientReadableRecord"];

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}
const topRow = () => screen.getByRole("tablist", { name: "Patient workspace sections" });

beforeEach(() => {
  server = new Server();
  server.permissions = CLINICAL;
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.install();
  sessionStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe("the grouped workspace (D-07)", () => {
  it("an older server (no layout) means Grouped: the groups on top, the current group's sub-tabs below, Details selected", async () => {
    open(`/patients/${A}`);
    const top = await waitFor(() => topRow());
    expect(within(top).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Patient", "Visits & Orders", "Clinical", "Tooth chart", "Prescriptions", "Documents & forms", "Billing"]);
    expect(within(top).getByRole("tab", { name: "Patient" })).toHaveAttribute("aria-selected", "true");
    const sub = screen.getByRole("tablist", { name: "Patient sections" });
    expect(within(sub).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Details", "Household & guarantor", "Record history"]);
    expect(screen.getByLabelText("Tab layout")).toHaveValue("Grouped");
    expect(within(top).getByRole("tab", { name: "Visits & Orders" })).toHaveAttribute("title", "Appointments, follow-ups, referrals & labs");
  });

  it("opens a group on its first visible sub-tab, keeps an existing address on its own sub-tab, and remembers the last sub-tab per group", async () => {
    const ue = userEvent.setup();
    open(`/patients/${A}/history`);                                                                 // an existing address (and what F5 reloads)
    await waitFor(() => expect(within(topRow()).getByRole("tab", { name: "Patient" })).toHaveAttribute("aria-selected", "true"));
    expect(within(screen.getByRole("tablist", { name: "Patient sections" })).getByRole("tab", { name: "Record history" })).toHaveAttribute("aria-selected", "true");

    await ue.click(within(topRow()).getByRole("tab", { name: "Visits & Orders" }));
    await waitFor(() => expect(window.location.pathname).toBe(`/patients/${A}/appointments`));     // the first visible sub-tab
    await ue.click(within(topRow()).getByRole("tab", { name: "Patient" }));
    await waitFor(() => expect(window.location.pathname).toBe(`/patients/${A}/history`));         // the last one used in that group
  });

  it("the layout dropdown switches to All tabs and saves it; a failed save keeps the old layout and says so", async () => {
    const ue = userEvent.setup();
    open(`/patients/${A}`);
    await waitFor(() => topRow());
    await ue.selectOptions(screen.getByLabelText("Tab layout"), "AllTabs");
    expect(within(topRow()).getAllByRole("tab")).toHaveLength(16);                                   // ALV-N042: 16 - the "Write a prescription" tab is retired
    expect(screen.queryByRole("tablist", { name: "Patient sections" })).toBeNull();
    expect(server.layoutPuts).toEqual([{ layout: "AllTabs" }]);

    server.failLayoutPut = true;
    await ue.selectOptions(screen.getByLabelText("Tab layout"), "Grouped");
    expect(await screen.findByText("The tab layout could not be saved. Try again.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tab layout")).toHaveValue("AllTabs");
  });

  it("starts in the account's saved layout", async () => {
    server.sessionLayout = "AllTabs";
    open(`/patients/${A}`);
    await waitFor(() => expect(screen.getByLabelText("Tab layout")).toHaveValue("AllTabs"));
  });
});

describe("ALV-N039 (U-100): the Tab layout selector shares the heading's row, above the tabs, in both layouts", () => {
  const selector = () => screen.getByLabelText("Tab layout");
  const headerRow = () => document.querySelector<HTMLElement>(".alv-page-header")!;
  const above = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it("sits in the Patient workspace heading row, before the tabs, and the introductory sentence is gone", async () => {
    open(`/patients/${A}`);
    await waitFor(() => topRow());
    expect(within(headerRow()).getByRole("heading", { level: 1, name: "Patient workspace" })).toBeInTheDocument();
    expect(headerRow()).toContainElement(selector());
    expect(above(selector(), topRow())).toBe(true);
    expect(screen.queryByText(/Everything about this patient in one place/)).toBeNull();
    expect(screen.getByRole("region", { name: "Patient context" })).toBeInTheDocument();                // the full patient header stays
  });

  it("switching layouts keeps the selector in the same place, and keeps the patient, the tab and the address", async () => {
    const ue = userEvent.setup();
    open(`/patients/${A}/history`);
    await waitFor(() => topRow());
    const before = selector().parentElement;
    await ue.selectOptions(selector(), "AllTabs");
    expect(selector().parentElement).toBe(before);
    expect(headerRow()).toContainElement(selector());
    expect(above(selector(), topRow())).toBe(true);
    expect(window.location.pathname).toBe(`/patients/${A}/history`);
    expect(within(topRow()).getByRole("tab", { name: "Record history" })).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("region", { name: "Patient context" })).getByText("Ann Lee")).toBeInTheDocument();
    await ue.selectOptions(selector(), "Grouped");
    expect(headerRow()).toContainElement(selector());
    expect(window.location.pathname).toBe(`/patients/${A}/history`);
  });

  it("a failed save says so right under the heading row (above the tabs) and keeps the old layout", async () => {
    const ue = userEvent.setup();
    server.failLayoutPut = true;
    open(`/patients/${A}`);
    await waitFor(() => topRow());
    await ue.selectOptions(selector(), "AllTabs");
    const alert = await screen.findByText("The tab layout could not be saved. Try again.");
    expect(above(headerRow(), alert)).toBe(true);
    expect(above(alert, topRow())).toBe(true);
    expect(selector()).toHaveValue("Grouped");
    expect(screen.getByRole("tablist", { name: "Patient sections" })).toBeInTheDocument();
  });

  it("a direct link, or a refresh, in All tabs shows the saved layout with the selector in the heading row", async () => {
    server.sessionLayout = "AllTabs";
    open(`/patients/${A}/appointments`);
    await waitFor(() => expect(selector()).toHaveValue("AllTabs"));
    expect(headerRow()).toContainElement(selector());
    expect(above(selector(), topRow())).toBe(true);
    await waitFor(() => expect(within(topRow()).getByRole("tab", { name: "Appointments" })).toHaveAttribute("aria-selected", "true"));
  });
});

describe("Appointments sub-tab (F-083) and the moved exports (U-034)", () => {
  it("lists the patient's appointments with a link to book another for this patient", async () => {
    open(`/patients/${A}/appointments`);
    expect(await screen.findByRole("table", { name: "Upcoming first, then past appointments" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Cleaning" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book another appointment" })).toHaveAttribute("href", `/schedule?patient=${A}`);
  });

  // ALV-N027 slice 8 (gap 2): captured before the change as stored ISO text ("2030-01-14 09:00", baseline review R04); since step 3b the When cell shows the
  // practice-local start with its date in the practice format (startLocal "2030-01-14T09:00" -> "01/14/2030 09:00" under MDY), and still links to that
  // calendar day by its ISO date.
  it("shows each appointment's practice-local start in the practice date format as its When text, linking to that day on the calendar by its ISO date", async () => {
    open(`/patients/${A}/appointments`);
    const table = await screen.findByRole("table", { name: "Upcoming first, then past appointments" });
    const when = within(table).getByRole("link", { name: "01/14/2030 09:00" });
    expect(when).toHaveAttribute("href", "/calendar?day=2030-01-14&appointment=ap1");
  });

  it("puts Export patient file and Download readable record in Details, and no export button in the page header", async () => {
    open(`/patients/${A}`);
    const section = await screen.findByRole("region", { name: "Patient file and exports" });
    expect(within(section).getByRole("button", { name: /Export patient file/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Patient workspace" }).closest("header")?.querySelector("button")).toBeNull();
  });
});
