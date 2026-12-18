import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { item, json, patient, plan, stubApi } from "../../test/treatmentPlanFixtures";
import type { Api } from "../../test/treatmentPlanFixtures";
import type { RevisionSummary } from "../../services/treatmentPlansApi";
import { TreatmentPlansPanel } from "./TreatmentPlansPanel";

/**
 * ALV-N038 (U-012; brief R02, AC-1..AC-13): each plan is a header that is always visible plus its sections as tabs, Procedures first. Proven here against a scripted API:
 * the header (state, labelled estimate, Patient copy for every reader, plan actions only for writers), each state (Proposed, locked/Closed, Completed, Withdrawn), manual
 * activation with no request on a focus move and one on selection, state scoped to each of two stacked plans and kept across tab switches and the reload after a save,
 * and the patient-copy preview that takes the tabs' place and gives focus back to its button.
 */
const accepted = { acceptance: "Accepted" as const };
const A = plan({ id: "pA", title: "Gum health plan", currentRevision: 2, clinicalRationale: "Deep pockets", patientExplanation: "Cleaning first", referenceCode: "PLAN-7" });
const B = plan({ id: "pB", title: "Alternative plan", items: [item({ id: "b1", procedureCode: "FILL-1", procedureDescription: "Filling", fee: 80 })], estimateTotal: 80 });
const revs: RevisionSummary[] = [1, 2].map((n) => ({ revisionNumber: n, changeType: n === 1 ? "Created" : "Revised", title: "Gum health plan", reason: null, actorName: "Dr. Okafor", createdAtUtc: `2030-01-0${n}T10:00:00Z`, procedureCount: 1, estimateTotal: 120, phaseCount: 0 }));
const respond = {
  "/pA/history": () => json([{ eventNumber: 1, changeType: "Created", itemId: null, title: "Gum health plan", reason: null, actorName: "Dr. Okafor", occurredAtUtc: "2030-01-02T10:00:00Z", revisionNumber: 1 }]),
  "/pB/history": () => json([]),
  "/pA/revisions/2": () => json({ summary: revs[1], clinicalRationale: "Deep pockets", patientExplanation: null, estimateLabel: "Practice fee estimate.", phases: [], items: [] }),
  "/pA/revisions": () => json(revs),
  "/pB/revisions": () => json([revs[0]]),
};
const gets = (api: Api, fragment: string) => api.calls.filter((c) => c.method === "GET" && c.url.includes(fragment));
const open = async (plans = [A, B], canWrite = true) => {
  const api = stubApi({ plans, respond });
  render(<TreatmentPlansPanel patient={patient} canWrite={canWrite} />);
  await screen.findByRole("heading", { name: "Plans on record" });
  return api;
};
const card = (title: string) => screen.getByRole("heading", { name: new RegExp(`^${title}`) }).closest("li") as HTMLElement;
const tabIn = (title: string, name: string) => within(card(title)).getByRole("tab", { name });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the plan header (AC-1, AC-2, AC-8, AC-12)", () => {
  it("shows the state, revision, reference code, answer and a labelled estimate above the tabs, with Procedures selected, for each plan", async () => {
    await open();
    for (const title of ["Gum health plan", "Alternative plan"]) {
      const c = card(title);
      expect(within(c).getByRole("tablist", { name: `Sections of ${title}` })).toBeInTheDocument();
      expect(within(c).getByRole("tab", { name: "Procedures" })).toHaveAttribute("aria-selected", "true");
      expect(within(c).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Procedures", "Plan details", "Activity", "Versions"]);
      expect(within(c).getByTestId("plan-state")).toHaveTextContent("Proposed");
      expect(within(c).getByTestId("plan-header-estimate")).toHaveTextContent(/^Estimated total \(practice fees, not an insurance estimate\): \$\d+\.00 for 1 procedure · accepted so far \$0\.00$/);
    }
    const a = card("Gum health plan");
    expect(a).toHaveTextContent("Revision 2 · Reference code PLAN-7");
    expect(a).toHaveTextContent("Patient's answer: Not yet answered");
    // the plan actions come before the tabs in the page order, so they are reached without passing the procedures
    const actions = within(a).getByRole("group", { name: "Plan changes" });
    expect(actions.compareDocumentPosition(within(a).getByRole("tablist")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(actions).getAllByRole("button").map((b) => b.textContent)).toEqual(["Add procedure", "Revise plan", "Rename plan"]);   // the code is already set, so Set reference code is not offered (unchanged rule)
    expect(within(a).getByRole("group", { name: "Answers and completion" })).toBeInTheDocument();
    expect(within(a).getByRole("button", { name: "Withdraw plan" })).toBeInTheDocument();
    expect(within(a).getByRole("button", { name: "Patient copy" })).toHaveAttribute("aria-expanded", "false");
  });

  it("puts the rationale, explanation, who created it and the full estimate wording in Plan details", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(tabIn("Gum health plan", "Plan details"));
    const panel = within(card("Gum health plan")).getByRole("tabpanel", { name: "Plan details" });
    expect(panel).toHaveTextContent("Created by Dr. Okafor");
    expect(panel).toHaveTextContent("Clinical rationale: Deep pockets");
    expect(panel).toHaveTextContent("For the patient: Cleaning first");
    expect(panel).toHaveTextContent("Estimate total: $120.00");
    expect(panel).toHaveTextContent("It is not an insurance estimate and not a guaranteed patient cost.");
    expect(panel).toHaveTextContent("No insurance benefits, discounts or payment plans are applied");
  });

  it("a reader gets the Patient copy and every tab but no plan or procedure actions", async () => {
    const user = userEvent.setup();
    await open([A, B], false);
    const a = card("Gum health plan");
    expect(within(a).getByRole("button", { name: "Patient copy" })).toBeInTheDocument();
    expect(within(a).queryByRole("group", { name: /Plan changes|Answers and completion|Withdraw|Plan actions/ })).not.toBeInTheDocument();
    expect(within(a).queryByRole("button", { name: /Accept|Decline|Withdraw|Add procedure|Revise|Rename/ })).not.toBeInTheDocument();
    for (const name of ["Plan details", "Activity", "Versions"]) {
      await user.click(tabIn("Gum health plan", name));
      expect(tabIn("Gum health plan", name)).toHaveAttribute("aria-selected", "true");
    }
  });

  it("a locked (Closed, with completed care) plan offers only Revise anyway, says why in the header, and draws no procedure controls", async () => {
    await open([plan({ id: "pA", planState: "Closed", closedReason: "CompletedOrDeclined", locked: true, unansweredCount: 0, items: [item({ ...accepted, completion: "Completed" })] })]);
    const a = card("Gum health plan");
    expect(within(a).getByTestId("plan-state")).toHaveTextContent("Closed - all remaining procedures are completed or declined");
    expect(a).toHaveTextContent("This plan contains completed care and is finished, so it can no longer be changed.");
    expect(within(a).getByRole("group", { name: "Plan actions" })).toHaveTextContent("Revise anyway…");
    expect(within(a).queryByRole("button", { name: /Add procedure|Rename plan|Withdraw/ })).not.toBeInTheDocument();
    expect(within(a).getByRole("button", { name: "Patient copy" })).toBeInTheDocument();
  });

  it("a Completed plan shows its state in the header", async () => {
    await open([plan({ id: "pA", planState: "Completed", unansweredCount: 0, items: [item({ ...accepted, completion: "Completed" })] })]);
    expect(within(card("Gum health plan")).getByTestId("plan-state")).toHaveTextContent("Completed");
  });

  it("a withdrawn plan says who withdrew it and why in the header, offers no Patient copy and no actions, and its tabs can still be read", async () => {
    const user = userEvent.setup();
    await open([plan({ id: "pA", status: "Withdrawn", planState: "Withdrawn", withdrawnReason: "Patient moved away", withdrawnByName: "Dr. Okafor" })]);
    const a = card("Gum health plan");
    expect(a).toHaveTextContent("Withdrawn by Dr. Okafor");
    expect(a).toHaveTextContent("Patient moved away");
    expect(within(a).queryByRole("button", { name: "Patient copy" })).not.toBeInTheDocument();
    expect(within(a).queryByRole("button", { name: /Withdraw|Rename|Revise/ })).not.toBeInTheDocument();
    await user.click(tabIn("Gum health plan", "Versions"));
    expect(await within(a).findByRole("list", { name: "Revisions of Gum health plan" })).toBeInTheDocument();
  });
});

describe("lazy sections and per-plan state (AC-5, AC-6, AC-7)", () => {
  it("moving focus across Activity and Versions asks for nothing; selecting each asks once", async () => {
    const user = userEvent.setup();
    const api = await open();
    tabIn("Gum health plan", "Procedures").focus();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{End}{Home}");
    expect(gets(api, "/history").filter((c) => !c.url.includes("clinical-history"))).toHaveLength(0);
    expect(gets(api, "/revisions")).toHaveLength(0);
    await user.keyboard("{End}{ArrowLeft}{Enter}");                                     // Activity
    expect(await within(card("Gum health plan")).findByRole("region", { name: "Activity of Gum health plan" })).toHaveTextContent("Dr. Okafor");
    await user.keyboard("{ArrowRight} ");                                               // Versions
    await within(card("Gum health plan")).findByRole("list", { name: "Revisions of Gum health plan" });
    expect(gets(api, "/pA/history")).toHaveLength(1);
    expect(gets(api, "/pA/revisions")).toHaveLength(1);
    expect(gets(api, "/pB/")).toHaveLength(0);                                          // the other plan asked for nothing
  });

  it("each of two plans keeps its own tab and what was opened in it, across tab switches", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(tabIn("Gum health plan", "Versions"));
    await user.click(await within(card("Gum health plan")).findByRole("button", { name: "View revision 2" }));
    expect(await within(card("Gum health plan")).findByRole("region", { name: "Revision 2 as saved" })).toBeInTheDocument();
    expect(tabIn("Alternative plan", "Procedures")).toHaveAttribute("aria-selected", "true");
    expect(within(card("Alternative plan")).queryByRole("list", { name: /Revisions of/ })).not.toBeInTheDocument();
    await user.click(tabIn("Gum health plan", "Procedures"));
    await user.click(tabIn("Alternative plan", "Plan details"));
    await user.click(tabIn("Gum health plan", "Versions"));
    expect(within(card("Gum health plan")).getByRole("region", { name: "Revision 2 as saved" })).toBeInTheDocument();
    expect(tabIn("Alternative plan", "Plan details")).toHaveAttribute("aria-selected", "true");
  });

  it("after a save the plans reload, both plans keep their selected tab, and focus returns to the opener as before", async () => {
    const user = userEvent.setup();
    const api = await open();
    await user.click(tabIn("Gum health plan", "Versions"));
    await within(card("Gum health plan")).findByRole("list", { name: "Revisions of Gum health plan" });
    await user.click(tabIn("Alternative plan", "Plan details"));
    await user.click(within(card("Gum health plan")).getByRole("button", { name: "Rename plan" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename Gum health plan" });
    await user.clear(within(dialog).getByLabelText("New title"));
    await user.type(within(dialog).getByLabelText("New title"), "Gum health plan v2");
    await user.type(within(dialog).getByLabelText("Why is it being renamed?"), "Clearer name");
    const before = gets(api, "/treatment-plans").length;
    await user.click(within(dialog).getByRole("button", { name: "Save title" }));
    await waitFor(() => expect(document.querySelector("p.alv-clinical__status")).toHaveTextContent("Treatment plan renamed."));
    await waitFor(() => expect(gets(api, "/treatment-plans").length).toBeGreaterThan(before));
    expect(tabIn("Gum health plan", "Versions")).toHaveAttribute("aria-selected", "true");
    expect(tabIn("Alternative plan", "Plan details")).toHaveAttribute("aria-selected", "true");
    // unchanged (ALV-N027 A4 F5): rename keeps its opener, so focus returns to that plan's Rename plan button, now in the header
    await waitFor(() => expect(within(card("Gum health plan")).getByRole("button", { name: "Rename plan" })).toHaveFocus());
  });

  it("while a plan dialog is open the page behind it, tabs included, cannot be used (AC-9)", async () => {
    const user = userEvent.setup();
    await open();
    await user.click(within(card("Gum health plan")).getByRole("button", { name: "Rename plan" }));
    await screen.findByRole("dialog", { name: "Rename Gum health plan" });
    // the established surface pattern (components/surface/Surface.test.tsx): everything outside the modal is inert
    for (const t of screen.getAllByRole("tab", { hidden: true })) expect(t.closest("[inert]")).not.toBeNull();
    expect(within(card("Gum health plan")).getByRole("button", { name: "Patient copy", hidden: true }).closest("[inert]")).not.toBeNull();
  });
});

describe("retry after a failed Activity or Versions load (ALV-N038 review finding 1)", () => {
  // the first request for the panel fails (500), every later one succeeds
  const failOnce = (ok: () => Response) => { let n = 0; return () => (n++ === 0 ? json({ title: "Server error" }, 500) : ok()); };
  const openFailing = async (fragment: "/pA/history" | "/pA/revisions") => {
    const api = stubApi({ plans: [A, B], respond: { ...respond, [fragment]: failOnce(respond[fragment]) } });
    render(<TreatmentPlansPanel patient={patient} canWrite />);
    await screen.findByRole("heading", { name: "Plans on record" });
    return api;
  };

  it("Activity: the failure is shown; focus moves do not retry; selecting the tab again after leaving it retries and succeeds; returning after success asks nothing", async () => {
    const user = userEvent.setup();
    const api = await openFailing("/pA/history");
    await user.click(tabIn("Gum health plan", "Activity"));
    expect(await within(card("Gum health plan")).findByRole("alert")).toHaveTextContent("The activity could not be loaded. Nothing is lost; try again.");
    expect(gets(api, "/pA/history")).toHaveLength(1);
    // focus leaves and comes back over the tab without selecting anything: no retry
    await user.keyboard("{ArrowLeft}{ArrowRight}{ArrowRight}{ArrowLeft}");
    expect(tabIn("Gum health plan", "Activity")).toHaveFocus();
    expect(gets(api, "/pA/history")).toHaveLength(1);
    // selecting the tab that is already selected is not leaving and returning: no retry
    await user.click(tabIn("Gum health plan", "Activity"));
    expect(gets(api, "/pA/history")).toHaveLength(1);
    // deliberately away and back: one more request, which succeeds
    await user.click(tabIn("Gum health plan", "Procedures"));
    expect(gets(api, "/pA/history")).toHaveLength(1);
    await user.keyboard("{ArrowRight}{ArrowRight}{Enter}");
    expect(await within(card("Gum health plan")).findByRole("region", { name: "Activity of Gum health plan" })).toHaveTextContent("Dr. Okafor");
    expect(within(card("Gum health plan")).queryByText(/could not be loaded/)).not.toBeInTheDocument();
    expect(gets(api, "/pA/history")).toHaveLength(2);
    // after success, leaving and returning reuses the data
    await user.click(tabIn("Gum health plan", "Plan details"));
    await user.click(tabIn("Gum health plan", "Activity"));
    expect(gets(api, "/pA/history")).toHaveLength(2);
    expect(gets(api, "/pB/")).toHaveLength(0);
    expect(tabIn("Alternative plan", "Procedures")).toHaveAttribute("aria-selected", "true");
  });

  it("Versions: the failure is shown; focus moves do not retry; selecting the tab again after leaving it retries and succeeds; an opened revision survives later returns", async () => {
    const user = userEvent.setup();
    const api = await openFailing("/pA/revisions");
    const listOnly = () => gets(api, "/pA/revisions").filter((c) => !/\/revisions\/\d/.test(c.url));
    await user.click(tabIn("Gum health plan", "Versions"));
    expect(await within(card("Gum health plan")).findByRole("alert")).toHaveTextContent("Could not load the revision history. Do not assume there is none; check your connection and try again.");
    expect(listOnly()).toHaveLength(1);
    await user.keyboard("{Home}{ArrowLeft}");
    expect(tabIn("Gum health plan", "Versions")).toHaveFocus();
    expect(listOnly()).toHaveLength(1);
    await user.click(tabIn("Gum health plan", "Activity"));
    await within(card("Gum health plan")).findByRole("region", { name: "Activity of Gum health plan" });
    expect(listOnly()).toHaveLength(1);
    await user.keyboard("{ArrowRight} ");
    await user.click(await within(card("Gum health plan")).findByRole("button", { name: "View revision 2" }));
    expect(await within(card("Gum health plan")).findByRole("region", { name: "Revision 2 as saved" })).toBeInTheDocument();
    expect(listOnly()).toHaveLength(2);
    await user.click(tabIn("Gum health plan", "Procedures"));
    await user.click(tabIn("Gum health plan", "Versions"));
    expect(within(card("Gum health plan")).getByRole("region", { name: "Revision 2 as saved" })).toBeInTheDocument();
    expect(listOnly()).toHaveLength(2);
    expect(gets(api, "/pB/")).toHaveLength(0);
  });

  it("a failure in one plan is retried only for that plan; the other plan's panel is untouched", async () => {
    const user = userEvent.setup();
    const api = await openFailing("/pA/history");
    await user.click(tabIn("Alternative plan", "Activity"));
    await within(card("Alternative plan")).findByRole("region", { name: "Activity of Alternative plan" });
    await user.click(tabIn("Gum health plan", "Activity"));
    await within(card("Gum health plan")).findByRole("alert");
    await user.click(tabIn("Gum health plan", "Procedures"));
    await user.click(tabIn("Gum health plan", "Activity"));
    await within(card("Gum health plan")).findByRole("region", { name: "Activity of Gum health plan" });
    await waitFor(() => expect(within(card("Gum health plan")).queryByRole("alert")).not.toBeInTheDocument());
    expect(gets(api, "/pA/history")).toHaveLength(2);
    expect(gets(api, "/pB/history")).toHaveLength(1);
    expect(tabIn("Alternative plan", "Activity")).toHaveAttribute("aria-selected", "true");
  });
});

describe("the patient copy preview (AC-10a)", () => {
  for (const canWrite of [true, false]) {
    it(`takes the tabs' place below the header and, when closed, brings back the same tab and focuses the Patient copy button (${canWrite ? "writer" : "reader"})`, async () => {
      const user = userEvent.setup();
      await open([A, B], canWrite);
      await user.click(tabIn("Gum health plan", "Plan details"));
      const button = within(card("Gum health plan")).getByRole("button", { name: "Patient copy" });
      await user.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
      const copy = within(card("Gum health plan")).getByRole("region", { name: "Patient copy of Gum health plan" });
      expect(within(copy).getByRole("heading", { level: 3 })).toHaveFocus();
      expect(within(card("Gum health plan")).queryByRole("tablist")).not.toBeInTheDocument();     // hidden while the preview is open
      expect(within(card("Alternative plan")).getByRole("tablist")).toBeInTheDocument();          // the other plan is untouched
      await user.click(within(copy).getByRole("button", { name: "Close patient copy" }));
      expect(within(card("Gum health plan")).queryByRole("region", { name: /Patient copy of/ })).not.toBeInTheDocument();
      expect(tabIn("Gum health plan", "Plan details")).toHaveAttribute("aria-selected", "true");
      expect(button).toHaveFocus();
      expect(button).toHaveAttribute("aria-expanded", "false");
    });
  }
});

describe("accessibility (AC-13)", () => {
  it("has no violations on any tab, or with the preview open", async () => {
    const user = userEvent.setup();
    const { container } = render(<div />);
    container.remove();
    await open();
    for (const name of ["Procedures", "Plan details", "Activity", "Versions"]) {
      await user.click(tabIn("Gum health plan", name));
      if (name === "Activity") await within(card("Gum health plan")).findByRole("region", { name: "Activity of Gum health plan" });
      if (name === "Versions") await within(card("Gum health plan")).findByRole("list", { name: "Revisions of Gum health plan" });
      expect(await axe(document.body)).toHaveNoViolations();
    }
    await user.click(within(card("Gum health plan")).getByRole("button", { name: "Patient copy" }));
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
