import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakePatientServer, json, makePatient } from "./test/fakePatientServer";

/**
 * ALV-003-C01: the patient workspace, header and search exercised through the real <App /> (real router, shell, auth and patient
 * context) against an in-memory fake of the patient API. What is proven here is the UI's behavior; the rules themselves are proven
 * by the backend tests and the real-backend browser walkthrough.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
const G = "cccccccc-0000-0000-0000-000000000003";

let server: FakePatientServer;

function go(path: string) {
  act(() => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

beforeEach(() => {
  server = new FakePatientServer();
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.add(makePatient({ id: B, firstName: "Ben", lastName: "Moss", dateOfBirth: "1990-01-01", phone: "555-020-0200" }));
  server.add(makePatient({ id: G, firstName: "Gina", lastName: "Hale", dateOfBirth: "1960-01-01", phone: "555-030-0300" }));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

const header = () => screen.getByRole("region", { name: "Patient context" });
/** ALV-N027 F6 (row 12): a value on the read-only Details view, found by its label. */
const findFact = async (label: string) => (await screen.findByText(label, { selector: "dt" })).nextElementSibling as HTMLElement;

describe("patient header and workspace", () => {
  it("shows the patient in context in the shared header and the details in the workspace, with only the tabs that exist", async () => {
    open(`/patients/${A}`);

    await waitFor(() => expect(within(header()).getByText("Ann Lee")).toBeInTheDocument());
    expect(within(header()).getByText(/DOB 03\/09\/1985 \(40 y\)/)).toBeInTheDocument();
    expect(within(header()).getByText("Female")).toBeInTheDocument();
    expect(within(header()).getByText("555-010-0100")).toBeInTheDocument();
    expect(await findFact("First name")).toHaveTextContent("Ann");   // ALV-N027 F6 (row 12): Details is read-only

    const tabs = within(screen.getByRole("navigation", { name: "Patient workspace sections" })).getAllByRole("tab").map((l) => l.textContent);   // ALV-N027: tablist semantics
    expect(tabs).toEqual(["Patient", "Details", "Household & guarantor", "Record history"]); // ALV-N027 (D-07): the Patient group and its sub-tabs; no placeholder tabs
    // nothing invented: the header carries no balance, diagnosis, alert or unsigned-work counts
    expect(header().textContent).not.toMatch(/balance|diagnos|alert|unsigned|allerg/i);
  });

  it("shows a record that was merged into another as read-only: it says so, the fields are locked, and there is no Save and no Reactivate (ALV-017-C01)", async () => {
    const M = "dddddddd-0000-0000-0000-000000000004";
    server.add(makePatient({ id: M, firstName: "Anne", lastName: "Lee", isActive: false, mergedAtUtc: "2026-10-25T10:00:00Z" } as never));
    open(`/patients/${M}`);
    expect(await screen.findByText(/This record was merged into another and can no longer be changed/)).toBeInTheDocument();
    expect(await findFact("First name")).toHaveTextContent("Anne");                                          // ALV-N027 F6 (row 12): read-only, never a form
    expect(screen.queryByLabelText("First name *")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit details" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reactivate patient" })).not.toBeInTheDocument();
    expect(screen.queryByText("You can view this patient but not change them.")).not.toBeInTheDocument();     // the right reason is given
  });

  it("shows 'No patient selected' with a way to find one when none is in context, and Close patient returns to that state", async () => {
    open("/patients");
    expect(await within(await screen.findByRole("region", { name: "Patient context" })).findByText(/No patient selected/)).toBeInTheDocument();
    expect(within(header()).getByRole("link", { name: "Find a patient" })).toHaveAttribute("href", "/patients");

    go(`/patients/${A}`);
    await waitFor(() => expect(within(header()).getByText("Ann Lee")).toBeInTheDocument());
    await userEvent.click(within(header()).getByRole("button", { name: "Close patient" }));
    expect(within(header()).getByText(/No patient selected/)).toBeInTheDocument();
  });

  it("switching patients never leaves the previous patient's identity or data visible while the next one loads", async () => {
    server.patients.get(A)!.householdId = "h1";
    server.patients.get(A)!.householdRelationship = "Self";
    server.patients.get(B)!.householdId = "h1";
    server.patients.get(B)!.householdRelationship = "Spouse";
    open(`/patients/${A}/household`);
    await waitFor(() => expect(within(header()).getByText("Ann Lee")).toBeInTheDocument());

    let release: () => void = () => {};
    server.detailDelay.set(B, new Promise<void>((resolve) => { release = resolve; }));
    await userEvent.click(await screen.findByRole("link", { name: "Ben Moss" })); // switch via the household table

    // while Ben is loading: Ann is gone from the header AND the page; nothing of hers remains on screen
    await waitFor(() => expect(within(header()).getByText("Loading patient…")).toBeInTheDocument());
    expect(within(header()).queryByText("Ann Lee")).not.toBeInTheDocument();
    expect(screen.queryByText(/Ann Lee/)).not.toBeInTheDocument();
    expect(screen.getByText("Loading patient…", { selector: "span" })).toBeInTheDocument();

    release();
    await waitFor(() => expect(within(header()).getByText("Ben Moss")).toBeInTheDocument());
    expect(within(header()).queryByText("Ann Lee")).not.toBeInTheDocument();
  });

  it("discards a slow response for a patient who is no longer the one selected", async () => {
    let releaseA: () => void = () => {};
    server.detailDelay.set(A, new Promise<void>((resolve) => { releaseA = resolve; }));
    open(`/patients/${A}`);
    await waitFor(() => expect(within(header()).getByText("Loading patient…")).toBeInTheDocument());

    go(`/patients/${B}`); // the user moves on before Ann's record has arrived
    await waitFor(() => expect(within(header()).getByText("Ben Moss")).toBeInTheDocument());

    releaseA(); // Ann's late answer must not replace Ben
    await act(async () => { await Promise.resolve(); });
    expect(within(header()).getByText("Ben Moss")).toBeInTheDocument();
    expect(within(header()).queryByText("Ann Lee")).not.toBeInTheDocument();
    expect(await findFact("First name")).toHaveTextContent("Ben");   // ALV-N027 F6 (row 12): Details is read-only
  });

  it("an unknown patient shows a clear not-found message instead of an empty or stale page", async () => {
    open("/patients/dddddddd-0000-0000-0000-000000000009");
    expect(await screen.findByText("That patient was not found", { selector: "p" })).toBeInTheDocument();
    expect(within(header()).getByRole("alert")).toHaveTextContent("That patient was not found.");
    expect(screen.getByRole("link", { name: "Find a patient", description: "" })).toBeInTheDocument();
  });

  it("a server error loading the patient offers a retry", async () => {
    server.fail(`GET /api/patients/${A}`, json(500, { error: "boom" }));
    open(`/patients/${A}`);
    await userEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(within(header()).getByText("Ann Lee")).toBeInTheDocument());
  });
});

describe("editing a patient", () => {
  it("saves only on request, sends the version it read, and shows the saved values", async () => {
    open(`/patients/${A}`);
    await userEvent.click(await screen.findByRole("button", { name: "Edit details" }));   // ALV-N027 F6 (row 12): editing is its own page
    const city = await screen.findByLabelText("City *");
    // The panel re-seeds its form from the loaded patient in an effect that runs after the field first appears; an edit made before that effect has run
    // is overwritten by it (the former intermittent "AustinDallas"). Let the pending effects run first, then watch each step land before the next.
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled(); // nothing changed yet

    await userEvent.clear(city);
    await waitFor(() => expect(city).toHaveValue(""));
    await userEvent.type(city, "Dallas");
    await waitFor(() => expect(city).toHaveValue("Dallas"));
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(server.callsTo("PUT", `/api/patients/${A}`)).toHaveLength(1));
    const put = server.callsTo("PUT", `/api/patients/${A}`)[0];
    expect(put.body).toMatchObject({ city: "Dallas", firstName: "Ann", rowVersion: "v1" });
    expect(put.headers["X-CSRF-Token"]).toBe("csrf-1");
    // back on the read-only Details: the saved value, the saved status, nothing unsaved
    await waitFor(() => expect(screen.getByText("Dallas", { selector: "dd" })).toBeInTheDocument());
    expect(await screen.findByText("Patient details saved.")).toHaveAttribute("role", "status");
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
  });

  it("prompts for a required field that was cleared and sends nothing", async () => {
    open(`/patients/${A}`);
    await userEvent.click(await screen.findByRole("button", { name: "Edit details" }));   // ALV-N027 F6 (row 12): editing is its own page
    await userEvent.clear(await screen.findByLabelText("Phone *"));
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Phone is required.")).toBeInTheDocument();
    expect(server.callsTo("PUT", "/api/patients")).toHaveLength(0);
    await waitFor(() => expect(screen.getByLabelText("Phone *")).toHaveFocus());
  });

  it("shows the server's field messages for values it rejects", async () => {
    server.fail(`PUT /api/patients/${A}`, json(400, { error: "validation_failed", message: "x", fieldErrors: { email: "Email must look like name@example.com." } }));
    open(`/patients/${A}`);
    await userEvent.click(await screen.findByRole("button", { name: "Edit details" }));   // ALV-N027 F6 (row 12): editing is its own page
    await userEvent.type(await screen.findByLabelText("Email"), "nope");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Email must look like name@example.com.")).toBeInTheDocument();
  });

  it("a conflicting edit by someone else is never overwritten: the user is told, and Reload brings in the current version", async () => {
    open(`/patients/${A}`);
    await userEvent.click(await screen.findByRole("button", { name: "Edit details" }));   // ALV-N027 F6 (row 12): editing is its own page
    const city = await screen.findByLabelText("City *");
    server.patients.get(A)!.city = "Houston"; // someone else saves first...
    server.patients.get(A)!.version = 2;      // ...which moves the version on

    await userEvent.clear(city);
    await userEvent.type(city, "Dallas");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const banner = await screen.findByText("Someone else changed this while you were editing");
    expect(banner).toBeInTheDocument();
    expect(server.patients.get(A)!.city).toBe("Houston"); // nothing was overwritten

    await userEvent.click(screen.getByRole("button", { name: "Reload current version" }));
    await waitFor(() => expect(screen.getByLabelText("City *")).toHaveValue("Houston"));
    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();
  });

  it("is read-only without the EditPatients permission", async () => {
    server.permissions = ["ViewPatientRecords"];
    open(`/patients/${A}`);

    expect(await screen.findByText("You can view this patient but not change them.")).toBeInTheDocument();
    expect(screen.queryByLabelText("First name *")).not.toBeInTheDocument();                                   // ALV-N027 F6 (row 12): read-only view
    expect(screen.queryByRole("button", { name: "Edit details" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deactivate patient" })).not.toBeInTheDocument();
  });

  it("without EditPatients a direct visit to the edit address shows the permission page, no form, and sends no update (ALV-N027 F6, row 12)", async () => {
    server.permissions = ["ViewPatientRecords"];
    open(`/patients/${A}/details/edit`);
    await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
    expect(screen.queryByLabelText("First name *")).not.toBeInTheDocument();
    expect(server.callsTo("PUT", "/api/patients")).toHaveLength(0);
  });

  it("inactivating asks first, keeps the record, and the header then shows Inactive; reactivating restores it", async () => {
    const confirm = vi.spyOn(window, "confirm");                                                      // ALV-N025 (F-042): asked in the page, never by the browser
    open(`/patients/${A}`);

    await userEvent.click(await screen.findByRole("button", { name: "Deactivate patient" }));
    let dialog = screen.getByRole("alertdialog", { name: "Deactivate Ann Lee?" });
    expect(within(dialog).getByRole("button", { name: "Keep active" })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep active" }));                // declined
    expect(server.callsTo("PUT", `/api/patients/${A}/active`)).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Deactivate patient" }));
    dialog = screen.getByRole("alertdialog", { name: "Deactivate Ann Lee?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate patient" }));         // confirmed
    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(within(header()).getByText("Inactive")).toBeInTheDocument());
    expect(server.callsTo("PUT", `/api/patients/${A}/active`)[0].body).toMatchObject({ isActive: false, rowVersion: "v1" });
    expect(server.patients.has(A)).toBe(true);

    await userEvent.click(await screen.findByRole("button", { name: "Reactivate patient" }));
    await waitFor(() => expect(within(header()).queryByText("Inactive")).not.toBeInTheDocument());
    confirm.mockRestore();
  });

  it("shows why a guarantor cannot be inactivated", async () => {
    server.fail(`PUT /api/patients/${A}/active`, json(409, { error: "guarantor_in_use", message: "This patient is the guarantor for 1 active patient. Give them another guarantor before deactivating." }));
    open(`/patients/${A}`);

    await userEvent.click(await screen.findByRole("button", { name: "Deactivate patient" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Deactivate patient" }));   // ALV-N025 (F-042)

    expect(await screen.findByRole("alert")).toHaveTextContent("guarantor for 1 active patient");
    expect(within(header()).queryByText("Inactive")).not.toBeInTheDocument();
  });
});

describe("ALV-N025 (BR-02): the History page needs patient access", () => {
  it("an account without ViewPatientRecords that follows a History link directly gets the not-permitted state and no history is requested", async () => {
    server.permissions = ["ViewAuditLog"];                                                                   // an audit reader without patient access
    open(`/patients/${A}/history`);
    expect(await screen.findByText("You don't have permission to view this")).toBeInTheDocument();
    expect(server.callsTo("GET", `/api/patients/${A}/history`)).toHaveLength(0);
  });
});

describe("history", () => {
  it("lists changes newest first, describing relationship changes without exposing ids", async () => {
    server.history[A] = [
      { id: "1", changedAtUtc: "2026-10-02T10:00:00Z", changedByUserId: "u", changeType: "GuarantorChanged", fieldName: "guarantorPatientId", oldValue: null, newValue: G },
      { id: "2", changedAtUtc: "2026-10-02T09:00:00Z", changedByUserId: "u", changeType: "Updated", fieldName: "city", oldValue: "Austin", newValue: "Dallas" },
      { id: "3", changedAtUtc: "2026-10-02T08:00:00Z", changedByUserId: "u", changeType: "Inactivated", fieldName: "isActive", oldValue: "True", newValue: "False" },
    ];
    open(`/patients/${A}/history`);

    const table = await screen.findByRole("table", { name: /Changes to this patient record/ });
    const rows = within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").slice(1).map((c) => c.textContent));
    expect(rows).toEqual([["Guarantor", "None", "Set"], ["City", "Austin", "Dallas"], ["Status", "Active", "Inactive"]]);
    expect(table.textContent).not.toContain(G);
    expect(screen.getByText(/Registered /)).toBeInTheDocument();
  });

  it("ALV-N027 slice 8 step 3c (inventory gap 4): shows a date-of-birth change's old and new dates in the practice format", async () => {
    server.history[A] = [
      { id: "1", changedAtUtc: "2026-10-02T10:00:00Z", changedByUserId: "u", changeType: "Updated", fieldName: "dateOfBirth", oldValue: "1985-03-14", newValue: "1985-04-13" },
      { id: "2", changedAtUtc: "2026-10-02T09:00:00Z", changedByUserId: "u", changeType: "Updated", fieldName: "dateOfBirth", oldValue: null, newValue: "1985-03-14" },
    ];
    open(`/patients/${A}/history`);
    const table = await screen.findByRole("table", { name: /Changes to this patient record/ });
    const rows = within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").slice(1).map((c) => c.textContent));
    expect(rows).toEqual([["Date of birth", "03/14/1985", "04/13/1985"], ["Date of birth", "—", "03/14/1985"]]);
  });

  it("explains an empty history", async () => {
    open(`/patients/${A}/history`);
    expect(await screen.findByText("No changes yet")).toBeInTheDocument();
  });
});

describe("patient search", () => {
  it("lists patients by name, narrows as you type, and offers inactive ones only on request", async () => {
    server.patients.get(G)!.isActive = false;
    open("/patients");

    const table = await screen.findByRole("table", { name: /Patients, in name order/ });
    expect(within(table).getAllByRole("row").slice(1)).toHaveLength(2); // Ann, Ben (Gina is inactive)

    await userEvent.type(screen.getByLabelText("Search patients"), "ben");
    await waitFor(() => expect(within(screen.getByRole("table")).getAllByRole("row").slice(1)).toHaveLength(1));
    expect(within(screen.getByRole("table")).getByRole("link", { name: "Ben Moss" })).toHaveAttribute("href", `/patients/${B}`);
    expect(screen.getByText("1 patient shown")).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Search patients"));
    await userEvent.click(screen.getByLabelText("Include inactive patients"));
    await waitFor(() => expect(within(screen.getByRole("table")).getAllByRole("row").slice(1)).toHaveLength(3));
    expect(within(screen.getByRole("table")).getByText("Inactive")).toBeInTheDocument();
  });

  it("ALV-N025 (PD-21): the MRN is in the header, the details and the search results", async () => {
    server.patients.get(B)!.mrn = 63898432711;
    open(`/patients/${B}`);
    await waitFor(() => expect(within(header()).getByText("MRN 63898432711")).toBeInTheDocument());
    expect(await screen.findByTestId("patient-mrn")).toHaveTextContent("Patient number (MRN): 63898432711");

    open("/patients");
    const table = await screen.findByRole("table", { name: /Patients, in name order/ });
    expect(within(table).getByRole("columnheader", { name: "MRN" })).toBeInTheDocument();
    expect(within(table).getByText("63898432711")).toBeInTheDocument();
    expect(screen.getByLabelText("Search patients")).toHaveAttribute("placeholder", expect.stringContaining("11-digit MRN"));
  });

  // ALV-N027 slice 8 (gap 3): captured before the change as stored ISO ("1990-01-01", baseline review R04); since step 3c the search results show the
  // date of birth in the practice format (date-only, no zone): "01/01/1990" in Ben Moss's row under MDY.
  it("shows each patient's date of birth in the results row in the practice date format", async () => {
    open("/patients");
    const table = await screen.findByRole("table", { name: /Patients, in name order/ });
    const ben = within(table).getByRole("link", { name: "Ben Moss" }).closest("tr")!;
    expect(within(ben).getByRole("cell", { name: "01/01/1990" })).toBeInTheDocument();
  });

  it("ALV-N027 slice 8 step 3c: an open search re-renders its dates of birth when an identity refresh brings another date format", async () => {
    server.patients.get(B)!.dateOfBirth = "1985-03-14";                                 // MDY and DMY read differently for this date
    open("/patients");
    const table = await screen.findByRole("table", { name: /Patients, in name order/ });
    const ben = () => within(table).getByRole("link", { name: "Ben Moss" }).closest("tr")!;
    expect(within(ben()).getByRole("cell", { name: "03/14/1985" })).toBeInTheDocument();
    server.sessionDateFormat = "DMY";                                                    // the practice changed its setting
    act(() => { window.dispatchEvent(new Event("focus")); });                            // the app's own identity refresh, no navigation
    await waitFor(() => expect(within(ben()).getByRole("cell", { name: "14/03/1985" })).toBeInTheDocument());
  });

  it("says so when nothing matches, and when the search itself fails", async () => {
    open("/patients");
    await userEvent.type(await screen.findByLabelText("Search patients"), "zzz");
    expect(await screen.findByText("No patients found")).toBeInTheDocument();

    server.fail("POST /api/patients/search", json(500, { error: "boom" }));
    await userEvent.type(screen.getByLabelText("Search patients"), "q");
    expect(await screen.findByText("Could not search patients")).toBeInTheDocument();
  });

  it("U-124: the search term travels in the request body, never in the URL, with the same filters and limit", async () => {
    open("/patients");
    await userEvent.type(await screen.findByLabelText("Search patients"), "Moss");
    await waitFor(() => expect(server.searchRequests.some((r) => r.body?.q === "Moss")).toBe(true));   // the typed search (the first one is the empty list)
    expect(await screen.findByRole("link", { name: "Ben Moss" })).toBeInTheDocument();
    const searches = server.searchRequests.filter((r) => r.body?.q === "Moss");
    expect(searches.length).toBeGreaterThan(0);
    for (const r of searches) {
      expect(r.method).toBe("POST");
      expect(r.url).toBe("/api/patients/search");
      expect(r.body).toEqual({ q: "Moss", includeInactive: false, take: 25 });
    }
    expect(server.searchRequests.some((r) => /moss/i.test(r.url)), "no URL carries the name").toBe(false);
  });

  it("U-124 negative control: the old address form (the name in ?q=) is refused, so it can never come back unnoticed", async () => {
    const res = await fetch("/api/patients?q=Moss&includeInactive=false&take=25");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("search_term_in_url");
  });

  it("opens a patient from the results, putting them in context", async () => {
    open("/patients");
    await userEvent.click(await screen.findByRole("link", { name: "Ben Moss" }));
    await waitFor(() => expect(within(header()).getByText("Ben Moss")).toBeInTheDocument());
    expect(window.location.pathname).toBe(`/patients/${B}`);
  });

  it("offers Register new patient only with the RegisterPatients permission", async () => {
    server.permissions = ["ViewPatientRecords"];
    open("/patients");
    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: "Register new patient" })).not.toBeInTheDocument();
  });
});

describe("exporting and importing a patient (STORY-018)", () => {
  it("offers Export patient file only with the ExportPatientData permission", async () => {
    server.permissions = ["ViewPatientRecords", "ExportPatientData"];
    open(`/patients/${A}`);
    expect(await screen.findByRole("button", { name: "Export patient file" })).toBeInTheDocument();
  });

  it("does not offer Export patient file to someone without that permission", async () => {
    server.permissions = ["ViewPatientRecords", "RegisterPatients", "EditPatients"];
    open(`/patients/${A}`);
    await screen.findByRole("heading", { name: "Patient workspace" });
    expect(screen.queryByRole("button", { name: "Export patient file" })).not.toBeInTheDocument();
  });

  it("does not offer Export patient file on a record that was merged into another, even to someone who may export", async () => {
    const M = "dddddddd-0000-0000-0000-000000000004";
    server.add(makePatient({ id: M, firstName: "Anne", lastName: "Lee", isActive: false, mergedAtUtc: "2026-10-25T10:00:00Z" } as never));
    server.permissions = ["ViewPatientRecords", "ExportPatientData"];
    open(`/patients/${M}`);
    await screen.findByRole("heading", { name: "Patient workspace" });
    expect(screen.queryByRole("button", { name: "Export patient file" })).not.toBeInTheDocument();
  });

  it("shows the Import a patient menu entry only with the ImportPatientData permission", async () => {
    server.permissions = ["ViewPatientRecords", "ImportPatientData"];
    const { unmount } = open("/patients");
    expect(await screen.findByRole("link", { name: "Import a patient", hidden: true })).toHaveAttribute("href", "/admin/patient-import");
    unmount();

    server.permissions = ["ViewPatientRecords", "RegisterPatients"];
    open("/patients");
    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: "Import a patient", hidden: true })).not.toBeInTheDocument();
  });
});
