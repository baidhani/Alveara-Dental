import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { FakePatientServer, makePatient } from "../test/fakePatientServer";

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12; owner 2026-11-30): Details is read-only; "Edit details" opens /patients/{id}/details/edit. Through the real <App />
 * against the in-memory patient API: the save body equals the one the unchanged product sent (recorded at 620478a), focus targets after Save and Cancel,
 * deep link and refresh, a declined leave, a merged record, and the view-only route.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
const M = "dddddddd-0000-0000-0000-000000000004";
/** The PUT body the unchanged product (620478a) sent for "City: Dallas" on this patient - recorded before the conversion. */
const BASELINE_BODY = {
  firstName: "Ann", middleName: "", lastName: "Lee", dateOfBirth: "1985-03-09", sex: "Female", phone: "555-010-0100", email: "", addressLine1: "1 Main St",
  addressLine2: "", city: "Dallas", state: "TX", postalCode: "78701", country: "US", rowVersion: "v1",
};

let server: FakePatientServer;
function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}
beforeEach(() => {
  server = new FakePatientServer();
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.add(makePatient({ id: M, firstName: "Anne", lastName: "Lee", isActive: false, mergedAtUtc: "2026-10-25T10:00:00Z" } as never));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

const editDetails = async () => userEvent.click(await screen.findByRole("button", { name: "Edit details" }));
const changeCity = async (to: string) => {
  const city = await screen.findByLabelText("City *");
  await act(async () => {});                                                     // the form seeds itself from the patient after it first renders
  await userEvent.clear(city);
  await userEvent.type(city, to);
  await waitFor(() => expect(city).toHaveValue(to));
};

describe("patient details: read-only view and edit page (ALV-N027 F6, row 12)", () => {
  it("the save body is exactly the unchanged product's; Save returns to Details with the status and focus on the visible Edit details button (addendum R02)", async () => {
    open(`/patients/${A}`);
    await editDetails();
    expect(window.location.pathname).toBe(`/patients/${A}/details/edit`);
    expect(screen.getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");
    await changeCity("Dallas");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(server.callsTo("PUT", `/api/patients/${A}`)).toHaveLength(1));
    expect(server.callsTo("PUT", `/api/patients/${A}`)[0].body).toEqual(BASELINE_BODY);
    await waitFor(() => expect(window.location.pathname).toBe(`/patients/${A}`));
    await waitFor(() => expect(window.location.search).toBe(""));                // no unintended query (for example "?index")
    expect(await screen.findByText("Patient details saved.")).toHaveAttribute("role", "status");
    const edit = screen.getByRole("button", { name: "Edit details" });
    await waitFor(() => expect(edit).toHaveFocus());
    expect(edit).toBeVisible();
    expect(edit).toHaveAttribute("data-focus-return");                                          // drawn with the focus ring even after a mouse click
    await userEvent.tab();
    expect(edit).not.toHaveAttribute("data-focus-return");                                      // and only until focus moves on
    expect(screen.getByRole("region", { name: "Details" })).toBeInTheDocument();                   // the section keeps its accessible name
    expect(screen.getByRole("heading", { name: "Details", level: 2 })).toHaveClass("visually-hidden");
  });

  it("after Save, when Edit details is not there, focus falls back to the active layout's Details tab and the status is still said (addendum R02)", async () => {
    // the return state Save hands to Details, on a record that offers no Edit details (merged)
    window.history.pushState({ usr: { notice: "Patient details saved.", focus: "edit" }, key: "saved", idx: 0 }, "", `/patients/${M}`);
    render(<App />);
    expect(await screen.findByText("Patient details saved.")).toHaveAttribute("role", "status");
    expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();
    const tab = screen.getAllByRole("tab", { name: "Details" }).find((t) => t.getAttribute("aria-selected") === "true")!;
    await waitFor(() => expect(tab).toHaveFocus());
  });

  it("Cancel with nothing typed returns at once and focuses Edit details; nothing is sent", async () => {
    open(`/patients/${A}`);
    await editDetails();
    await screen.findByLabelText("City *");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit details" })).toHaveFocus());
    expect(server.callsTo("PUT", "/api/patients")).toHaveLength(0);
  });

  it("Cancel with typing asks first: declining keeps the page and the typing; discarding returns, focuses Edit details and sends nothing", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    open(`/patients/${A}`);
    await editDetails();
    await changeCity("Waco");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe(`/patients/${A}/details/edit`);
    expect(screen.getByLabelText("City *")).toHaveValue("Waco");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit details" })).toHaveFocus());
    expect(server.callsTo("PUT", "/api/patients")).toHaveLength(0);
    confirm.mockRestore();
  });

  it("a deep link and a refresh of the edit address load the form from the server", async () => {
    const first = open(`/patients/${A}/details/edit`);
    expect(await screen.findByLabelText("First name *")).toHaveValue("Ann");
    expect(screen.getByRole("group", { name: "Personal details" })).toBeInTheDocument();             // ALV-N039 R03: same term as Register patient and the view
    first.unmount();
    open(`/patients/${A}/details/edit`);
    expect(await screen.findByLabelText("First name *")).toHaveValue("Ann");
  });

  it("a merged record's edit address shows no form, says why, and goes back to Details with focus on its heading", async () => {
    open(`/patients/${M}/details/edit`);
    expect(await screen.findByText("These details can no longer be changed")).toBeInTheDocument();
    expect(screen.queryByLabelText("First name *")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to details" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Details", level: 2 })).toHaveFocus());
    expect(server.callsTo("PUT", "/api/patients")).toHaveLength(0);
  });

  it("Patient status stays on the read-only Details view with its own permission (owner Q1 (a))", async () => {
    open(`/patients/${A}`);
    expect(await screen.findByRole("button", { name: "Deactivate patient" })).toBeInTheDocument();
    expect(screen.queryByLabelText("First name *")).not.toBeInTheDocument();
  });
});
