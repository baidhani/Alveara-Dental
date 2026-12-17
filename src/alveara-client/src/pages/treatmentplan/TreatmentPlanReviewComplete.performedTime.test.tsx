import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { item, json, patient, plan, stubApi } from "../../test/treatmentPlanFixtures";
import type { Api } from "../../test/treatmentPlanFixtures";
import type { CompletionReadiness, CompletionResult, ItemReadiness } from "../../services/completionApi";
import { TreatmentPlansPanel } from "./TreatmentPlansPanel";

/**
 * ALV-N028 U-135 (owner Option A, 2026-12-15): the completion form's performed time. The default comes from the readiness (the server's time and the
 * acceptances of the selected procedures), rounded up to a whole second, never from the workstation clock; a time the person entered is kept, and a
 * conflict with the selection is explained under the field. Synthetic times; the test practice zone is America/Chicago (UTC-6 in December).
 */
const accepted = (id: string, code: string) => item({ id, procedureCode: code, procedureDescription: `${code} wording`, acceptance: "Accepted" });
const acceptedPlan = () => plan({ items: [accepted("it1", "PERIO-1"), accepted("it2", "FILL-1")], acceptanceStatus: "Accepted" });
const row = (itemId: string, itemNumber: number, acceptedAtUtc: string | null): ItemReadiness => ({
  itemId, itemNumber, procedureCode: `P-${itemNumber}`, procedureDescription: "wording", toothKey: null, surface: null, ready: true, notReadyReason: null, chartEffect: "NotApplicable",
  chartMatches: 0, billable: false, fee: 0, chargeExists: false, legacyCompleted: false, acceptedAtUtc,
});
const readinessOf = (serverTimeUtc: string, items: ItemReadiness[], rowVersion = "R1"): CompletionReadiness => ({
  planId: "pl1", rowVersion, items, serverTimeUtc,
  providers: [{ id: "pv1", name: "Dr. Okafor", specialty: "General dentistry" }],
  encounters: [{ id: "en1", atUtc: "2026-12-15T15:00:00Z", status: "Draft" }],
});
const resultOf = (): CompletionResult => ({
  plan: acceptedPlan(), setId: "s1", correlationId: "c1", replayed: false,
  procedures: [{ id: "cp1", planItemId: "it1", itemNumber: 1, procedureCode: "P-1", procedureDescription: "wording", toothKey: null, surface: null, encounterId: "en1", providerProfileId: "pv1", performedAtUtc: "2026-12-15T20:08:22Z", planRevisionNumber: 1, chartOutcome: "NotApplicable", toothFindingId: null, charge: { outcome: "none", entryNumber: null, amount: null } }],
});
const completes = (api: Api) => api.calls.filter((c) => c.url.includes("/complete-procedures"));
const sentTime = (api: Api, n = 0) => (completes(api)[n].body as { performedAtLocal: string }).performedAtLocal;

/** A scripted API: readiness answers in order (the last repeats), completions in order. */
function scripted(readiness: CompletionReadiness[], completions: (() => Response)[] = [() => json(resultOf())]) {
  let r = 0, c = 0;
  return stubApi({
    plans: [acceptedPlan()],
    respond: {
      "/completion-readiness": () => json(readiness[Math.min(r++, readiness.length - 1)]),
      "/complete-procedures": () => completions[Math.min(c++, completions.length - 1)](),
    },
  });
}

async function openReview(user: ReturnType<typeof userEvent.setup>) {
  render(<MemoryRouter><TreatmentPlansPanel patient={patient} canWrite /></MemoryRouter>);
  await screen.findByRole("heading", { name: "Plans on record" });
  await user.click(screen.getByRole("button", { name: "Review and complete…" }));
  const f = within(await screen.findByRole("form", { name: "Review and complete procedures" }));
  await user.selectOptions(f.getByLabelText("Provider"), "pv1");
  await user.selectOptions(f.getByLabelText("Encounter"), "en1");
  return f;
}
const performedField = (f: ReturnType<typeof within>) => f.getByLabelText("Performed on") as HTMLInputElement;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the default performed time (U-135)", () => {
  it("at the reproduced boundary (acceptance hh:mm:21.400, server hh:mm:21.250) proposes hh:mm:22, not hh:mm:21, and sends it", async () => {
    const user = userEvent.setup();
    const api = scripted([readinessOf("2026-12-15T20:08:21.250Z", [row("it1", 1, "2026-12-15T20:08:21.400Z")])]);
    const f = await openReview(user);
    expect(performedField(f).value).toBe("2026-12-15T14:08:22");
    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    expect(sentTime(api)).toBe("2026-12-15T14:08:22");
  });

  it.each([["slow", "2026-12-15T20:00:00.000Z"], ["fast", "2026-12-15T20:30:00.000Z"]])("ignores a %s workstation clock: the default comes from the server", async (_kind, workstation) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(workstation));
    const user = userEvent.setup();
    const api = scripted([readinessOf("2026-12-15T20:10:05.700Z", [row("it1", 1, "2026-12-15T20:08:21.400Z")])]);
    const f = await openReview(user);
    expect(performedField(f).value).toBe("2026-12-15T14:10:06");
    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    expect(sentTime(api)).toBe("2026-12-15T14:10:06");
  });

  it("with several selected procedures follows the latest acceptance among the selection, also when the selection changes", async () => {
    const user = userEvent.setup();
    const api = scripted([readinessOf("2026-12-15T20:08:20.000Z", [row("it1", 1, "2026-12-15T20:08:21.400Z"), row("it2", 2, "2026-12-15T20:08:24.010Z")])]);
    const f = await openReview(user);
    expect(performedField(f).value).toBe("2026-12-15T14:08:25");
    await user.click(f.getByRole("checkbox", { name: /Complete procedure 2/ }));
    expect(performedField(f).value).toBe("2026-12-15T14:08:22");
    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    expect(sentTime(api)).toBe("2026-12-15T14:08:22");
  });

  it("is not offered in a daylight-saving overlap: the person is asked to enter the time, and nothing is sent without one", async () => {
    const user = userEvent.setup();
    const api = scripted([readinessOf("2026-11-01T06:30:00.300Z", [row("it1", 1, null)])]);
    const f = await openReview(user);
    expect(performedField(f).value).toBe("");
    expect(f.getByText(/falls in a daylight-saving change in the practice time zone/)).toBeInTheDocument();
    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    expect(completes(api)).toHaveLength(0);
  });
});

describe("a time the person entered (U-135)", () => {
  it("is kept through a selection change and a readiness reload; a reload that makes it too early explains the conflict, and the corrected time is sent", async () => {
    const user = userEvent.setup();
    const conflict = () => json({ error: "concurrency_conflict", entityType: "TreatmentPlan", entityId: "pl1" }, 409);
    const api = scripted(
      [readinessOf("2026-12-15T20:08:20.000Z", [row("it1", 1, "2026-12-15T20:08:21.400Z"), row("it2", 2, null)]),
        readinessOf("2026-12-15T20:09:00.000Z", [row("it1", 1, "2026-12-15T20:08:30.500Z"), row("it2", 2, null)], "R2")],
      [conflict, () => json(resultOf())]);
    const f = await openReview(user);
    fireEvent.change(performedField(f), { target: { value: "2026-12-15T14:08:23" } });
    await user.click(f.getByRole("checkbox", { name: /Complete procedure 2/ }));
    expect(performedField(f).value).toBe("2026-12-15T14:08:23");                       // a selection change does not replace it
    expect(f.queryByText(/recorded as accepted after the time entered/)).not.toBeInTheDocument();

    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    await f.findByText(/this plan changed since you opened this screen/);
    await user.click(f.getByRole("button", { name: "Reload the review" }));
    await vi.waitFor(() => expect(f.getByRole("button", { name: "Confirm completion of 1 procedure" })).toBeEnabled());
    expect(performedField(f).value).toBe("2026-12-15T14:08:23");                       // nor does the reload
    const note = f.getByText(/^Procedure 1 was recorded as accepted after the time entered/);
    expect(note).toHaveTextContent("2026-12-15 14:08:31 or later");
    expect(performedField(f)).toHaveAccessibleDescription(/Procedure 1 was recorded as accepted after the time entered/);

    fireEvent.change(performedField(f), { target: { value: "2026-12-15T14:08:31" } });
    expect(f.queryByText(/recorded as accepted after the time entered/)).not.toBeInTheDocument();
    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    expect(await screen.findByRole("region", { name: "Completion recorded" })).toBeInTheDocument();
    expect(sentTime(api, 1)).toBe("2026-12-15T14:08:31");
  });

  it("an entered time before the acceptance is explained but still sent; the server's refusal is shown (the server keeps its rule)", async () => {
    const user = userEvent.setup();
    const refusal = () => json({ error: "validation_failed", message: "Some fields are not valid.", fieldErrors: { performedAtLocal: "Procedure 1 was recorded as accepted at 12/15/2026 2:08 PM, and a procedure cannot be performed before that." } }, 400);
    const api = scripted([readinessOf("2026-12-15T20:08:21.250Z", [row("it1", 1, "2026-12-15T20:08:21.400Z")])], [refusal]);
    const f = await openReview(user);
    fireEvent.change(performedField(f), { target: { value: "2026-12-15T14:08:21" } });
    expect(f.getByText(/^Procedure 1 was recorded as accepted after the time entered/)).toHaveTextContent("2026-12-15 14:08:22 or later");
    await user.click(f.getByRole("button", { name: "Confirm completion of 1 procedure" }));
    expect(sentTime(api)).toBe("2026-12-15T14:08:21");
    expect(await f.findByText(/Nothing was completed: check the fields marked below/)).toBeInTheDocument();
    expect(f.getByText(/^Procedure 1 was recorded as accepted at 12\/15\/2026 2:08 PM/)).toBeInTheDocument();         // the server's own message, under the field
  });
});
