import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakeFlowServer as FakeCalendarServer } from "./test/fakeFlowServer";
import { makePatient } from "./test/fakePatientServer";

/**
 * ALV-N027 S3-11 (row 118b, U-078; owner 2026-12-01): unlinking a booked procedure from the Calendar drawer is a drawer step. The reason, its wording, the
 * server call and the messages are unchanged; the step adds the drawer's discard decision, Back, a busy state, an in-step refusal and focus rules.
 */
const ANN = "aaaaaaaa-0000-0000-0000-000000000001";
const DAY = "2030-01-14";
const crown = { planId: "plan-1", itemId: "item-1", itemNumber: 1, procedureCode: "D2740", procedureDescription: "Crown - porcelain", toothKey: "36", surface: null, planReference: "plan-2030-01" };
const cleaning = { planId: "plan-1", itemId: "item-2", itemNumber: 2, procedureCode: "D1110", procedureDescription: "Cleaning", toothKey: null, surface: null, planReference: null };
let server: FakeCalendarServer;

beforeEach(() => {
  server = new FakeCalendarServer();
  server.add(makePatient({ id: ANN, firstName: "Ann", lastName: "Lee" }));
  for (const p of server.providers) p.weeklyAvailability.push({ dayOfWeek: 1, startLocal: "08:00", endLocal: "17:00" } as never);
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

const unlinkCalls = () => server.callsToSchedule("POST", "/api/treatment-plans").filter((c) => c.url.endsWith("/appointment-unlink"));
const question = () => screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
const reasonFor = (code: string) => screen.getByLabelText(`Why is this appointment no longer booking ${code}?`);

async function openWith(items: unknown[], other?: unknown[]) {
  const a = server.seed({ start: `${DAY}T09:00`, minutes: 30, patientName: "Ann Lee" });
  server.appointmentTreatment.set(a.id, items);
  let b: { id: string } | undefined;
  if (other) { b = server.seed({ start: `${DAY}T13:00`, minutes: 30, patientName: "Ann Lee" }); server.appointmentTreatment.set(b.id, other); }
  window.history.pushState({}, "", "/calendar");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Date"), { target: { value: DAY } });
  const block = (id: string) => document.querySelector(`[data-appointment="${id}"]`) as HTMLElement;
  await userEvent.click(await vi.waitFor(() => { expect(block(a.id)).toBeTruthy(); return block(a.id); }));
  await screen.findByRole("region", { name: "Treatment this appointment books" });
  return { a, b, block };
}

describe("unlinking a booked procedure from the Calendar drawer (row 118b)", () => {
  it("each procedure has its own named Unlink; the step replaces the details with the reason focused; an empty reason sends nothing", async () => {
    await openWith([crown, cleaning]);
    const section = screen.getByRole("region", { name: "Treatment this appointment books" });
    expect(within(section).getByRole("button", { name: "Unlink D2740" })).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: "Unlink D1110" })).toBeInTheDocument();
    await userEvent.click(within(section).getByRole("button", { name: "Unlink D2740" }));
    expect(await screen.findByRole("heading", { name: "Unlink D2740 from this appointment" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Treatment this appointment books" })).not.toBeInTheDocument();   // the step replaces the details
    await userEvent.click(screen.getByRole("button", { name: "Unlink" }));
    expect(await screen.findByText("Say why.")).toBeInTheDocument();
    await waitFor(() => expect(reasonFor("D2740")).toHaveFocus());
    expect(unlinkCalls()).toHaveLength(0);
  });

  it("a reason typed and Escape pressed at once meets the discard question; Keep editing keeps the exact text; Back and Discard return to that procedure's Unlink", async () => {
    await openWith([crown, cleaning]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D1110" }));
    fireEvent.change(reasonFor("D1110"), { target: { value: "Moved to next week" } });
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });                                  // the same tick as the typing
    await userEvent.click(within(await question()).getByRole("button", { name: "Keep editing" }));
    expect(reasonFor("D1110")).toHaveValue("Moved to next week");
    await userEvent.click(screen.getByRole("button", { name: "Back to appointment" }));
    await userEvent.click(within(await question()).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlink D1110" })).toHaveFocus());
    expect(unlinkCalls()).toHaveLength(0);
  });

  it("Back with nothing typed returns at once (no question) and reopening starts empty", async () => {
    await openWith([crown]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D2740" }));
    await userEvent.click(screen.getByRole("button", { name: "Back to appointment" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlink D2740" })).toHaveFocus());   // clean Back: focus on the same procedure's Unlink
    await userEvent.click(await screen.findByRole("button", { name: "Unlink D2740" }));
    expect(reasonFor("D2740")).toHaveValue("");
  });

  it("opening another appointment with a typed reason asks first; Keep editing keeps it; the other appointment never shows this procedure's reason", async () => {
    const { b, block } = await openWith([crown], [cleaning]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D2740" }));
    fireEvent.change(reasonFor("D2740"), { target: { value: "Booked twice" } });
    await userEvent.click(block(b!.id));
    await userEvent.click(within(await question()).getByRole("button", { name: "Keep editing" }));
    expect(reasonFor("D2740")).toHaveValue("Booked twice");
    await userEvent.click(block(b!.id));
    await userEvent.click(within(await question()).getByRole("button", { name: "Discard changes" }));
    await userEvent.click(await screen.findByRole("button", { name: "Unlink D1110" }));
    expect(reasonFor("D1110")).toHaveValue("");                                                           // keyed by appointment and item
    expect(unlinkCalls()).toHaveLength(0);
  });

  it("while the unlink is sent it cannot be sent again or left; success says so, refreshes the list and focuses the appointment heading", async () => {
    let release!: () => void;
    server.unlinkGate = new Promise<void>((r) => (release = r));
    await openWith([crown, cleaning]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D2740" }));
    await userEvent.type(reasonFor("D2740"), "Patient will call back");
    await userEvent.click(screen.getByRole("button", { name: "Unlink" }));
    const sending = await screen.findByRole("button", { name: "Unlinking…" });
    expect(sending).toBeDisabled();
    expect(screen.getByRole("button", { name: "Back to appointment" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();                                              // busy: the drawer stays
    release();
    expect(await screen.findByText("D2740 is no longer booked by this appointment.")).toBeInTheDocument();
    expect(unlinkCalls()).toHaveLength(1);
    expect(unlinkCalls()[0].body).toEqual({ reason: "Patient will call back" });
    const section = await screen.findByRole("region", { name: "Treatment this appointment books" });
    await waitFor(() => expect(within(section).queryByRole("button", { name: "Unlink D2740" })).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement?.id).toBe("cal-drawer-title"));
  });

  it("a refusal is said once inside the step and the reason is kept for a retry", async () => {
    server.unlinkRefusal = { status: 409, error: "not_linked", message: "The procedure is not booked by this appointment any more." };
    await openWith([crown]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D2740" }));
    await userEvent.type(reasonFor("D2740"), "Booked twice");
    await userEvent.click(screen.getByRole("button", { name: "Unlink" }));
    expect(await screen.findAllByText("Not unlinked: The procedure is not booked by this appointment any more.")).toHaveLength(1);
    expect(reasonFor("D2740")).toHaveValue("Booked twice");
    expect(screen.getByRole("heading", { name: "Unlink D2740 from this appointment" })).toBeInTheDocument();
  });

  it("a successful unlink stays successful when the list cannot be read again afterwards", async () => {
    server.treatmentFailsAfterUnlink = true;
    await openWith([crown]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D2740" }));
    await userEvent.type(reasonFor("D2740"), "Booked twice");
    await userEvent.click(screen.getByRole("button", { name: "Unlink" }));
    expect(await screen.findByText("D2740 is no longer booked by this appointment.")).toBeInTheDocument();
    expect(await screen.findByText("The treatment this appointment books could not be loaded.")).toBeInTheDocument();
    expect(screen.queryByText(/Not unlinked/)).not.toBeInTheDocument();
    expect(unlinkCalls()).toHaveLength(1);
  });

  it("when the procedure is no longer listed after Back, focus falls back to the appointment heading", async () => {
    const { a } = await openWith([crown, cleaning]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D1110" }));
    server.appointmentTreatment.set(a.id, [crown]);                                                      // someone else unlinked it meanwhile
    await userEvent.click(screen.getByRole("button", { name: "Back to appointment" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("cal-drawer-title"));
    expect(screen.queryByRole("button", { name: "Unlink D1110" })).not.toBeInTheDocument();
  });

  it("the focus request is used once: a later read of the list does not move focus again", async () => {
    await openWith([crown, cleaning]);
    await userEvent.click(screen.getByRole("button", { name: "Unlink D2740" }));
    await userEvent.click(screen.getByRole("button", { name: "Back to appointment" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlink D2740" })).toHaveFocus());
    act(() => screen.getByLabelText("Note").focus());                                                     // the user moves on
    expect(screen.getByLabelText("Note")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Unlink D1110" }));                         // open and leave another step: the list is read again
    await userEvent.click(screen.getByRole("button", { name: "Back to appointment" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlink D1110" })).toHaveFocus());    // only this new request moves focus
    const note = screen.getByLabelText("Note");                                                           // the details were drawn again: query afresh
    act(() => note.focus());
    await act(async () => {});                                                                             // flush pending effects and renders (no timer)
    await act(async () => {});
    expect(note).toHaveFocus();                                                                            // nothing took focus back
  });
});
