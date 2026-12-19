import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakePatientServer, makePatient } from "./test/fakePatientServer";

/**
 * ALV-N039 (U-101, owner 2026-12-19): the read-only Details as two cards - Personal details and Contact details - with the same 13 fields and values,
 * "—" for an empty value (screen readers hear "Not recorded"), no visible Details heading (still named for screen readers), and the separate Edit details.
 * Also U-100 across a patient switch: the selector stays in the heading row with the account's layout.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
const LONG_EMAIL = "a.very.long.synthetic.address.for.wrapping.checks.only@example-sample-practice.test";

let server: FakePatientServer;
function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}
function go(path: string) {
  act(() => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}
const card = (name: string) => screen.findByRole("region", { name });
const facts = (el: HTMLElement) => [...el.querySelectorAll("dt")].map((dt) => [dt.textContent, (dt.nextElementSibling as HTMLElement).textContent]);

beforeEach(() => {
  server = new FakePatientServer();
  server.add(makePatient({ id: A, firstName: "Ann", middleName: "", lastName: "Lee", email: LONG_EMAIL, addressLine2: "" }));
  server.add(makePatient({ id: B, firstName: "Ben", middleName: "Q", lastName: "Moss", sex: "", phone: "555-020-0200", email: "ben@example.com", addressLine2: "Unit 4",
    city: "Toronto", state: "ON", postalCode: "M5V 2T6", country: "CA" }));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

describe("ALV-N039 (U-101): the Details cards", () => {
  it("shows Personal details and Contact details with all 13 fields, in the agreed order and names", async () => {
    open(`/patients/${A}`);
    const personal = await card("Personal details");
    const contact = await card("Contact details");
    expect(within(personal).getByRole("heading", { level: 3, name: "Personal details" })).toBeInTheDocument();
    expect(within(contact).getByRole("heading", { level: 3, name: "Contact details" })).toBeInTheDocument();
    expect(screen.queryByText("Demographics")).toBeNull();
    await waitFor(() => expect(facts(personal).map(([l]) => l)).toEqual(["First name", "Middle", "Last name", "Sex", "Date of birth"]));
    expect(facts(contact).map(([l]) => l)).toEqual(["Phone", "Email", "Address", "Address line 2", "City", "State", "Postal code", "Country"]);
    expect(facts(personal)).toEqual([["First name", "Ann"], ["Middle", "—Not recorded"], ["Last name", "Lee"], ["Sex", "Female"], ["Date of birth", "03/09/1985"]]);
    expect(facts(contact)).toEqual([["Phone", "555-010-0100"], ["Email", LONG_EMAIL], ["Address", "1 Main St"], ["Address line 2", "—Not recorded"],
      ["City", "Austin"], ["State", "TX"], ["Postal code", "78701"], ["Country", "United States"]]);
  });

  it("an empty value shows a dash that screen readers skip, and reads Not recorded to them; an explicit Not specified stays as it is", async () => {
    open(`/patients/${A}`);
    const middle = (await screen.findByText("Middle", { selector: "dt" })).nextElementSibling as HTMLElement;
    expect(middle.querySelector('[aria-hidden="true"]')?.textContent).toBe("—");
    expect(within(middle).getByText("Not recorded")).toHaveClass("visually-hidden");
  });

  it("an explicit Not specified (no sex recorded) stays as it is", async () => {
    open(`/patients/${B}`);
    const personal = await card("Personal details");
    await waitFor(() => expect(facts(personal)[0][1]).toBe("Ben"));
    expect(facts(personal)[3]).toEqual(["Sex", "Not specified"]);
  });

  it("the address lines take a whole row; Sex starts the second row of the personal card", async () => {
    open(`/patients/${A}`);
    const contact = await card("Contact details");
    const row = (label: string, el: HTMLElement) => within(el).getByText(label, { selector: "dt" }).parentElement!;
    for (const l of ["Address", "Address line 2"]) expect(row(l, contact)).toHaveClass("alv-details-fact--wide");
    for (const l of ["Phone", "Email", "City", "State", "Postal code", "Country"]) expect(row(l, contact)).not.toHaveClass("alv-details-fact--wide");
    expect(row("Sex", await card("Personal details"))).toHaveClass("alv-details-fact--row-start");
  });

  it("has no visible Details heading, but the section is still named Details for screen readers, with the MRN and permission text", async () => {
    server.permissions = ["ViewPatientRecords"];
    open(`/patients/${A}`);
    const heading = await screen.findByRole("heading", { level: 2, name: "Details" });
    expect(heading).toHaveClass("visually-hidden");
    expect(screen.getByRole("region", { name: "Details" })).toContainElement(screen.getByTestId("patient-mrn"));
    expect(screen.getByText("You can view this patient but not change them.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();                        // the same visibility rule as before
  });

  it("ALV-N039 R03: MRN and Edit details share one row (MRN first); the status region sits below that row and before the cards, empty until a save", async () => {
    open(`/patients/${A}`);
    const edit = await screen.findByRole("button", { name: "Edit details" });
    const row = screen.getByTestId("patient-mrn").parentElement!;
    expect(row).toHaveClass("alv-details-head");
    expect([...row.children]).toEqual([screen.getByTestId("patient-mrn"), edit]);
    const status = row.nextElementSibling as HTMLElement;                                            // the Details section's own status region
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();
    expect(status).toHaveClass("alv-workspace__saved-slot");                                          // no reserved gap without a message
    expect(row.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(status.compareDocumentPosition(screen.getByRole("region", { name: "Personal details" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps Edit details for an editor, as its own page", async () => {
    open(`/patients/${A}`);
    expect(await screen.findByRole("button", { name: "Edit details" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /First name/ })).toBeNull();                        // Details itself is read-only
  });

  it("U-100: switching patient keeps the selector in the heading row and the account's layout", async () => {
    server.sessionLayout = "AllTabs";
    open(`/patients/${A}`);
    await waitFor(() => expect(screen.getByLabelText("Tab layout")).toHaveValue("AllTabs"));
    go(`/patients/${B}`);
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Patient context" })).getByText(/Ben/)).toBeInTheDocument());
    expect(document.querySelector(".alv-page-header")).toContainElement(screen.getByLabelText("Tab layout"));
    expect(screen.getByLabelText("Tab layout")).toHaveValue("AllTabs");
    expect(facts(await card("Personal details"))[0]).toEqual(["First name", "Ben"]);
  });
});

describe("ALV-N039 addendum R04: Patient status in the Personal details card", () => {
  const badge = () => screen.getByTestId("patient-status-badge");
  it("sits below the personal fields, after a divider, with an Active badge right after the heading; nothing below the cards", async () => {
    open(`/patients/${A}`);
    const personal = await card("Personal details");
    const heading = await within(personal).findByRole("heading", { name: "Patient status", level: 4 });
    expect(heading.nextElementSibling).toBe(badge());
    expect(badge()).toHaveTextContent(/^Active$/);
    expect(badge()).toHaveClass("alv-status-badge--active");
    const footer = personal.querySelector(".alv-details-card__footer")!;
    expect(personal.querySelector("dl")!.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(personal).getByText(/This patient is active/)).toBeInTheDocument();
    expect(within(personal).getByRole("button", { name: "Deactivate patient" })).toBeInTheDocument();
    expect(within(await card("Contact details")).queryByRole("heading", { name: "Patient status" })).toBeNull();
    expect(screen.getAllByRole("heading", { name: "Patient status" })).toHaveLength(1);
  });

  it("the badge, the explanation and the action change together after deactivating and reactivating; focus returns to the action", async () => {
    open(`/patients/${A}`);
    const personal = await card("Personal details");
    await userEvent.click(await within(personal).findByRole("button", { name: "Deactivate patient" }));
    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Deactivate patient" }));
    await waitFor(() => expect(badge()).toHaveTextContent(/^Inactive$/));
    expect(badge()).toHaveClass("alv-status-badge--inactive");
    expect(within(personal).getByText(/This patient is inactive/)).toBeInTheDocument();
    const reactivate = within(personal).getByRole("button", { name: "Reactivate patient" });
    await waitFor(() => expect(reactivate).toHaveFocus());
    expect(await screen.findByText("Patient deactivated.")).toHaveAttribute("role", "status");
    await userEvent.click(reactivate);
    await waitFor(() => expect(badge()).toHaveTextContent(/^Active$/));
    expect(within(personal).getByText(/This patient is active/)).toBeInTheDocument();
    expect(within(personal).getByRole("button", { name: "Deactivate patient" })).toHaveFocus();
    expect(await screen.findByText("Patient reactivated.")).toHaveAttribute("role", "status");
  });

  it("R05: after a held Reactivate, focus returns to the action only when it fell to the page, never from a control the user moved to", async () => {
    server.add(makePatient({ id: "eeeeeeee-0000-0000-0000-000000000005", firstName: "Ivy", lastName: "Lee", isActive: false } as never));
    open("/patients/eeeeeeee-0000-0000-0000-000000000005");
    const personal = await card("Personal details");
    // focus falls to the page while held (as a real browser does for a disabled button): it comes back
    let release = server.hold("PUT /api/patients/eeeeeeee-0000-0000-0000-000000000005/active");
    const reactivate = await within(personal).findByRole("button", { name: "Reactivate patient" });
    reactivate.focus();
    await userEvent.keyboard("{Enter}");
    document.body.tabIndex = -1;                                   // jsdom keeps focus on a disabled button; move it to the page by hand
    document.body.focus();
    document.body.removeAttribute("tabindex");
    expect(document.activeElement).toBe(document.body);
    await act(async () => { release(); });
    await waitFor(() => expect(badge()).toHaveTextContent(/^Active$/));
    await waitFor(() => expect(within(personal).getByRole("button", { name: "Deactivate patient" })).toHaveFocus());
    // the user moves to Edit details while held: it keeps focus
    await userEvent.click(within(personal).getByRole("button", { name: "Deactivate patient" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Deactivate patient" }));
    await waitFor(() => expect(badge()).toHaveTextContent(/^Inactive$/));
    release = server.hold("PUT /api/patients/eeeeeeee-0000-0000-0000-000000000005/active");
    within(personal).getByRole("button", { name: "Reactivate patient" }).focus();
    await userEvent.keyboard("{Enter}");
    const edit = screen.getByRole("button", { name: "Edit details" });
    edit.focus();
    await act(async () => { release(); });
    await waitFor(() => expect(badge()).toHaveTextContent(/^Active$/));
    expect(await screen.findByText("Patient reactivated.")).toBeInTheDocument();
    expect(edit).toHaveFocus();
  });

  it("is not shown to a viewer without EditPatients (the guard is unchanged)", async () => {
    server.permissions = ["ViewPatientRecords"];
    open(`/patients/${A}`);
    await card("Personal details");
    expect(screen.queryByRole("heading", { name: "Patient status" })).toBeNull();
    expect(screen.queryByTestId("patient-status-badge")).toBeNull();
    expect(screen.queryByRole("button", { name: /(De|Re)activate patient/ })).toBeNull();
  });

  it("is not shown on a merged record", async () => {
    server.add(makePatient({ id: "dddddddd-0000-0000-0000-000000000004", firstName: "Anne", lastName: "Lee", isActive: false, mergedAtUtc: "2026-10-25T10:00:00Z" } as never));
    open("/patients/dddddddd-0000-0000-0000-000000000004");
    await card("Personal details");
    expect(screen.queryByRole("heading", { name: "Patient status" })).toBeNull();
    expect(screen.queryByRole("button", { name: /(De|Re)activate patient/ })).toBeNull();
  });
});
