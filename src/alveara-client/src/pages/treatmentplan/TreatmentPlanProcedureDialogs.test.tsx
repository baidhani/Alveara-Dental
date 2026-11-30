import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { item, json, patient, plan, stubApi } from "../../test/treatmentPlanFixtures";
import type { Api } from "../../test/treatmentPlanFixtures";
import { TreatmentPlansPanel } from "./TreatmentPlansPanel";

// ALV-N027 S3-11 (Amendment A4 R03, F5, rows 115, 117, 118; owner rules 2026-11-29): the procedure-level and whole-plan answer dialogs - dirty state, saving state,
// the decline-all behaviour and the subject in every title.

afterEach(() => { vi.unstubAllGlobals(); });

const open = async () => {
  render(<TreatmentPlansPanel patient={patient} canWrite />);
  await screen.findByRole("heading", { name: "Plans on record" });
};
const posts = (api: Api, fragment: string) => api.calls.filter((c) => c.method === "POST" && c.url.includes(fragment));
const held = () => {
  let release: (r: Response) => void = () => {};
  const promise = new Promise<Response>((resolve) => { release = resolve; });
  return { respond: () => promise as unknown as Response, release: (r: Response) => release(r) };
};
const accepted = (over = {}) => item({ acceptance: "Accepted", ...over });
const linkedAppointment = { appointmentId: "ap1", startUtc: "2030-02-01T15:00:00Z", providerName: "Dr. Okafor", status: "Scheduled", live: true, linkedByName: "Dr. Okafor", linkedAtUtc: "2030-01-20T10:00:00Z" };

/** Changes a value, presses Escape, checks the in-surface discard step, chooses Keep editing and returns the dialog. */
async function expectDirtyKeep(user: ReturnType<typeof userEvent.setup>, dialogName: string, check: () => void) {
  await user.keyboard("{Escape}");
  expect(await screen.findByText("Discard unsaved changes?")).toBeInTheDocument();                       // the discard step, in the same surface
  await user.click(screen.getByRole("button", { name: "Keep editing" }));
  expect(screen.getByRole("dialog", { name: dialogName })).toBeInTheDocument();
  check();                                                                                                // what was entered is kept
}

describe("dirty state: a change makes Escape ask, and Keep editing keeps it", () => {
  it("procedure answer (decline)", async () => {
    const user = userEvent.setup();
    stubApi();
    await open();
    await user.click(screen.getByRole("button", { name: "Decline PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Decline PERIO-1" }));                        // the title names the procedure
    await user.type(dialog.getByLabelText("Why was it declined?"), "Cost");
    await expectDirtyKeep(user, "Decline PERIO-1", () => expect(dialog.getByLabelText("Why was it declined?")).toHaveValue("Cost"));
  });

  it("whole-plan answer (accept all unanswered)", async () => {
    const user = userEvent.setup();
    stubApi();
    await open();
    await user.click(screen.getByRole("button", { name: "Accept all unanswered" }));
    const name = "Accept all unanswered procedures of Gum health plan";
    const dialog = within(screen.getByRole("dialog", { name }));
    await user.type(dialog.getByLabelText(/Who gave this answer/), "The patient");
    await expectDirtyKeep(user, name, () => expect(dialog.getByLabelText(/Who gave this answer/)).toHaveValue("The patient"));
  });

  it("target date", async () => {
    const user = userEvent.setup();
    stubApi({ plans: [plan({ items: [accepted()] })] });
    await open();
    await user.click(screen.getByRole("button", { name: "Set target date of PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Target date of PERIO-1" }));
    await user.type(dialog.getByLabelText("Target date"), "2030-03-04");
    await expectDirtyKeep(user, "Target date of PERIO-1", () => expect(dialog.getByLabelText("Target date")).toHaveValue("2030-03-04"));
  });

  it("appointment link (selection)", async () => {
    const user = userEvent.setup();
    stubApi({ plans: [plan({ items: [accepted()] })], respond: { "/linkable-appointments": () => json({ patientId: "p", appointments: [{ appointmentId: "ap1", startUtc: "2030-02-01T15:00:00Z", durationMinutes: 60, providerName: "Dr. Okafor" }] }) } });
    await open();
    await user.click(screen.getByRole("button", { name: "Link appointment to PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Link an appointment to PERIO-1" }));
    await user.selectOptions(await dialog.findByLabelText("Appointment"), "ap1");
    await expectDirtyKeep(user, "Link an appointment to PERIO-1", () => expect(dialog.getByLabelText("Appointment")).toHaveValue("ap1"));
  });

  it("appointment unlink (reason) - still one form with its reason, no extra confirmation", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [plan({ items: [accepted({ appointment: linkedAppointment })] })] });
    await open();
    await user.click(screen.getByRole("button", { name: "Unlink appointment of PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Unlink the appointment of PERIO-1" }));
    await user.type(dialog.getByLabelText(/Why is this appointment no longer booking/), "Wrong visit");
    await expectDirtyKeep(user, "Unlink the appointment of PERIO-1", () => expect(dialog.getByLabelText(/Why is this appointment no longer booking/)).toHaveValue("Wrong visit"));
    api.respond["/appointment-unlink"] = () => json({ planId: "pl1", itemId: "it1", appointment: null });
    await user.click(dialog.getByRole("button", { name: "Unlink appointment" }));
    expect(await screen.findByText("PERIO-1 is no longer booked by that appointment.")).toBeInTheDocument();
    expect(posts(api, "/appointment-unlink")).toHaveLength(1);                                             // one decision, one call - as before
    expect(posts(api, "/appointment-unlink")[0].body).toEqual({ reason: "Wrong visit" });
  });
});

describe("saving state, for each host", () => {
  it("the procedure row: Saving…, no second submit, no close, value kept", async () => {
    const user = userEvent.setup();
    const h = held();
    const api = stubApi({ respond: { "/items/it1/decision": h.respond } });
    await open();
    await user.click(screen.getByRole("button", { name: "Decline PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Decline PERIO-1" }));
    await user.type(dialog.getByLabelText("Why was it declined?"), "Cost");
    await user.click(dialog.getByRole("button", { name: "Record decline" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Record decline" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Decline PERIO-1" })).toBeInTheDocument();
    expect(dialog.getByLabelText("Why was it declined?")).toHaveValue("Cost");
    expect(posts(api, "/items/it1/decision")).toHaveLength(1);
    h.release(json(plan({ items: [item({ acceptance: "Declined", decisionReason: "Cost" })] })));
    expect(await screen.findByText("PERIO-1 declined.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: /^Gum health plan/ })).toHaveFocus());   // the answered button is gone
  });

  it("the plan card (whole-plan answer): Saving…, no second submit, no close", async () => {
    const user = userEvent.setup();
    const h = held();
    const api = stubApi({ respond: { "/pl1/decision": h.respond } });
    await open();
    await user.click(screen.getByRole("button", { name: "Accept all unanswered" }));
    const name = "Accept all unanswered procedures of Gum health plan";
    const dialog = within(screen.getByRole("dialog", { name }));
    await user.click(dialog.getByRole("button", { name: "Record acceptance" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Record acceptance" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name })).toBeInTheDocument();
    expect(posts(api, "/pl1/decision")).toHaveLength(1);
    h.release(json({ ...plan({ items: [item({ acceptance: "Accepted" })] }), changedCount: 1 }));
    expect(await screen.findByText(/1 unanswered procedure accepted/)).toBeInTheDocument();
  });

  it("the target date: the overdue confirmation stays a step inside the same dialog", async () => {
    const user = userEvent.setup();
    let confirmed = false;
    const api = stubApi({ plans: [plan({ items: [accepted()] })], respond: { "/items/it1/schedule": (b) => {
      if (!b?.confirmPast) return json({ error: "past_target_date", message: "past" }, 400);
      confirmed = true; return json(plan({ items: [accepted({ scheduling: "Scheduled", plannedDate: "2020-01-01" })] }));
    } } });
    await open();
    await user.click(screen.getByRole("button", { name: "Set target date of PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Target date of PERIO-1" }));
    await user.type(dialog.getByLabelText("Target date"), "2020-01-01");
    await user.click(dialog.getByRole("button", { name: "Save target date" }));
    expect(await dialog.findByText("That date has passed. Save it anyway as an overdue target date?")).toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);                                                // a step of the same dialog, not a second one
    await user.click(dialog.getByRole("button", { name: "Save as overdue" }));
    expect(await screen.findByText("Target date for PERIO-1 saved (overdue). It does not book an appointment.")).toBeInTheDocument();
    expect(confirmed).toBe(true);
    expect(posts(api, "/items/it1/schedule")).toHaveLength(2);                                            // the two existing calls, nothing added
  });
});

describe("decline all unanswered (unit proof; only Accept all has real-browser proof)", () => {
  it("sends one plan-level decline with its reason and who answered, shows the changed count, leaves earlier answers as the server returns them; Cancel changes nothing", async () => {
    const user = userEvent.setup();
    const mixed = plan({ items: [item(), item({ id: "it2", procedureCode: "SCALE-1", acceptance: "Accepted" })] });
    const api = stubApi({ plans: [mixed], respond: { "/pl1/decision": () => json({ ...plan({ items: [item({ acceptance: "Declined", decisionReason: "Cost" }), item({ id: "it2", procedureCode: "SCALE-1", acceptance: "Accepted" })] }), changedCount: 1 }) } });
    await open();

    await user.click(screen.getByRole("button", { name: "Decline all unanswered" }));                       // Cancel first: nothing is sent
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(posts(api, "/decision")).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Decline all unanswered" }));
    const dialog = within(screen.getByRole("dialog", { name: "Decline all unanswered procedures of Gum health plan" }));
    expect(dialog.getByText(/If any procedure already has the opposite answer, nothing is recorded/)).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Record decline" }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Not recorded: say why it was declined.");      // a decline needs its reason
    expect(posts(api, "/decision")).toHaveLength(0);
    await user.type(dialog.getByLabelText("Why was it declined?"), "Cost");
    await user.type(dialog.getByLabelText(/Who gave this answer/), "The patient");
    await user.click(dialog.getByRole("button", { name: "Record decline" }));
    expect(await screen.findByText("1 unanswered procedure declined. Answers already given were left as they were.")).toBeInTheDocument();
    const sent = posts(api, "/decision");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toContain("/api/treatment-plans/pl1/decision");                                   // the whole-plan call, not one per procedure
    expect(sent[0].body).toMatchObject({ decision: "Declined", reason: "Cost", decidedByName: "The patient" });
  });
});
