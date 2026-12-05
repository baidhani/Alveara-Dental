import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { item, json, patient, plan, stubApi } from "../../test/treatmentPlanFixtures";
import type { Api } from "../../test/treatmentPlanFixtures";
import { TreatmentPlansPanel } from "./TreatmentPlansPanel";
import { showInstant } from "../../time/practiceTime";

/**
 * ALV-015-C01: the patient's answer and what follows, against a scripted API. The rules are proven by the backend tests and the real-backend walkthrough; what is proven here is the UI's behaviour: every reader
 * sees where each procedure stands (answer, who gave it and who entered it, the reason for a decline, scheduled, completed); only people who may change plans get controls; a decline needs a reason before anything
 * is sent; the answer carries the plan's version; answering the whole plan shows the server's refusal when an opposite answer exists and keeps what was typed; scheduling is offered only after acceptance; completed
 * is final and offers nothing, not even withdrawing.
 */
const answered = {
  acceptance: "Accepted" as const, decidedByName: "Ann Alder (patient)", recordedByName: "Dr. Okafor", recordedAtUtc: "2030-01-03T10:00:00Z", decisionRevision: 2,
  answerRecordedByName: "Dr. Okafor", answerRecordedAtUtc: "2030-01-03T10:00:00Z",
};
const mixed = () => plan({
  currentRevision: 2, acceptanceStatus: "Partial", activeItemCount: 4, estimateTotal: 260, acceptedEstimateTotal: 160,
  items: [
    item({ id: "it1", itemNumber: 1, ...answered }),
    item({ id: "it2", itemNumber: 2, procedureCode: "FILL-1", procedureDescription: "Filling", fee: 60, ...answered, scheduling: "Scheduled", plannedDate: "2030-05-20" }),
    item({ id: "it3", itemNumber: 3, procedureCode: "CROWN-1", procedureDescription: "Crown", fee: 40, acceptance: "Declined", decisionReason: "Cannot afford it now", recordedByName: "Dr. Okafor", recordedAtUtc: "2030-01-03T10:05:00Z", decisionRevision: 2, answerRecordedByName: "Dr. Okafor", answerRecordedAtUtc: "2030-01-03T10:05:00Z" }),
    item({ id: "it4", itemNumber: 4, procedureCode: "POL-1", procedureDescription: "Polish", fee: 20 }),
  ],
});
const posts = (api: Api) => api.calls.filter((c) => c.method === "POST");
const open = async (canWrite: boolean) => {
  render(<TreatmentPlansPanel patient={patient} canWrite={canWrite} />);
  await screen.findByRole("heading", { name: "Plans on record" });
};
const row = (code: string) => screen.getByText(code, { exact: true }).closest("li")!;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("where each procedure stands", () => {
  it("shows every reader the answer, who gave it, who entered it and when, the reason for a decline, the schedule and the plan's overall answer, with no controls", async () => {
    stubApi({ plans: [mixed()] });
    await open(false);
    expect(screen.getByText("Patient's answer: Partly accepted")).toBeInTheDocument();
    const first = within(row("PERIO-1"));
    expect(first.getByText("Accepted")).toBeInTheDocument();
    expect(first.getByText(/Answer given by Ann Alder \(patient\)\./)).toHaveTextContent("Entered by Dr. Okafor on");
    expect(first.getByText(/plan revision 2/)).toBeInTheDocument();
    expect(within(row("FILL-1")).getByText(/Target date/)).toBeInTheDocument();
    const declined = within(row("CROWN-1"));
    expect(declined.getByText("Declined")).toBeInTheDocument();
    expect(declined.getByText(/Reason: Cannot afford it now/)).toBeInTheDocument();
    expect(within(row("POL-1")).getByText("Not yet answered")).toBeInTheDocument();
    expect(screen.getByText("Of that, accepted so far: $160.00")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Accept|Decline|target date|completed|Withdraw/ })).not.toBeInTheDocument();
  });

  it("ALV-N021 A1 (F-184, F-218): keeps when the answer was entered after a later scheduling, and shows the later change apart", async () => {
    const enteredAt = "2030-01-03T10:00:00Z";
    const changedAt = "2030-01-04T15:30:00Z";
    stubApi({ plans: [plan({ items: [item({ id: "it1", itemNumber: 1, ...answered, scheduling: "Scheduled", plannedDate: "2030-05-20", recordedByName: "Fran Front", recordedAtUtc: changedAt })] })] });
    await open(false);
    const line = within(row("PERIO-1")).getByText(/Answer given by Ann Alder \(patient\)\./);
    expect(line).toHaveTextContent(`Entered by Dr. Okafor on ${showInstant(enteredAt)} (plan revision 2).`);
    expect(line).toHaveTextContent(`Last changed by Fran Front on ${showInstant(changedAt)}.`);   // ALV-N027 slice 8: the practice zone and date format, as the screen writes it (was the browser's toLocaleString)
  });

  it("shows no separate last change while the answer is the latest change", async () => {
    stubApi({ plans: [plan({ items: [item({ id: "it1", itemNumber: 1, ...answered })] })] });
    await open(false);
    expect(within(row("PERIO-1")).getByText(/Answer given by/)).not.toHaveTextContent("Last changed");
  });

  it("shows Completed and offers nothing more for a completed procedure, not even withdrawing it", async () => {
    stubApi({ plans: [plan({ items: [item({ id: "it1", ...answered, completion: "Completed" }), item({ id: "it2", itemNumber: 2, procedureCode: "POL-1" })] })] });
    await open(true);
    expect(within(row("PERIO-1")).getByText("Completed")).toBeInTheDocument();
    expect(within(row("PERIO-1")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row("POL-1")).getByRole("button", { name: "Withdraw POL-1" })).toBeInTheDocument();
  });
});

describe("recording an answer", () => {
  it("accepts a procedure with who gave the answer and the plan's version", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [mixed()] });
    await open(true);
    await user.click(screen.getByRole("button", { name: "Accept POL-1" }));
    const f = within(screen.getByRole("form", { name: "Accept POL-1" }));
    await user.type(f.getByLabelText(/^Who gave this answer/), "  Ann Alder (patient) ");
    await user.click(f.getByRole("button", { name: "Record acceptance" }));
    const [post] = posts(api);
    expect(post.url).toContain("/api/treatment-plans/pl1/items/it4/decision");
    expect(post.body).toEqual({ rowVersion: "R1", decision: "Accepted", reason: null, decidedByName: "Ann Alder (patient)" });
    expect(await screen.findByText("POL-1 accepted.")).toBeInTheDocument();
  });

  it("will not decline without a reason and sends nothing until there is one", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [mixed()] });
    await open(true);
    await user.click(screen.getByRole("button", { name: "Decline POL-1" }));
    const f = within(screen.getByRole("form", { name: "Decline POL-1" }));
    await user.click(f.getByRole("button", { name: "Record decline" }));
    expect(f.getByRole("alert")).toHaveTextContent("Not recorded: say why it was declined.");
    expect(posts(api)).toHaveLength(0);
    await user.type(f.getByLabelText("Why was it declined?"), "Wants to wait");
    await user.click(f.getByRole("button", { name: "Record decline" }));
    expect(posts(api)[0].body).toMatchObject({ decision: "Declined", reason: "Wants to wait", decidedByName: null });
    expect(await screen.findByText("POL-1 declined.")).toBeInTheDocument();
  });

  it("offers only what makes sense: no accept for an accepted procedure, no decline for a declined one, no scheduling before an answer", async () => {
    stubApi({ plans: [mixed()] });
    await open(true);
    expect(within(row("PERIO-1")).queryByRole("button", { name: "Accept PERIO-1" })).not.toBeInTheDocument();
    expect(within(row("PERIO-1")).getByRole("button", { name: "Decline PERIO-1" })).toBeInTheDocument();
    expect(within(row("CROWN-1")).queryByRole("button", { name: "Decline CROWN-1" })).not.toBeInTheDocument();
    expect(within(row("CROWN-1")).queryByRole("button", { name: /target date|completed/ })).not.toBeInTheDocument();
    expect(within(row("POL-1")).queryByRole("button", { name: /target date|completed/ })).not.toBeInTheDocument();
    expect(within(row("FILL-1")).getByRole("button", { name: "Change target date of FILL-1" })).toBeInTheDocument();
  });

  it("ALV-N023 (DR-4): shows the server's refusal when every procedure was answered meanwhile, keeps what was typed and records nothing", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [mixed()], respond: { "/api/treatment-plans/pl1/decision": () => json({ error: "nothing_unanswered", message: "No procedure on this plan is waiting for an answer, so nothing was recorded." }, 409) } });
    await open(true);
    await user.click(screen.getByRole("button", { name: "Accept all unanswered" }));
    const f = within(screen.getByRole("form", { name: "Accept all unanswered procedures" }));
    await user.type(f.getByLabelText(/^Who gave this answer/), "Ann Alder");
    await user.click(f.getByRole("button", { name: "Record acceptance" }));
    expect(await f.findByRole("alert")).toHaveTextContent("Not recorded: No procedure on this plan is waiting for an answer, so nothing was recorded.");
    expect(f.getByLabelText(/^Who gave this answer/)).toHaveValue("Ann Alder");
    expect(posts(api)).toHaveLength(1);
    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();   // a refusal, not a stale-version conflict
    expect(screen.getByText("Patient's answer: Partly accepted")).toBeInTheDocument();         // nothing on screen changed
  });

  it("answers the whole plan and says so", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [plan()], respond: { "/api/treatment-plans/pl1/decision": () => json(plan({ changedCount: 1 })) } });
    await open(true);
    await user.click(screen.getByRole("button", { name: "Decline all unanswered" }));
    const f = within(screen.getByRole("form", { name: "Decline all unanswered procedures" }));
    await user.type(f.getByLabelText("Why was it declined?"), "Not this year");
    await user.click(f.getByRole("button", { name: "Record decline" }));
    expect(posts(api)[0].url).toContain("/api/treatment-plans/pl1/decision");
    expect(posts(api)[0].body).toMatchObject({ decision: "Declined", reason: "Not this year" });
    expect(await screen.findByText("1 unanswered procedure declined. Answers already given were left as they were.")).toBeInTheDocument();
  });

  it("shows the conflict banner when the plan changed since it was opened, and keeps what was typed", async () => {
    const user = userEvent.setup();
    stubApi({ plans: [mixed()], respond: { "/items/it4/decision": () => json({ error: "concurrency_conflict", message: "stale" }, 409) } });
    await open(true);
    await user.click(screen.getByRole("button", { name: "Decline POL-1" }));
    const f = within(screen.getByRole("form", { name: "Decline POL-1" }));
    await user.type(f.getByLabelText("Why was it declined?"), "Wants to wait");
    await user.click(f.getByRole("button", { name: "Record decline" }));
    expect(await screen.findByText("Someone else changed this while you were editing")).toBeInTheDocument();
    expect(f.getByRole("alert")).toHaveTextContent("Not recorded: this plan changed since you opened it.");
    expect(f.getByLabelText("Why was it declined?")).toHaveValue("Wants to wait");
  });
});

describe("scheduling and completing", () => {
  it("ALV-N023 (PD-15): sets an accepted procedure's target date, which books nothing, and clears it", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [mixed()] });
    await open(true);
    await user.click(within(row("PERIO-1")).getByRole("button", { name: "Set target date of PERIO-1" }));
    const f = within(screen.getByRole("form", { name: "Target date of PERIO-1" }));
    expect(f.getByText("A target date is only a plan for when PERIO-1 should happen. It does not book an appointment; link an appointment to book it.")).toBeInTheDocument();
    expect(f.queryByRole("button", { name: "Clear target date" })).not.toBeInTheDocument();
    await user.type(f.getByLabelText("Target date"), "2030-06-15");
    await user.click(f.getByRole("button", { name: "Save target date" }));
    expect(posts(api)[0].url).toContain("/api/treatment-plans/pl1/items/it1/schedule");
    expect(posts(api)[0].body).toEqual({ scheduled: true, plannedDate: "2030-06-15", confirmPast: false });
    expect(await screen.findByText("Target date for PERIO-1 saved. It does not book an appointment.")).toBeInTheDocument();

    await user.click(within(row("FILL-1")).getByRole("button", { name: "Change target date of FILL-1" }));
    await user.click(within(screen.getByRole("form", { name: "Target date of FILL-1" })).getByRole("button", { name: "Clear target date" }));
    expect(posts(api)[1].body).toEqual({ scheduled: false, plannedDate: null, confirmPast: false });
  });

  it("offers no way to mark a procedure completed: completing is done on the plan with Review and complete", async () => {
    const api = stubApi({ plans: [mixed()] });
    await open(true);
    expect(screen.queryByRole("button", { name: /Mark .* completed/ })).not.toBeInTheDocument();
    expect(within(row("PERIO-1")).getByRole("button", { name: "Set target date of PERIO-1" })).toBeInTheDocument();     // the rest of the per-procedure controls are unchanged
    expect(screen.getByRole("button", { name: "Review and complete…" })).toBeInTheDocument();
    expect(posts(api)).toHaveLength(0);
  });

  it("has no accessibility violations with an answer form open", async () => {
    const user = userEvent.setup();
    stubApi({ plans: [mixed()] });
    await open(true);
    await user.click(screen.getByRole("button", { name: "Decline POL-1" }));
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
