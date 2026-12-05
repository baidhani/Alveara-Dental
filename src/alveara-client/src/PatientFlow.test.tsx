import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { App } from "./App";
import { FakeFlowServer } from "./test/fakeFlowServer";
import { makePatient } from "./test/fakePatientServer";

/**
 * STORY-011, reworked for ALV-N021 A2: a patient's visit from the calendar drawer, through the real <App /> against the in-memory visit fake. The rules
 * (who, when, the one path, the checkout gate) are proven by the backend tests; what is proven here is that the drawer draws exactly the server's actions
 * for the signed-in user (the same list the Visit board uses), moves through visits/{id}/state with the version it loaded, shows blocked actions with the
 * server's reason, asks for a reason or category where the server needs one, says who the visit waits for, and explains every refusal in words.
 */
const ANN = "aaaaaaaa-0000-0000-0000-000000000001";
const DAY = "2030-01-14";
const ALL = ["ViewPatientRecords", "ViewSchedule", "ManageAppointments", "UpdateVisitFlow", "UpdateChairsideFlow", "ReassignAppointmentProvider"];

let server: FakeFlowServer;

beforeEach(() => {
  server = new FakeFlowServer();
  server.permissions = ALL;
  server.add(makePatient({ id: ANN, firstName: "Ann", lastName: "Lee" }));
  for (const p of server.providers) p.weeklyAvailability.push({ dayOfWeek: 1, startLocal: "08:00", endLocal: "17:00" } as never);
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

const block = (id: string) => document.querySelector(`[data-appointment="${id}"]`) as HTMLElement;
const moves = (id: string) => server.callsToSchedule("POST", "/api/visits").filter((c) => c.url === `/api/visits/${id}/state`);

async function openAppointment(id: string) {
  window.history.pushState({}, "", "/calendar");
  const view = render(<App />);
  fireEvent.change(await screen.findByLabelText("Date"), { target: { value: DAY } });
  await screen.findByRole("heading", { name: /\d{2}\/\d{2}\/\d{4}/ });   // ALV-N027 slice 8 step 3a: the day heading in the practice format (MDY)
  await userEvent.click(await waitFor(() => { const b = block(id); expect(b).toBeInTheDocument(); return b; }));
  const d = within(screen.getByRole("dialog"));
  await d.findByRole("table", { name: /What happened/ });
  return { view, d };
}

describe("moving a patient through the visit", () => {
  it("offers Confirm first (no check-in shortcut), then Check in, moving through visits/{id}/state with the version it loaded and saying who is next", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    const { d } = await openAppointment(a.id);
    expect(await d.findByRole("button", { name: "Confirm" })).toBeEnabled();
    expect(d.queryByRole("button", { name: "Check in" })).not.toBeInTheDocument();
    expect(d.getByText("Waiting for the front desk to confirm.")).toBeInTheDocument();

    await userEvent.click(d.getByRole("button", { name: "Confirm" }));
    expect(await d.findByText("Confirmed. Waiting for the front desk to check the patient in.")).toBeInTheDocument();
    expect(moves(a.id).at(-1)!.body).toEqual({ target: "Confirmed", rowVersion: "a1" });

    await userEvent.click(await d.findByRole("button", { name: "Check in" }));
    expect(await d.findByText("Patient checked in. Waiting for chairside staff to mark the patient ready.")).toBeInTheDocument();
    expect(d.getByTestId("flow-badge")).toHaveTextContent("Checked in");
    expect(d.queryByText("Scheduled", { selector: ".cal-badge" })).not.toBeInTheDocument();   // F-055: one chip, the visit's state
    expect(d.getByText("Checked in at", { selector: "dt" })).toBeInTheDocument();
    await waitFor(() => expect(block(a.id)).toHaveTextContent("09:00–10:00 · Checked in"));
    for (const name of ["Reschedule", "Cancel appointment", "Mark no-show"]) expect(d.queryByRole("button", { name })).not.toBeInTheDocument(); // arrived
  });

  it("walks the whole path from the drawer to Completed, asking before completing, and every step is in the history", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    const { d } = await openAppointment(a.id);
    for (const name of ["Confirm", "Check in", "Mark ready", "Seat patient", "Start treatment", "End treatment / ready for checkout"]) {
      await userEvent.click(await d.findByRole("button", { name }));
      await waitFor(() => expect(d.queryByRole("button", { name })).not.toBeInTheDocument());
    }
    expect(d.getByTestId("flow-badge")).toHaveTextContent("Ready for checkout");

    await userEvent.click(await d.findByRole("button", { name: "Complete visit" }));
    expect(d.getByText("Complete the visit for Ann Lee? This cannot be undone.")).toBeInTheDocument();
    await userEvent.click(d.getByRole("button", { name: "Yes, complete the visit" }));
    expect(await d.findByText("Visit completed.", { selector: "p" })).toBeInTheDocument();
    expect(a.flowState).toBe("Completed");
    const history = d.getByRole("table", { name: /What happened/ });
    await waitFor(() => expect(within(history).getByText("Visit completed")).toBeInTheDocument());
    for (const step of ["Confirmed", "Patient checked in", "Marked ready", "Seated", "Treatment started", "Ready for checkout"]) expect(within(history).getByText(step)).toBeInTheDocument();
  });

  it("undoes a check-in only with a reason, and the reason shows in the history", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "CheckedIn" });
    const { d } = await openAppointment(a.id);
    await userEvent.click(await d.findByRole("button", { name: "Undo check-in" }));
    await userEvent.click(d.getByRole("button", { name: "Undo check-in" }));   // the form's submit, no reason yet
    expect(d.getByText("Give a reason.")).toBeInTheDocument();

    await userEvent.type(d.getByLabelText("Reason (required)"), "Checked in the wrong patient");
    await userEvent.click(d.getByRole("button", { name: "Undo check-in" }));
    expect(await d.findByText(/^Check-in undone\./)).toBeInTheDocument();
    expect(a.flowState).toBe("Confirmed");
  });
});

describe("blocked actions, reasons and refusals", () => {
  it("shows check-in on blocked time disabled with the server's reason, and keeping it with a reason makes check-in available", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "Confirmed" });
    a.blockFlagged = true;
    const { d } = await openAppointment(a.id);
    const checkIn = await d.findByRole("button", { name: "Check in" });
    expect(checkIn).toBeDisabled();
    expect(checkIn).toHaveAccessibleDescription("The provider has blocked this time. Reschedule, reassign, cancel or keep the appointment first.");
    expect(d.getByTestId("block-flag")).toHaveTextContent("Blocked time");
    expect(block(a.id)).toHaveTextContent("· Blocked time");

    await userEvent.click(d.getByRole("button", { name: "Keep despite blocked time" }));
    await userEvent.type(d.getByLabelText("Reason (required)"), "Seen before the course");
    await userEvent.click(d.getByRole("button", { name: "Keep appointment" }));
    expect(await d.findByText(/^Appointment kept despite the blocked time\./)).toBeInTheDocument();
    await waitFor(() => expect(d.getByRole("button", { name: "Check in" })).toBeEnabled());
  });

  it("shows Complete disabled with the checkout sentence while checkout items are open", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "CheckedOut" });
    server.checkoutOpen.add(a.id);
    const { d } = await openAppointment(a.id);
    const complete = await d.findByRole("button", { name: "Complete visit" });
    expect(complete).toBeDisabled();
    expect(complete).toHaveAccessibleDescription("Ready for checkout — the patient has not been marked as left.");
  });

  it("changes the provider from the drawer only with a reason, and the booking moves", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    const { d } = await openAppointment(a.id);
    await userEvent.click(await d.findByRole("button", { name: "Change provider or room" }));
    await userEvent.selectOptions(d.getByLabelText("Provider"), "Dr. Patel");
    await userEvent.type(d.getByLabelText("Reason for changing the provider (required)"), "Dr. Rivera is off sick");
    await userEvent.click(d.getByRole("button", { name: "Save" }));

    expect(await d.findByText(/^Provider changed\./)).toBeInTheDocument();
    expect(a.providerName).toBe("Dr. Patel");
    expect(d.getByText("Dr. Patel", { selector: "dd" })).toBeInTheDocument();
  });

  it("reports a change someone else made first as a conflict, applies nothing on top, and Reload shows the current appointment", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "CheckedIn" });
    const { d } = await openAppointment(a.id);
    await d.findByRole("button", { name: "Mark ready" });
    server.moveBehindTheScenes(a.id, "Ready");

    await userEvent.click(d.getByRole("button", { name: "Undo check-in" }));
    await userEvent.type(d.getByLabelText("Reason (required)"), "Wrong patient");
    await userEvent.click(d.getByRole("button", { name: "Undo check-in" }));
    expect(await screen.findByText("Someone else changed this while you were editing")).toBeInTheDocument();
    expect(d.getByRole("form", { name: "Undo check-in for Ann Lee" })).toContainElement(screen.getByText("Someone else changed this while you were editing"));   // inside the step (F5 part 13)
    expect(a.flowState).toBe("Ready");
    await userEvent.click(screen.getByRole("button", { name: /Reload/ }));
    // kept: undo is still offered at Ready, so the step stays with the reason; Back (and Discard) then shows the current appointment
    await waitFor(() => expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument());
    expect(d.getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    await userEvent.click(d.getByRole("button", { name: "Back to appointment" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(d.getByTestId("flow-badge")).toHaveTextContent("Ready"));
  });

  it("explains a refused move in the server's words and leaves the appointment as it was", async () => {
    server.seed({ start: `${DAY}T08:00`, patientName: "Bo Kim", flowState: "Seated" });
    const a = server.seed({ start: `${DAY}T11:00`, patientName: "Ann Lee", flowState: "Ready" });
    const { d } = await openAppointment(a.id);
    await userEvent.click(await d.findByRole("button", { name: "Seat patient" }));

    expect(await d.findByRole("alert")).toHaveTextContent("That operatory is occupied by a patient who is seated or in treatment.Nothing was changed.");
    expect(a.flowState).toBe("Ready");
  });
});

describe("who can do what", () => {
  it("a role that can only view the schedule sees where the patient is and who is next, but has no buttons", async () => {
    server.permissions = ["ViewSchedule"];
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "CheckedIn" });
    const { d } = await openAppointment(a.id);
    expect(d.getByTestId("flow-badge")).toHaveTextContent("Checked in");
    expect(await d.findByText("Waiting for chairside staff to mark the patient ready.")).toBeInTheDocument();
    expect(d.queryByRole("group", { name: "Patient flow" })).not.toBeInTheDocument();
    expect(d.queryByRole("group", { name: "Booking" })).not.toBeInTheDocument();
  });

  it("a cancelled appointment offers no flow and no booking changes", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", status: "Cancelled", cancelReason: "Illness" });
    const { d } = await openAppointment(a.id);
    expect(d.queryByRole("group", { name: "Patient flow" })).not.toBeInTheDocument();
    expect(d.queryByRole("group", { name: "Booking" })).not.toBeInTheDocument();
    expect(d.queryByTestId("flow-badge")).not.toBeInTheDocument();
  });
});

describe("accessibility", () => {
  it("the drawer with its action groups, a disabled action and a reason form has no axe violations, and focus survives a move", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "Confirmed" });
    a.blockFlagged = true;
    const { view, d } = await openAppointment(a.id);
    expect(await d.findByRole("group", { name: "Patient flow" })).toBeInTheDocument();
    expect(d.getByRole("group", { name: "Booking" })).toBeInTheDocument();
    expect(await axe(view.container)).toHaveNoViolations();

    await userEvent.click(d.getByRole("button", { name: "Keep despite blocked time" }));
    expect(await axe(view.container)).toHaveNoViolations();
    await userEvent.type(d.getByLabelText("Reason (required)"), "Seen before the course");
    await userEvent.click(d.getByRole("button", { name: "Keep appointment" }));
    await d.findByText(/^Appointment kept/);
    expect(document.activeElement).toBe(document.getElementById("cal-drawer-title"));
  });
});

// ALV-N027 F5 part 16 (U-071, row 25): Reschedule, Change provider or room and Complete visit are steps of the drawer (one at a time, nothing stacked over
// it); their input and the inline Note are told to the drawer in the change event itself, so Escape, Back, Close panel and opening another appointment all
// meet the same discard question at once.
describe("the drawer's steps (ALV-N027 F5 part 16)", () => {
  const question = () => screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
  const surface = () => (screen.queryByRole("dialog") ?? screen.getByRole("alertdialog")) as HTMLElement;

  it("Complete visit is a step: Keep visit open has the first focus, Escape goes back to the details, and a double press completes once", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "CheckedOut" });
    const { d } = await openAppointment(a.id);
    await userEvent.click(await d.findByRole("button", { name: "Complete visit" }));
    const step = await d.findByRole("group", { name: "Confirm: Complete visit for Ann Lee" });
    await waitFor(() => expect(document.activeElement).toBe(within(step).getByRole("button", { name: "Keep visit open" })));
    expect(d.queryByRole("button", { name: "Complete visit" })).not.toBeInTheDocument();      // the step replaces the details
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(d.getByRole("button", { name: "Complete visit" })));
    expect(screen.getByRole("dialog")).toBeInTheDocument();                                      // the drawer stays open
    expect(moves(a.id)).toHaveLength(0);

    await userEvent.click(d.getByRole("button", { name: "Complete visit" }));
    await userEvent.dblClick(await d.findByRole("button", { name: "Yes, complete the visit" }));
    expect(await d.findByText("Visit completed.", { selector: "p" })).toBeInTheDocument();
    expect(moves(a.id)).toHaveLength(1);
    expect(a.flowState).toBe("Completed");
  });

  it("a provider chosen and Escape pressed at once meets the discard question; Keep editing keeps the choice and the reason, Discard sends nothing", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    const { d } = await openAppointment(a.id);
    await userEvent.click(await d.findByRole("button", { name: "Change provider or room" }));
    await userEvent.selectOptions(d.getByLabelText("Provider"), "Dr. Patel");
    fireEvent.change(d.getByLabelText("Reason for changing the provider (required)"), { target: { value: "Off sick" } });
    fireEvent.keyDown(surface(), { key: "Escape" });                                             // the same tick as the change
    await userEvent.click(within(await question()).getByRole("button", { name: "Keep editing" }));
    expect(d.getByLabelText("Provider")).toHaveDisplayValue("Dr. Patel");
    expect(d.getByLabelText("Reason for changing the provider (required)")).toHaveValue("Off sick");

    await userEvent.click(d.getByRole("button", { name: "Back to appointment" }));
    await userEvent.click(within(await question()).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(document.activeElement).toBe(d.getByRole("button", { name: "Change provider or room" })));
    expect(a.providerName).toBe("Dr. Rivera");                                                    // nothing was stored
  });

  it("a typed new time meets the discard question on Escape at once and when another appointment is opened; Keep editing keeps the exact time", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    const b = server.seed({ start: `${DAY}T13:00`, patientName: "Bo Kim" });
    const { d } = await openAppointment(a.id);
    await userEvent.click(await d.findByRole("button", { name: "Reschedule" }));
    fireEvent.change(d.getByLabelText("Start time *"), { target: { value: "11:15" } });
    fireEvent.keyDown(surface(), { key: "Escape" });
    await userEvent.click(within(await question()).getByRole("button", { name: "Keep editing" }));
    expect(d.getByLabelText("Start time *")).toHaveValue("11:15");

    await userEvent.click(block(b.id));
    await userEvent.click(within(await question()).getByRole("button", { name: "Keep editing" }));
    expect(d.getByLabelText("Start time *")).toHaveValue("11:15");                               // still Ann's step, exactly as typed
    expect(a.startLocal).toBe(`${DAY}T09:00`);
  });

  it("an edited, unsaved Note meets the discard question and Discard stores nothing; after Save the drawer closes at once", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    const { d } = await openAppointment(a.id);
    fireEvent.change(d.getByLabelText("Note"), { target: { value: "Prefers mornings" } });
    fireEvent.keyDown(surface(), { key: "Escape" });
    await userEvent.click(within(await question()).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(server.callsToSchedule("PUT", "/api/appointments").filter((c) => c.url.includes("/notes"))).toHaveLength(0);
    expect(a.notes ?? "").toBe("");

    await userEvent.click(block(a.id));
    const d2 = within(await screen.findByRole("dialog"));
    await userEvent.type(await d2.findByLabelText("Note"), "Prefers mornings");
    await userEvent.click(d2.getByRole("button", { name: "Save note" }));
    await screen.findByText(/^Note saved\./);                                                     // the drawer is drawn again after the save
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());            // saved: nothing left to discard
    expect(a.notes).toBe("Prefers mornings");
  });
});

// ALV-N027 F5 part 16: the focus defect after Back + Discard changes (found in part 16, already present in the part 13 Cancel step) for each step kind
describe("focus after Back and Discard changes in a drawer step (ALV-N027 F5 part 16)", () => {
  for (const [open, field, value] of [["Reschedule", "Start time *", "11:15"], ["Cancel appointment", "Note (optional)", "x"]] as const) {
    it(`${open}: focus returns to the ${open} action, not the Note`, async () => {
      const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
      const { d } = await openAppointment(a.id);
      await userEvent.click(await d.findByRole("button", { name: open }));
      fireEvent.change(d.getByLabelText(field), { target: { value } });
      await userEvent.click(d.getByRole("button", { name: /^Back/ }));
      await userEvent.click(within(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).getByRole("button", { name: "Discard changes" }));
      await waitFor(() => expect(document.activeElement).toBe(d.getByRole("button", { name: open })));
      expect(a.startLocal).toBe(`${DAY}T09:00`);
      expect(a.status).toBe("Scheduled");
    });
  }
});
