import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakeFlowServer } from "./test/fakeFlowServer";
import { json, makePatient } from "./test/fakePatientServer";

/**
 * ALV-N027 S3-11 (Amendment A4 R03 F5 part 13, row 25; owner 2026-11-30): cancel, undo check-in and keep despite blocked time are STEPS of the Calendar's
 * appointment drawer (D-5: the step replaces the drawer body, no stacked dialog). Through the real <App /> against the in-memory visit fake: the step's way
 * back is "Back to appointment"; Back, Escape, Close panel and choosing another appointment all ask before discarding what was entered, and Keep editing
 * keeps it; while a change saves, nothing can close, go back or switch; a refusal and a conflict are said once, inside the step; Reload after a conflict is
 * kept / gone / failed; after success focus is on the appointment heading, and after Back on the action that opened the step.
 */
const ANN = "aaaaaaaa-0000-0000-0000-000000000001";
const DAY = "2030-01-14";
const ALL = ["ViewPatientRecords", "ViewSchedule", "ManageAppointments", "UpdateVisitFlow", "UpdateChairsideFlow", "ReassignAppointmentProvider"];
const CONFLICT = "Someone else changed this while you were editing";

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
const drawer = () => within(screen.getByRole("dialog"));
const undoPosts = (id: string) => server.callsToSchedule("POST", "/api/visits").filter((c) => c.url === `/api/visits/${id}/undo-check-in`);

async function openAppointment(id: string) {
  window.history.pushState({}, "", "/calendar");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Date"), { target: { value: DAY } });
  await screen.findByRole("heading", { name: /\d{2}\/\d{2}\/\d{4}/ });   // ALV-N027 slice 8 step 3a: the day heading in the practice format (MDY)
  await userEvent.click(await waitFor(() => { const b = block(id); expect(b).toBeInTheDocument(); return b; }));
  await drawer().findByRole("table", { name: /What happened/ });
}

async function openUndoStep() {
  const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "CheckedIn" });
  await openAppointment(a.id);
  await userEvent.click(await drawer().findByRole("button", { name: "Undo check-in" }));
  await drawer().findByRole("heading", { name: "Undo check-in for Ann Lee" });
  return a;
}

describe("row 25: a reason step replaces the appointment body", () => {
  it("shows only the step, focused on its heading, with Back to appointment; Back with nothing entered returns at once to the action that opened it", async () => {
    await openUndoStep();
    expect(drawer().getByRole("heading", { name: "Undo check-in for Ann Lee" })).toHaveFocus();
    expect(drawer().queryByRole("table", { name: /What happened/ })).not.toBeInTheDocument();
    expect(drawer().queryByRole("form", { name: "Appointment note" })).not.toBeInTheDocument();
    expect(drawer().queryByRole("heading", { name: "Ann Lee" })).not.toBeInTheDocument();
    await userEvent.click(drawer().getByRole("button", { name: "Back to appointment" }));
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
    await waitFor(() => expect(drawer().getByRole("button", { name: "Undo check-in" })).toHaveFocus());
    expect(drawer().getByRole("table", { name: /What happened/ })).toBeInTheDocument();
  });

  it("a typed reason makes Back, Escape, Close panel and choosing another appointment ask first; Keep editing keeps the reason", async () => {
    const other = server.seed({ start: `${DAY}T13:00`, patientName: "Bo Kim" });
    await openUndoStep();
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Wrong patient");
    const keep = async () => {
      await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
      expect(drawer().getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    };
    await userEvent.click(drawer().getByRole("button", { name: "Back to appointment" }));
    await keep();
    await userEvent.keyboard("{Escape}");
    await keep();
    await userEvent.click(drawer().getByRole("button", { name: "Close panel" }));
    await keep();
    await userEvent.click(block(other.id));
    await keep();
    await userEvent.click(drawer().getByRole("button", { name: "Back to appointment" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Ann Lee" })).toBeInTheDocument());
    expect(undoPosts("")).toHaveLength(0);
  });

  it("the cancel step goes back with Back to appointment (not Keep appointment) and asks when a category was chosen", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee" });
    await openAppointment(a.id);
    await userEvent.click(await drawer().findByRole("button", { name: "Cancel appointment" }));
    expect(await drawer().findByRole("heading", { name: "Cancel the appointment for Ann Lee" })).toHaveFocus();
    expect(drawer().queryByRole("button", { name: "Keep appointment" })).not.toBeInTheDocument();
    await userEvent.selectOptions(drawer().getByLabelText("Why is it cancelled? (required)"), drawer().getAllByRole("option")[1]);
    await userEvent.click(drawer().getByRole("button", { name: "Back to appointment" }));
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(drawer().getByLabelText("Why is it cancelled? (required)")).not.toHaveValue("");
    await userEvent.click(drawer().getByRole("button", { name: "Confirm cancellation" }));
    expect(await drawer().findByText(/^Appointment cancelled\./)).toBeInTheDocument();
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Ann Lee" })).toHaveFocus());
  });
});

describe("row 25: messages, Reload and busy inside the step", () => {
  it("a refusal is said once inside the step, which stays with the reason; a retry succeeds and focus goes to the appointment heading", async () => {
    const a = await openUndoStep();
    server.failSchedule(`POST /api/visits/${a.id}/undo-check-in`, json(409, { error: "undo_check_in_too_late", message: "A check-in can be undone only before the patient is seated." }));
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Wrong patient");
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    const step = drawer().getByRole("form", { name: "Undo check-in for Ann Lee" });
    expect(await within(step).findByRole("alert")).toHaveTextContent("can be undone only before the patient is seated");
    expect(screen.getAllByText(/can be undone only before the patient is seated/)).toHaveLength(1);
    expect(drawer().getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    expect(await drawer().findByText(/^Check-in undone\./)).toBeInTheDocument();
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Ann Lee" })).toHaveFocus());
    expect(undoPosts(a.id)).toHaveLength(1);   // the fake answers an injected refusal before it records the call: only the accepted retry is recorded
    expect(undoPosts(a.id)[0].body).toEqual({ reason: "Wrong patient", rowVersion: "a1" });
  });

  it("a conflict, then Reload while undo is still offered: the step stays with the reason and the retry sends the version just read", async () => {
    const a = await openUndoStep();
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Wrong patient");
    server.moveBehindTheScenes(a.id, "Ready");
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    const step = drawer().getByRole("form", { name: "Undo check-in for Ann Lee" });
    expect(await within(step).findByText(CONFLICT)).toBeInTheDocument();
    expect(screen.getAllByText(CONFLICT)).toHaveLength(1);
    await userEvent.click(within(step).getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByText(CONFLICT)).not.toBeInTheDocument());
    expect(drawer().getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Undo check-in for Ann Lee" })).toHaveFocus());
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    expect(await drawer().findByText(/^Check-in undone\./)).toBeInTheDocument();
    expect(undoPosts(a.id).map((c) => c.body?.rowVersion)).toEqual(["a1", "a2"]);
  });

  it("a conflict, then Reload when undo is no longer offered: back to the details, which say so and show the appointment as it is", async () => {
    const a = await openUndoStep();
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Wrong patient");
    server.moveBehindTheScenes(a.id, "Seated");
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    await drawer().findByText(CONFLICT);
    await userEvent.click(drawer().getByRole("button", { name: /Reload/ }));
    expect(await drawer().findByText(/that action is no longer offered/)).toBeInTheDocument();
    expect(drawer().getByTestId("flow-badge")).toHaveTextContent("Seated");
    expect(drawer().queryByRole("button", { name: "Undo check-in" })).not.toBeInTheDocument();
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Ann Lee" })).toHaveFocus());
    expect(undoPosts(a.id)).toHaveLength(1);
  });

  it("a conflict, then a Reload that fails: said inside the step, and Reload can be pressed again", async () => {
    const a = await openUndoStep();
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Wrong patient");
    server.moveBehindTheScenes(a.id, "Ready");
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    await drawer().findByText(CONFLICT);
    server.failSchedule(`GET /api/appointments/${a.id}`, json(503, { error: "unavailable" }));
    await userEvent.click(drawer().getByRole("button", { name: /Reload/ }));
    const step = drawer().getByRole("form", { name: "Undo check-in for Ann Lee" });
    expect(await within(step).findByText("Could not reload the appointment. Check your connection and try again.")).toBeInTheDocument();
    await waitFor(() => expect(within(step).getByRole("button", { name: "Reload current version" })).toHaveFocus());
    await userEvent.click(within(step).getByRole("button", { name: "Reload current version" }));
    await waitFor(() => expect(within(step).queryByRole("alert")).not.toBeInTheDocument());
    expect(drawer().getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    expect(undoPosts(a.id)).toHaveLength(1);   // pressing Reload never re-sends the undo (the button is type="button" inside the step's form)
  });

  it("busy: while the undo saves, Escape, Back, Close panel and choosing another appointment do nothing; one call", async () => {
    const other = server.seed({ start: `${DAY}T13:00`, patientName: "Bo Kim" });
    const a = await openUndoStep();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST" && String(url).endsWith(`/api/visits/${a.id}/undo-check-in`)) await gate;
      return inner(url, init);
    }));
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Wrong patient");
    await userEvent.click(drawer().getByRole("button", { name: "Undo check-in" }));
    await waitFor(() => expect(drawer().getByRole("button", { name: "Saving…" })).toBeDisabled());
    expect(drawer().getByRole("button", { name: "Back to appointment" })).toBeDisabled();
    expect(drawer().getByRole("button", { name: "Close panel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    fireEvent.click(block(other.id));
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
    expect(drawer().getByRole("heading", { name: "Undo check-in for Ann Lee" })).toBeInTheDocument();
    release();
    expect(await drawer().findByText(/^Check-in undone\./)).toBeInTheDocument();
    expect(undoPosts(a.id)).toHaveLength(1);
  });

  it("keep despite blocked time is a step too: a reason, then check-in is offered (see the dirty-state tests below for the immediate exits)", async () => {
    const a = server.seed({ start: `${DAY}T09:00`, patientName: "Ann Lee", flowState: "Confirmed" });
    a.blockFlagged = true;
    await openAppointment(a.id);
    await userEvent.click(await drawer().findByRole("button", { name: "Keep despite blocked time" }));
    expect(await drawer().findByRole("heading", { name: "Keep the appointment for Ann Lee" })).toHaveFocus();
    expect(drawer().getByRole("button", { name: "Back to appointment" })).toBeInTheDocument();
    await userEvent.type(drawer().getByLabelText("Reason (required)"), "Dr. Rivera will see her first");
    await userEvent.click(drawer().getByRole("button", { name: "Keep appointment" }));
    expect(await drawer().findByText(/^Appointment kept despite the blocked time\./)).toBeInTheDocument();
    expect(await drawer().findByRole("button", { name: "Check in" })).toBeEnabled();
  });
});

/**
 * ALV-N027 F5 part 13 regression (owner 2026-11-30): the drawer must know about entered text the moment the input event is over. A browser runs a key press
 * straight after an input event, before React's after-paint effects; these tests dispatch the events OUTSIDE act() so jsdom behaves the same way (act()
 * would flush every effect in between and hide the race).
 */
describe("row 25: the drawer knows about entered text at once", () => {
  const RENDER_WARNING = /Cannot update a component .* while rendering a different component/;
  let errors: { mock: { calls: unknown[][] }; mockRestore: () => void };
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  beforeEach(() => { errors = vi.spyOn(console, "error"); });
  afterEach(() => {
    env.IS_REACT_ACT_ENVIRONMENT = true;
    expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => RENDER_WARNING.test(m))).toEqual([]);   // no render-phase update
    errors.mockRestore();
  });

  /** One input event (as a paste would give) and nothing else, outside act(). */
  function pasteNow(field: HTMLTextAreaElement, value: string) {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const escapeNow = (from: Element) => from.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  const field = () => drawer().getByLabelText("Reason (required)") as HTMLTextAreaElement;
  const immediately = (run: () => void) => { env.IS_REACT_ACT_ENVIRONMENT = false; try { run(); } finally { env.IS_REACT_ACT_ENVIRONMENT = true; } };

  it("a pasted reason then Escape at once: the discard step, and Keep editing keeps the exact reason", async () => {
    await openUndoStep();
    immediately(() => { pasteNow(field(), "Pasted: wrong patient"); escapeNow(field()); });
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(field()).toHaveValue("Pasted: wrong patient");
  });

  it("a pasted reason then Back at once asks", async () => {
    await openUndoStep();
    immediately(() => { pasteNow(field(), "Pasted"); drawer().getByRole("button", { name: "Back to appointment" }).click(); });
    expect(await screen.findByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("a pasted reason then choosing another appointment at once asks", async () => {
    const other = server.seed({ start: `${DAY}T13:00`, patientName: "Bo Kim" });
    await openUndoStep();
    immediately(() => { pasteNow(field(), "Pasted"); block(other.id).click(); });
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(field()).toHaveValue("Pasted");
    expect(drawer().getByRole("heading", { name: "Undo check-in for Ann Lee" })).toBeInTheDocument();   // still Ann's step
  });

  it("a clean step closes on Escape without asking", async () => {
    await openUndoStep();
    immediately(() => escapeNow(drawer().getByRole("heading", { name: "Undo check-in for Ann Lee" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
  });

  it("after Discard the entered text does not count any more: the details and the next appointment close on Escape without asking", async () => {
    const other = server.seed({ start: `${DAY}T13:00`, patientName: "Bo Kim" });
    await openUndoStep();
    immediately(() => { pasteNow(field(), "Pasted"); drawer().getByRole("button", { name: "Back to appointment" }).click(); });
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Ann Lee" })).toBeInTheDocument());
    await userEvent.click(block(other.id));                                                        // the details are clean: no question
    await waitFor(() => expect(drawer().getByRole("heading", { name: "Bo Kim" })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
    immediately(() => escapeNow(drawer().getByRole("heading", { name: "Bo Kim" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
  });
});
