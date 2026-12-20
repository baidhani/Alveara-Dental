import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Navigate, Outlet, RouterProvider, useParams } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import type { PatientDetail } from "../../../services/patientsApi";
import type { AllergyAssessment } from "../../../services/prescriptionApi";
import type { DraftCheck, DraftView, PrescriptionRecord, SafetyCheck, WorkflowOptions } from "../../../services/prescriptionWorkflowApi";
import type { SafetyContext, SafetyEntry } from "../../../services/safetyApi";
import { parseDose, parseQuantity, parseRefills } from "./workflowRules";
import { PrescriptionsListPage } from "./PrescriptionsListPage";
import { PrescriptionComposerPage } from "./PrescriptionComposerPage";
import { NavigationGuard } from "../../../app/NavigationGuard";
import { UnsavedChangesProvider } from "../../../contexts/UnsavedChangesContext";
import { DISCARD_PROMPT } from "../../../hooks/useUnsavedChangesWarning";
import { WorkspaceCountRefreshContext } from "../../../app/workspaceCounts";

vi.mock("../../../contexts/AuthContext", async (original) => ({ ...(await original<typeof import("../../../contexts/AuthContext")>()), useAuth: () => ({ state: { kind: "signed-in" } }) }));

/**
 * ALV-N042: re-homed from PrescriptionWorkflowPanel.test.tsx onto the one Prescriptions page and its composer routes (a memory router with the app's NavigationGuard and unsaved-changes registry, the workspace's
 * per-patient key, and the writer gate of PatientPrescriptionComposerTab). The ALV-016-C01 behaviour below is unchanged; the ALV-N042 sections at the end prove the routes, the draft ownership check, route-change
 * isolation, the first-save URL replace, Close/Back/link navigation and the return to the list after finalizing.
 *
 * ALV-016-C01: the prescription composer against a scripted API. The rules are proven by the backend tests and the real-backend walkthrough; what is proven here is the screen: who gets the composer, that the
 * banner says no drug-knowledge source is configured, that a draft is saved incomplete and finalized only when complete, that every wrong entry is named beside its box with what was typed kept, that a changed
 * allergy or medication list is shown and must be acknowledged, that finalizing goes through a confirmation, that cancelling needs a reason, and that a print that cannot be prepared says so.
 */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const options: WorkflowOptions = {
  doseUnits: ["mg", "mcg", "g"], doseTypingCeilings: { mg: 5000, mcg: 5000, g: 10 }, frequencies: ["Once daily", "Twice daily", "Three times daily"], quantityUnits: ["tablet", "capsule", "mL"],
  quantityTypingCeiling: 1000, refillsMax: 12, instructionsMax: 500, medicationMax: 200, reasonMax: 500, decisionSupportConfigured: false,
  decisionSupportMessage: "Drug interaction checking and clinical dose-appropriateness checking are not configured in this application.",
  doseLimitation: "The dose is checked for its form only. It is not checked against any clinical dose range.", quantityLimitation: "The quantity and refills are checked for their form only, not against any clinical or legal limit.",
  allergyLimitation: "This check compares the medication's name with the recorded allergies, so no recorded match is not a clearance.",
};
const assessment = (outcome: AllergyAssessment["outcome"] = "NoRecordedMatch"): AllergyAssessment => ({
  outcome, matches: outcome === "RecordedAllergyMatch" ? [{ name: "Penicillin", severity: "Severe", reaction: "Hives" }] : [], listState: outcome === "NotEstablished" ? "NotEstablished" : "Established",
  message: outcome === "NoRecordedMatch" ? "No allergy recorded for this patient matches this medication's name. This is a name comparison only, not a clearance." : "This medication matches an allergy recorded for this patient.",
  limitation: options.allergyLimitation,
});
const safetyCheck = (over: Partial<SafetyCheck> = {}): SafetyCheck => ({ fingerprint: "fp1", changedSinceAcknowledged: false, added: [], removed: [], assessment: assessment(), reviewRequired: false, reviewProblem: null, ...over });
const draftOf = (over: Partial<DraftView> = {}): DraftView => ({
  id: "d1", patientId: "p1", medication: "Amoxicillin", doseValue: 500, doseUnit: "mg", frequency: "Three times daily", instructions: "Take one capsule with food.", quantityValue: 21, quantityUnit: "capsule", refills: 0,
  reviewNote: null, status: "Draft", supersedesPrescriptionId: null, finalizedPrescriptionId: null, discardedReason: null, safetyFingerprint: "fp1", createdByName: "Dr. Okafor", createdAtUtc: "2030-02-01T10:00:00Z",
  updatedByName: "Dr. Okafor", updatedAtUtc: "2030-02-01T10:00:00Z", rowVersion: "rv1", ...over,
});
const recordOf = (over: Partial<PrescriptionRecord> = {}): PrescriptionRecord => ({
  id: "rx1", patientId: "p1", medication: "Amoxicillin", doseValue: 500, doseUnit: "mg", frequency: "Three times daily", instructions: "Take one capsule with food.", quantityValue: 21, quantityUnit: "capsule", refills: 0,
  allergyOutcome: "NoRecordedMatch", allergyListState: "Established", allergyMatches: null, reviewNote: null, prescribedByName: "Dr. Okafor", prescribedAtUtc: "2030-02-02T10:00:00Z", status: "Active",
  supersedesPrescriptionId: null, supersededByPrescriptionId: null, hasDetails: true,
  events: [{ eventType: "Finalized", reason: null, actorName: "Dr. Okafor", occurredAtUtc: "2030-02-02T10:00:00Z", supersededByPrescriptionId: null }], ...over,
});
const entry = (title: string): SafetyEntry => ({
  origin: "ClinicalRecord", id: `A-${title}`, category: "Allergy", title, detail: "Hives", severity: "High" as SafetyEntry["severity"], status: "Active", source: "Clinical record", sourceItemId: null,
  lastUpdatedAtUtc: "2030-01-01T10:00:00Z", lastUpdatedByName: "Dr. Okafor", needsAttention: false, attentionReason: null, acknowledgedByMe: false, acknowledgedAtUtc: null, revision: null, rowVersion: null,
  resolvedAtUtc: null, resolvedByName: null, resolutionReason: null,
} as SafetyEntry);
const safetyOf = (): SafetyContext => ({
  patientId: "p1", asOfUtc: "2030-01-01T10:00:00Z", entries: [entry("Latex")], resolved: [], clearances: [], gaps: [],
  summary: { patientId: "p1", asOfUtc: "2030-01-01T10:00:00Z", activeAlertCount: 0, activeAllergyCount: 1, currentMedicationCount: 0, highestSeverity: null, openClearanceCount: 0, unacknowledgedAlertCount: 0, needsAttentionCount: 0, gaps: [] },
} as unknown as SafetyContext);

interface Call { url: string; method: string; body: Record<string, unknown> | null }
interface Script {
  /** ALV-N042: per-draft GET answers (a function may return a promise the test resolves later); anything else gets `detail`. */
  details?: Record<string, () => Response | Promise<Response>>;
  safetyFails?: boolean;
  drafts: DraftView[]; records: PrescriptionRecord[]; detail: { draft: DraftView; safety: SafetyCheck }; loadFails: boolean; safety?: SafetyContext;
  create: (b: Record<string, unknown>) => Response; update: (b: Record<string, unknown>) => Response; check: () => Response; ack: (b: Record<string, unknown>) => Response; finalize: (b: Record<string, unknown>) => Response;
  discard: (b: Record<string, unknown>) => Response; amend: () => Response | Promise<Response>; cancel: (b: Record<string, unknown>) => Response; discontinue: (b: Record<string, unknown>) => Response; issue: (b: Record<string, unknown>) => Response; pdf: () => Response;
}
const okCheck = (over: Partial<DraftCheck> = {}): DraftCheck => ({ problems: [], safety: safetyCheck(), canFinalize: true, doseLimitation: options.doseLimitation, quantityLimitation: options.quantityLimitation, allergyLimitation: options.allergyLimitation, decisionSupport: options.decisionSupportMessage, ...over });

function stub(over: Partial<Script> = {}) {
  const script: Script = {
    drafts: [], records: [], detail: { draft: draftOf(), safety: safetyCheck() }, loadFails: false,
    create: () => json({ draft: draftOf(), replayed: false }), update: () => json(draftOf({ rowVersion: "rv2" })), check: () => json(okCheck()), ack: () => json(draftOf({ rowVersion: "rv3" })),
    finalize: () => json({ record: recordOf(), replayed: false }), discard: () => json(draftOf({ status: "Discarded" })), amend: () => json({ draft: draftOf({ id: "d9", supersedesPrescriptionId: "rx1" }), replayed: false }),
    cancel: () => json({ record: recordOf({ status: "Cancelled" }), replayed: false }), discontinue: () => json({ record: recordOf({ status: "Discontinued" }), replayed: false }), issue: (b) => json({ id: "iss1", prescriptionId: "rx1", kind: b.kind, status: "Active", templateVersion: "p2", issuedAtUtc: "2030-02-03T10:00:00Z", replayed: false }, 201),
    pdf: () => new Response(new Blob(["%PDF-1.7"]), { status: 200, headers: { "Content-Type": "application/pdf" } }), ...over,
  };
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : null;
    calls.push({ url: u, method, body });
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (u.includes("/prescription-workflow/options")) return Promise.resolve(script.loadFails ? json({ error: "server_error", message: "boom" }, 500) : json(options));
    if (u.endsWith("/prescriptions/check")) return Promise.resolve(json({ problems: [], assessment: assessment(), reviewRequired: false, reviewProblem: null, doseLimitation: "", allergyLimitation: "" }));
    if (u.endsWith("/prescription-drafts") && method === "GET") return Promise.resolve(json({ patientId: "p1", drafts: script.drafts }));
    if (u.endsWith("/prescription-drafts") && method === "POST") return Promise.resolve(script.create(body!));
    if (u.endsWith("/prescription-records")) return Promise.resolve(json({ patientId: "p1", prescriptions: script.records }));
    if (u.endsWith("/safety")) return Promise.resolve(script.safetyFails ? json({ error: "server_error", message: "boom" }, 500) : json(script.safety ?? safetyOf()));
    if (u.endsWith("/check")) return Promise.resolve(script.check());
    if (u.endsWith("/acknowledge-safety")) return Promise.resolve(script.ack(body!));
    if (u.endsWith("/finalize")) return Promise.resolve(script.finalize(body!));
    if (u.endsWith("/discard")) return Promise.resolve(script.discard(body!));
    if (u.endsWith("/amend")) return Promise.resolve(script.amend());
    if (u.endsWith("/cancel")) return Promise.resolve(script.cancel(body!));
    if (u.endsWith("/discontinue")) return Promise.resolve(script.discontinue(body!));
    if (u.endsWith("/issues") && method === "POST") return Promise.resolve(script.issue(body!));
    if (u.endsWith("/prescription-issues/iss1/pdf")) return Promise.resolve(script.pdf());
    if (u.includes("/api/prescription-drafts/") && method === "PUT") return Promise.resolve(script.update(body!));
    const one = /\/api\/prescription-drafts\/([^/]+)$/.exec(u);
    if (one && script.details?.[one[1]]) return Promise.resolve(script.details[one[1]]());
    if (u.includes("/api/prescription-drafts/")) return Promise.resolve(json(script.detail));
    return Promise.resolve(json({}));
  }));
  return { script, calls, posts: (suffix: string) => calls.filter((c) => c.method === "POST" && c.url.endsWith(suffix)), puts: () => calls.filter((c) => c.method === "PUT"),
    writes: () => calls.filter((c) => c.method !== "GET" && !c.url.includes("csrf")), draftReads: () => calls.filter((c) => c.method === "GET" && c.url.includes("prescription-drafts")) };
}

/** The workspace stand-in: content keyed by the URL's patient (as PatientWorkspacePage does), the list, and the composer behind the writer gate (as PatientPrescriptionComposerTab does). */
// ALV-N039 Phase B: the workspace's count refresh, as the real workspace provides it to its tabs
const countRefresh = vi.fn();
function Workspace() { const { patientId = "" } = useParams(); return <div key={patientId}><WorkspaceCountRefreshContext.Provider value={countRefresh}><Outlet /></WorkspaceCountRefreshContext.Provider></div>; }
function ListRoute({ canPrescribe }: { canPrescribe: boolean }) { const { patientId = "" } = useParams(); return <PrescriptionsListPage patient={{ id: patientId } as PatientDetail} canPrescribe={canPrescribe} />; }
function ComposerRoute({ canPrescribe }: { canPrescribe: boolean }) {
  const { patientId = "" } = useParams();
  return canPrescribe ? <PrescriptionComposerPage patientId={patientId} /> : <Navigate to={`/patients/${patientId}/prescriptions`} replace />;
}
let router: ReturnType<typeof createMemoryRouter>;
function renderAt(entries: string[], canPrescribe = true) {
  router = createMemoryRouter([{ path: "/patients/:patientId", element: <><NavigationGuard /><Workspace /></>, children: [
    { path: "prescriptions", element: <ListRoute canPrescribe={canPrescribe} /> },
    { path: "prescriptions/new", element: <ComposerRoute canPrescribe={canPrescribe} /> },
    { path: "prescriptions/drafts/:draftId", element: <ComposerRoute canPrescribe={canPrescribe} /> },
  ] }], { initialEntries: entries, initialIndex: entries.length - 1 });
  return render(<UnsavedChangesProvider><RouterProvider router={router} /></UnsavedChangesProvider>);
}
const LIST = "/patients/p1/prescriptions";
const here = () => router.state.location.pathname;
async function open(canPrescribe = true) {
  const view = renderAt([LIST], canPrescribe);
  await screen.findByRole("heading", { name: "Prescriptions", level: 2 });
  await screen.findByRole("heading", { name: "Prescriptions on record" });
  return view;
}

type User = ReturnType<typeof userEvent.setup>;
const composer = () => within(screen.getByRole("form", { name: "Prescription composer" }));
async function fillCore(user: User) {
  const c = composer();
  await user.type(c.getByLabelText("Medication"), "Amoxicillin");
  await user.type(c.getByLabelText("Dose"), "500");
  await user.selectOptions(c.getByLabelText("Unit"), "mg");
  await user.selectOptions(c.getByLabelText("How often"), "Three times daily");
}
async function fillComplete(user: User) {
  await fillCore(user);
  const c = composer();
  await user.type(c.getByLabelText("Instructions for the patient"), "Take one capsule with food.");
  await user.type(c.getByLabelText("Quantity"), "21");
  await user.selectOptions(c.getByLabelText("Quantity unit"), "capsule");
  await user.type(c.getByLabelText("Refills"), "0");
}
async function newDraft(user: User) { await user.click(screen.getByRole("button", { name: "New prescription" })); await screen.findByRole("form", { name: "Prescription composer" }); }

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the number boxes", () => {
  it("reads an empty box as not given and anything that is not a number as a problem to put right", () => {
    expect(parseQuantity("")).toEqual({ value: null, problem: null });
    expect(parseQuantity(" 12.5 ").value).toBe(12.5);
    expect(parseQuantity("a lot").problem?.code).toBe("not_a_number");
    expect(parseRefills("").value).toBeNull();
    expect(parseRefills("0").value).toBe(0);
    expect(parseRefills("2.5").problem?.code).toBe("not_a_number");
    expect(parseRefills("-1").problem?.code).toBe("not_a_number");
  });
});

describe("who sees what", () => {
  it("always says that no drug-knowledge source is configured", async () => {
    stub();
    await open();
    expect(screen.getByRole("note")).toHaveTextContent("Not configured");
    expect(screen.getByRole("note")).toHaveTextContent("not configured in this application");
  });

  it("gives a read-only role the finalized prescriptions and the print buttons but no composer and no action", async () => {
    stub({ records: [recordOf()] });
    await open(false);
    expect(screen.queryByRole("button", { name: "New prescription" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Continue draft/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Drafts")).not.toBeInTheDocument();
    expect(screen.getByText(/You can read and print these but your role cannot prescribe/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print Amoxicillin (PDF)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record copy of Amoxicillin (PDF)" })).toBeInTheDocument();
    for (const name of ["Amend Amoxicillin", "Cancel Amoxicillin", "Discontinue Amoxicillin"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("says it could not load rather than showing an empty list", async () => {
    stub({ loadFails: true });
    renderAt([LIST]);
    expect(await screen.findByText("Could not load the prescriptions")).toBeInTheDocument();
    expect(screen.queryByText(/No prescription has been recorded/)).not.toBeInTheDocument();
  });

  it("shows what the shared safety framework knows while prescribing: allergies, current medications, other active alerts and what was never reviewed", async () => {
    const full = safetyOf();
    full.entries = [
      entry("Latex"),
      { ...entry("Lisinopril"), id: "M-1", category: "Medication", severity: null, detail: "10 mg · Once daily" } as SafetyEntry,
      { ...entry("Prosthetic heart valve"), id: "C-1", origin: "Alert", category: "Condition", severity: "High", detail: null } as SafetyEntry,
    ];
    full.gaps = [{ section: "Medication", status: "NotReviewed", message: "Medications have not been reviewed. Nothing listed here does not mean none." }] as SafetyContext["gaps"];
    stub({ safety: full });
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    const panel = within(screen.getByRole("complementary", { name: "Patient safety" }));
    expect(await panel.findByRole("list", { name: "Recorded allergies" })).toHaveTextContent("Latex");
    expect(panel.getByRole("list", { name: "Current medications" })).toHaveTextContent("Lisinopril");
    expect(panel.getByRole("list", { name: "Current medications" })).toHaveTextContent("10 mg · Once daily");
    expect(panel.getByRole("list", { name: "Other active alerts" })).toHaveTextContent("Prosthetic heart valve (high)");
    expect(panel.getByRole("list", { name: "What is not established" })).toHaveTextContent("Medications have not been reviewed. Nothing listed here does not mean none.");
  });

  it("shows the persistent safety panel with what is recorded and what is not checked", async () => {
    stub();
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    const panel = within(screen.getByRole("complementary", { name: "Patient safety" }));
    expect(await panel.findByText(/Latex/)).toBeInTheDocument();
    expect(panel.getByText(/drug interactions, and whether a dose is clinically appropriate/)).toBeInTheDocument();
  });
});

describe("a draft", () => {
  it("is saved incomplete with a key, and the next save changes the same draft with its version", async () => {
    const s = stub();
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillCore(user);
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Draft saved. Nothing is final until you finalize it.")).toBeInTheDocument();
    const create = s.posts("/prescription-drafts")[0];
    expect(create.body).toMatchObject({ medication: "Amoxicillin", doseValue: 500, doseUnit: "mg", frequency: "Three times daily", instructions: null, quantityValue: null, quantityUnit: null, refills: null });
    expect(typeof create.body!.idempotencyKey).toBe("string");

    await user.type(composer().getByLabelText("Instructions for the patient"), "With food.");
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(s.puts()).toHaveLength(1));
    expect(s.puts()[0].body).toMatchObject({ instructions: "With food.", rowVersion: "rv1" });
  });

  it("keeps its save key through a dropped connection so a retry cannot make two drafts", async () => {
    let first = true;
    const s = stub({ create: () => { if (first) { first = false; throw new TypeError("Failed to fetch"); } return json({ draft: draftOf(), replayed: false }); } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillCore(user);
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/Nothing was saved: the connection dropped/)).toBeInTheDocument();
    expect(composer().getByLabelText("Medication")).toHaveValue("Amoxicillin");
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    await screen.findByText("Draft saved. Nothing is final until you finalize it.");
    const keys = s.posts("/prescription-drafts").map((c) => c.body!.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it("puts a box that is not a number right on the screen and sends nothing", async () => {
    const s = stub();
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillCore(user);
    await user.type(composer().getByLabelText("Quantity"), "a lot");
    await user.type(composer().getByLabelText("Refills"), "two");
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    const list = await screen.findByRole("list", { name: "Entries to correct" });
    expect(within(list).getByText(/Enter the quantity as a number/)).toBeInTheDocument();
    expect(within(list).getByText(/Enter the number of refills as a whole number/)).toBeInTheDocument();
    expect(s.posts("/prescription-drafts")).toHaveLength(0);
  });

  it("names every problem the server finds beside its box and keeps what was typed", async () => {
    stub({ create: () => json({ error: "validation_failed", message: "x", problems: [{ field: "doseValue", code: "above_typing_ceiling", message: "A single dose of 6000 mg is above the 5000 mg this screen accepts. This ceiling only catches typing mistakes; it is not a clinical dose limit." }] }, 400) });
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillCore(user);
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Nothing was saved. Correct the entries marked below.")).toBeInTheDocument();
    expect(composer().getByLabelText("Dose")).toHaveAttribute("aria-invalid", "true");
    expect(composer().getByLabelText("Dose")).toHaveValue("500");
    expect(screen.getAllByText(/not a clinical dose limit/).length).toBeGreaterThan(0);
  });

  it("is discarded only after a confirmation, with an optional reason, and says it is kept", async () => {
    const s = stub({ drafts: [draftOf()] });
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "Continue draft Amoxicillin" }));
    await screen.findByRole("form", { name: "Prescription composer" });
    await user.click(composer().getByRole("button", { name: "Discard draft" }));
    expect(s.posts("/discard")).toHaveLength(0);
    await user.type(composer().getByLabelText(/Why are you discarding this draft/), "Wrong patient.");
    await user.click(composer().getByRole("button", { name: "Confirm discard" }));
    expect(await screen.findByText("The draft was discarded. It is kept in the record and cannot be finalized.")).toBeInTheDocument();
    expect(s.posts("/discard")[0].body).toMatchObject({ rowVersion: "rv1", reason: "Wrong patient." });
    expect(screen.queryByRole("form", { name: "Prescription composer" })).not.toBeInTheDocument();
  });
});

describe("finalizing", () => {
  it("goes through a confirmation that shows what will be recorded and finalizes only when confirmed", async () => {
    const s = stub();
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    const confirm = await screen.findByRole("region", { name: "Confirm finalization" });
    for (const text of ["Amoxicillin", "500 mg, three times daily", "Take one capsule with food.", "21 capsule", /cannot be edited afterwards/, /Not checked:/]) expect(within(confirm).getAllByText(text).length).toBeGreaterThan(0);
    expect(s.posts("/finalize")).toHaveLength(0);                                                      // nothing is recorded until it is confirmed

    await user.click(within(confirm).getByRole("button", { name: "Finalize prescription" }));
    expect(await screen.findByText("Amoxicillin finalized and logged.")).toBeInTheDocument();
    expect(s.posts("/finalize")[0].body).toEqual({ rowVersion: "rv1" });
    expect(screen.queryByRole("region", { name: "Confirm finalization" })).not.toBeInTheDocument();
  });

  it("goes back to editing with everything typed still there", async () => {
    stub();
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await user.click(await screen.findByRole("button", { name: "Back to editing" }));
    expect(composer().getByLabelText("Instructions for the patient")).toHaveValue("Take one capsule with food.");
    expect(composer().getByLabelText("Medication")).toHaveValue("Amoxicillin");
  });

  it("does not open the confirmation for an incomplete draft and names what is missing", async () => {
    const s = stub({ check: () => json(okCheck({ canFinalize: false, problems: [
      { field: "instructions", code: "required", message: "Write the instructions for the patient (how to take it, for how long)." },
      { field: "refills", code: "required", message: "Enter the number of refills (0 to 12; 0 means none)." }] })) });
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillCore(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    expect(await screen.findByText("This prescription is not ready to finalize. Complete the entries marked below.")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Entries to correct" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(composer().getByLabelText("Instructions for the patient")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("region", { name: "Confirm finalization" })).not.toBeInTheDocument();
    expect(s.posts("/finalize")).toHaveLength(0);
  });

  it("asks for the prescribers own words when the allergy check needs them and does not open the confirmation", async () => {
    const s = stub({ check: () => json(okCheck({ canFinalize: false, safety: safetyCheck({ assessment: assessment("RecordedAllergyMatch"), reviewRequired: true,
      reviewProblem: { field: "reviewNote", code: "allergy_review_required", message: "This medication matches a recorded allergy. Say why you are prescribing it anyway, or change the medication." } }) })) });
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    const note = await composer().findByLabelText(/Why are you prescribing this despite the matching allergy/);
    await waitFor(() => expect(note).toHaveFocus());
    expect(s.posts("/finalize")).toHaveLength(0);
  });

  it("shows what changed in the allergy list and finalizes nothing when the server refuses on a changed list", async () => {
    stub({ finalize: () => json({ error: "safety_context_changed", message: "The patient's allergy or medication list changed since you last looked. Nothing was saved.", problems: [],
      detail: { currentFingerprint: "fp2", added: ["Allergy: Latex (low), Rash"], removed: [] } }, 409) });
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await user.click(await screen.findByRole("button", { name: "Finalize prescription" }));
    const alert = await screen.findByRole("alert", { name: /changed since you last looked/ });
    expect(within(alert).getByText("Allergy: Latex (low), Rash")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Confirm finalization" })).not.toBeInTheDocument();
  });

  it("refuses to confirm a stale draft and tells the prescriber someone else changed it", async () => {
    stub({ finalize: () => json({ error: "concurrency_conflict", entityType: "PrescriptionDraft", entityId: "d1" }, 409) });
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await user.click(await screen.findByRole("button", { name: "Finalize prescription" }));
    expect(await screen.findByText(/changed by someone else since you opened it/)).toBeInTheDocument();
  });

  it("says nothing was saved when the connection drops while finalizing", async () => {
    stub({ finalize: () => { throw new TypeError("Failed to fetch"); } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await user.click(await screen.findByRole("button", { name: "Finalize prescription" }));
    expect(await screen.findByText(/Nothing was saved: the connection dropped/)).toBeInTheDocument();
  });
});

describe("a changed allergy or medication list", () => {
  const changed = () => ({ draft: draftOf(), safety: safetyCheck({ fingerprint: "fp2", changedSinceAcknowledged: true, added: ["Allergy: Latex (low), Rash"], removed: ["Medication: Warfarin, 5 mg daily"] }) });

  it("is listed when a draft is opened and must be acknowledged before finalizing", async () => {
    const s = stub({ drafts: [draftOf()], detail: changed(), check: () => json(okCheck({ canFinalize: false, safety: changed().safety })) });
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "Continue draft Amoxicillin" }));
    const alert = await screen.findByRole("alert", { name: /changed since you last looked/ });
    expect(within(alert).getByText("Allergy: Latex (low), Rash")).toBeInTheDocument();
    expect(within(alert).getByText("Medication: Warfarin, 5 mg daily")).toBeInTheDocument();

    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    expect(await screen.findByText(/changed since you last looked. Read the changes below, then continue./)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Confirm finalization" })).not.toBeInTheDocument();
    expect(s.posts("/finalize")).toHaveLength(0);
  });

  it("is acknowledged with the fingerprint that was shown, and the alert goes away", async () => {
    const calm = { draft: draftOf({ rowVersion: "rv3" }), safety: safetyCheck({ fingerprint: "fp2" }) };
    let acknowledged = false;
    const s = stub({ drafts: [draftOf()], detail: changed(), ack: () => { acknowledged = true; return json(draftOf({ rowVersion: "rv3" })); } });
    vi.spyOn(globalThis, "fetch");
    const base = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).getMockImplementation() as (u: RequestInfo | URL, i?: RequestInit) => Promise<Response>;
    (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation((u: RequestInfo | URL, i?: RequestInit) =>
      acknowledged && String(u).endsWith("/api/prescription-drafts/d1") && (i?.method ?? "GET") === "GET" ? Promise.resolve(json(calm)) : base(u, i));
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "Continue draft Amoxicillin" }));
    await user.click(await screen.findByRole("button", { name: "I have read the changes" }));
    await waitFor(() => expect(screen.queryByRole("alert", { name: /changed since you last looked/ })).not.toBeInTheDocument());
    expect(s.posts("/acknowledge-safety")[0].body).toEqual({ rowVersion: "rv1", seenFingerprint: "fp2" });
    expect(screen.getByText("You have acknowledged the allergy and medication lists as they are now.")).toBeInTheDocument();
  });
});

describe("the finalized prescriptions", () => {
  it("show their status, what was recorded and their history, and say when instructions and quantity were never recorded", async () => {
    stub({ records: [
      recordOf({ id: "a", medication: "Amoxicillin", events: [{ eventType: "Finalized", reason: null, actorName: "Dr. Okafor", occurredAtUtc: "2030-02-02T10:00:00Z", supersededByPrescriptionId: null }] }),
      recordOf({ id: "b", medication: "Naproxen", status: "Cancelled", events: [{ eventType: "Cancelled", reason: "Entered for the wrong patient.", actorName: "Dr. Okafor", occurredAtUtc: "2030-02-03T10:00:00Z", supersededByPrescriptionId: null }] }),
      recordOf({ id: "c", medication: "Ibuprofen", hasDetails: false, instructions: null, quantityValue: null, quantityUnit: null, refills: null, events: [] }),
      recordOf({ id: "d", medication: "Codeine", status: "Superseded" }),
    ] });
    await open();
    const list = screen.getByRole("list", { name: "Prescriptions on record" });
    expect(within(list).getByText(/Cancelled: it should not be taken or dispensed/)).toBeInTheDocument();
    expect(within(list).getByText(/Superseded: it was replaced by an amendment/)).toBeInTheDocument();
    expect(within(list).getByText(/Saved before instructions, quantity and refills were recorded/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Print Ibuprofen (PDF)" })).not.toBeInTheDocument();       // nothing complete to print
    expect(screen.queryByRole("button", { name: "Record copy of Ibuprofen (PDF)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Print Naproxen (PDF)" })).not.toBeInTheDocument();        // ALV-N026 S6: an ended one is never printed to dispense...
    expect(screen.getByRole("button", { name: "Record copy of Naproxen (PDF)" })).toBeInTheDocument();     // ...only issued as a record copy
    expect(screen.queryByRole("button", { name: "Cancel Naproxen" })).not.toBeInTheDocument();             // an ended prescription cannot end again
    expect(screen.queryByRole("button", { name: "Amend Codeine" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Amend Amoxicillin" })).toBeInTheDocument();
  });

  it("needs a reason to cancel, keeps the dialog open when one is missing and records it once given", async () => {
    let calls = 0;
    const s = stub({ records: [recordOf()], cancel: () => (++calls === 1
      ? json({ error: "validation_failed", message: "A reason is needed. Nothing was recorded.", problems: [{ field: "reason", code: "required", message: "Say why, in your own words. It is kept with the record." }] }, 400)
      : json({ record: recordOf({ status: "Cancelled" }), replayed: false })) });
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Cancel Amoxicillin" }));
    await user.click(screen.getByRole("button", { name: "Confirm cancellation" }));
    expect(await screen.findByText(/Nothing was recorded. Say why, in your own words/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Why is this prescription being cancelled/), "Entered for the wrong patient.");
    await user.click(screen.getByRole("button", { name: "Confirm cancellation" }));
    expect(await screen.findByText("Amoxicillin cancelled and logged.")).toBeInTheDocument();
    expect(s.posts("/cancel")[1].body).toEqual({ reason: "Entered for the wrong patient." });
  });

  it("discontinues with a reason", async () => {
    const s = stub({ records: [recordOf()] });
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Discontinue Amoxicillin" }));
    await user.type(screen.getByLabelText(/Why is this prescription being discontinued/), "Stopped after a reaction.");
    await user.click(screen.getByRole("button", { name: "Confirm discontinuation" }));
    expect(await screen.findByText("Amoxicillin discontinued and logged.")).toBeInTheDocument();
    expect(s.posts("/discontinue")[0].body).toEqual({ reason: "Stopped after a reaction." });
  });

  it("starts an amendment as a draft and says the original stays active until it is finalized", async () => {
    const amended = draftOf({ id: "d9", supersedesPrescriptionId: "rx1" });
    const s = stub({ records: [recordOf()], detail: { draft: amended, safety: safetyCheck() } });
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Amend Amoxicillin" }));
    expect(await screen.findByText(/An amendment was started as a draft. The original stays active until you finalize it./)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Amend a prescription (draft)" })).toBeInTheDocument();
    expect(s.posts("/amend")).toHaveLength(1);
  });
});

describe("ALV-N042 R02: a late Amend answer", () => {
  it("does not take the user back to the first patient once they have left that list, and the draft stays in that patient's Drafts", async () => {
    const lateAmend = deferred();
    const s = stub({ records: [recordOf()], amend: () => lateAmend.promise });
    const user = userEvent.setup();
    renderAt([LIST]);
    await user.click(await screen.findByRole("button", { name: "Amend Amoxicillin" }));
    expect(s.posts("/amend")).toHaveLength(1);
    await act(async () => { await router.navigate("/patients/p2/prescriptions"); });
    const newOnB = await screen.findByRole("button", { name: "New prescription" });
    newOnB.focus();
    await act(async () => { lateAmend.resolve(json({ draft: draftOf({ id: "d9", supersedesPrescriptionId: "rx1" }), replayed: false })); });
    await new Promise((r) => setTimeout(r, 20));
    expect(here()).toBe("/patients/p2/prescriptions");
    expect(screen.queryByRole("form", { name: "Prescription composer" })).not.toBeInTheDocument();
    expect(screen.queryByText(/An amendment (was started|of this prescription)/)).not.toBeInTheDocument();
    expect(document.activeElement).toBe(newOnB);
    expect(s.draftReads().filter((c) => /prescription-drafts\/d9$/.test(c.url))).toEqual([]);
    expect(s.posts("/amend")).toHaveLength(1);                                     // no compensating write
    // back on patient A's list the server's draft is offered as usual
    s.script.drafts = [draftOf({ id: "d9", supersedesPrescriptionId: "rx1" })];
    await act(async () => { await router.navigate(LIST); });
    expect(await screen.findByRole("button", { name: "Continue draft Amoxicillin" })).toBeInTheDocument();
  });
});

describe("printing (ALV-N026 S6: server-made PDFs)", () => {
  function fakeTab() {
    const tab = { opener: {} as unknown, location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn().mockReturnValue("blob:rx"), revokeObjectURL: vi.fn() }));
    return tab;
  }

  it("issues a print once with one key and opens the PDF the server made", async () => {
    const s = stub({ records: [recordOf()] });
    const tab = fakeTab();
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Print Amoxicillin (PDF)" }));
    expect(await screen.findByText("The prescription was issued and opened as a PDF.")).toBeInTheDocument();
    const issued = s.posts("/issues");
    expect(issued).toHaveLength(1);
    expect(issued[0].url).toBe("/api/prescriptions/rx1/issues");
    expect(issued[0].body).toEqual({ kind: "Print", idempotencyKey: expect.any(String) });
    expect(tab.location.href).toBe("blob:rx");
  });

  it("issues a record copy of an ended prescription", async () => {
    const s = stub({ records: [recordOf({ status: "Cancelled" })] });
    fakeTab();
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Record copy of Amoxicillin (PDF)" }));
    expect(await screen.findByText("A record copy dated today was issued and opened as a PDF.")).toBeInTheDocument();
    expect(s.posts("/issues")[0].body).toEqual({ kind: "RecordCopy", idempotencyKey: expect.any(String) });
  });

  it("says nothing was printed and closes the tab when the server refuses", async () => {
    stub({ records: [recordOf()], issue: () => json({ error: "print_incomplete", message: "The patient's address is missing, so the prescription cannot be printed. Add the address to the patient's details first." }, 409) });
    const tab = fakeTab();
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Print Amoxicillin (PDF)" }));
    expect(await screen.findByText(/Nothing was printed. The patient's address is missing/)).toBeInTheDocument();
    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.href).toBe("");
  });

  it("says nothing was printed when the PDF engine is unavailable", async () => {
    stub({ records: [recordOf()], pdf: () => json({ error: "pdf_engine_unavailable", message: "PDFs cannot be produced right now." }, 503) });
    const tab = fakeTab();
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Print Amoxicillin (PDF)" }));
    expect(await screen.findByText("Nothing was printed. PDFs cannot be produced right now.")).toBeInTheDocument();
    expect(tab.close).toHaveBeenCalled();
  });
});

describe("accessibility", () => {
  it("has no violations in the composer with problems showing and the record list", async () => {
    stub({ records: [recordOf(), recordOf({ id: "b", medication: "Naproxen", status: "Cancelled" })],
      create: () => json({ error: "validation_failed", message: "x", problems: [{ field: "doseValue", code: "above_typing_ceiling", message: "The dose is above what this screen accepts." }] }, 400) });
    const user = userEvent.setup();
    const view = await open();
    expect(await axe(view.container)).toHaveNoViolations();                                                // the list
    await newDraft(user);
    await fillCore(user);
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    await screen.findByText("Nothing was saved. Correct the entries marked below.");
    expect(await axe(view.container)).toHaveNoViolations();                                                // the composer with its problems
  });

  it("has no violations on the finalization confirmation", async () => {
    stub();
    const user = userEvent.setup();
    const view = await open();
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await screen.findByRole("region", { name: "Confirm finalization" });
    expect(await axe(view.container)).toHaveNoViolations();
  });
});

// ---------- ALV-N042: ported from the retired STORY-016 PrescriptionsPanel.test.tsx and PrescriptionList.test.tsx (list, safety panel and dose-box behaviour) ----------

describe("the dose box (moved from the retired quick form, unchanged)", () => {
  it.each([["", null, false], ["  ", null, false], ["400", 400, false], ["2.5", 2.5, false], [" 12.345 ", 12.345, false], ["1e3", null, true], ["-5", null, true], ["5 mg", null, true], ["1,5", null, true], [".5", null, true]])(
    "reads %j as %j (problem: %s)", (text, value, problem) => {
      const r = parseDose(text);
      expect(r.value).toBe(value);
      expect(r.problem !== null).toBe(problem);
    });
});

describe("the one prescriptions list (STORY-016 list and safety panel, ported)", () => {
  it("shows a reader the read-only safety panel and every prescription on record, asks for no draft, and offers no way to write", async () => {
    const s = stub({ records: [recordOf()] });
    await open(false);
    const panel = within(screen.getByRole("complementary", { name: "Patient safety" }));
    expect(await panel.findByText(/Latex/)).toBeInTheDocument();
    expect(panel.getByText(/drug interactions, and whether a dose is clinically appropriate/)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Prescriptions on record" })).toHaveTextContent("Amoxicillin");
    expect(s.draftReads()).toEqual([]);                                                                    // a reader's list never asks for drafts
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("offers a writer New prescription and Continue draft {medication}, and no edit or delete of a record", async () => {
    stub({ drafts: [draftOf()], records: [recordOf()] });
    await open();
    expect(screen.getByRole("button", { name: "New prescription" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Continue draft Amoxicillin" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(edit|delete|remove)/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Write a prescription" })).not.toBeInTheDocument();
  });

  it("lists each prescription with who prescribed it and when, and its allergy result in words that are never a clearance", async () => {
    stub({ records: [recordOf({ medication: "Penicillin V", allergyOutcome: "RecordedAllergyMatch", allergyMatches: "Penicillin", reviewNote: "Childhood rash; tolerated since." }), recordOf({ id: "rx2" })] });
    await open(false);
    const items = within(screen.getByRole("list", { name: "Prescriptions on record" })).getAllByRole("listitem").filter((li) => li.classList.contains("alv-rx__item"));
    expect(items[0]).toHaveTextContent("Prescribed by Dr. Okafor");
    expect(items[0]).toHaveTextContent("matched a recorded allergy (Penicillin); the prescriber reviewed it");
    expect(items[0]).toHaveTextContent("Prescriber's review: Childhood rash; tolerated since.");
    expect(items[1]).toHaveTextContent("a name comparison, not a clearance");
  });

  it("shows both amendment sentences and keeps a quick entry amendable but not printable", async () => {
    stub({ records: [
      recordOf({ id: "new", medication: "Amoxicillin", supersedesPrescriptionId: "old" }),
      recordOf({ id: "old", medication: "Amoxicillin", status: "Superseded", supersededByPrescriptionId: "new" }),
      recordOf({ id: "quick", medication: "Ibuprofen", hasDetails: false, instructions: null, quantityValue: null, quantityUnit: null, refills: null, events: [] }),
    ] });
    await open();
    const items = within(screen.getByRole("list", { name: "Prescriptions on record" })).getAllByRole("listitem").filter((li) => li.classList.contains("alv-rx__item"));
    expect(items[0]).toHaveTextContent("This is an amendment; it replaces an earlier version (listed below).");
    expect(items[1]).toHaveTextContent("Superseded: it was replaced by an amendment.");
    expect(items[1]).toHaveTextContent("Replaced by a later amendment (listed above).");
    expect(items[2]).toHaveTextContent("Saved before instructions, quantity and refills were recorded. Amend it to add them; it cannot be printed until then.");
    expect(within(items[2]).getByRole("button", { name: "Amend Ibuprofen" })).toBeInTheDocument();
    expect(within(items[2]).queryByRole("button", { name: /PDF/ })).not.toBeInTheDocument();
  });

  it("says an empty list means none recorded here, not that none was given", async () => {
    stub();
    await open(false);
    expect(screen.getByText(/means none has been recorded here, not that none was ever given/)).toBeInTheDocument();
  });

  it("says the safety context could not be read and never draws that as no allergies", async () => {
    stub({ safetyFails: true });
    await open();
    const panel = within(screen.getByRole("complementary", { name: "Patient safety" }));
    expect(await panel.findByText(/could not be loaded, so they are not shown here/)).toBeInTheDocument();
    expect(panel.queryByText(/No allergy is recorded/)).not.toBeInTheDocument();
  });

  it("names what is not established in words and never draws a missing list as none", async () => {
    const gaps = safetyOf();
    gaps.entries = [];
    gaps.gaps = [{ section: "Allergy", status: "NotReviewed", message: "Allergies have not been reviewed. Nothing listed here does not mean none." }] as SafetyContext["gaps"];
    stub({ safety: gaps });
    await open(false);
    const panel = within(screen.getByRole("complementary", { name: "Patient safety" }));
    expect(await panel.findByText("Allergies have not been reviewed. Nothing listed here does not mean none.")).toBeInTheDocument();
  });
});

// ---------- ALV-N042: routes, draft ownership, isolation and navigation ----------

const deferred = () => { let resolve!: (r: Response) => void; const promise = new Promise<Response>((r) => { resolve = r; }); return { promise, resolve }; };
const notFound = () => json({ error: "draft_not_found", message: "That draft was not found." }, 404);

describe("ALV-N042 draft ownership: nothing of a draft is drawn until it is this patient's and still open", () => {
  const cases: [string, Partial<Script>, string][] = [
    ["another patient's draft", { details: { d1: () => json({ draft: draftOf({ patientId: "p2", medication: "Warfarin" }), safety: safetyCheck() }) } }, "This draft does not belong to this patient."],
    ["an unknown draft", { details: { d1: notFound } }, "This draft was not found."],
    ["a finalized draft", { details: { d1: () => json({ draft: draftOf({ status: "Finalized", medication: "Warfarin" }), safety: safetyCheck() }) } }, "This draft is no longer open."],
    ["a discarded draft", { details: { d1: () => json({ draft: draftOf({ status: "Discarded", medication: "Warfarin" }), safety: safetyCheck() }) } }, "This draft is no longer open."],
  ];
  for (const [what, over, message] of cases) {
    it(`shows only the message and the list link for ${what}, with no draft data, no composer action and no write`, async () => {
      const s = stub(over);
      renderAt([`${LIST}/drafts/d1`]);
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      expect(screen.getByRole("link", { name: "Prescriptions" })).toHaveAttribute("href", LIST);
      expect(screen.queryByText(/Warfarin/)).not.toBeInTheDocument();
      expect(screen.queryByRole("form")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Save draft|Finalize|Discard|Close/ })).not.toBeInTheDocument();
      expect(s.writes()).toEqual([]);
    });
  }

  it("shows nothing of the draft while it loads", async () => {
    const pending = deferred();
    stub({ details: { d1: () => pending.promise } });
    renderAt([`${LIST}/drafts/d1`]);
    expect(await screen.findByText("Loading the draft…")).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    await act(async () => { pending.resolve(json({ draft: draftOf(), safety: safetyCheck() })); });
    expect(await screen.findByRole("form", { name: "Prescription composer" })).toBeInTheDocument();
  });

  it("offers a retry and the list link when the draft could not be loaded, and opens it when the retry works", async () => {
    let first = true;
    stub({ details: { d1: () => { if (first) { first = false; return json({ error: "server_error", message: "boom" }, 500); } return json({ draft: draftOf(), safety: safetyCheck() }); } } });
    const user = userEvent.setup();
    renderAt([`${LIST}/drafts/d1`]);
    expect(await screen.findByRole("alert")).toHaveTextContent("This draft could not be loaded. Check your connection and try again.");
    expect(screen.getByRole("link", { name: "Prescriptions" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Medication")).toHaveValue("Amoxicillin");
  });
});

describe("ALV-N042 route-change isolation", () => {
  it("never shows an earlier draft under a later URL, and ignores a late answer for it", async () => {
    const lateA = deferred();
    const s = stub({ details: {
      dA: () => lateA.promise,
      dB: () => json({ draft: draftOf({ id: "dB", patientId: "p2", medication: "Naproxen" }), safety: safetyCheck() }),
    } });
    renderAt(["/patients/p1/prescriptions/drafts/dA"]);
    await screen.findByText("Loading the draft…");
    await act(async () => { await router.navigate("/patients/p2/prescriptions/drafts/dB"); });
    expect(await screen.findByLabelText("Medication")).toHaveValue("Naproxen");
    await act(async () => { lateA.resolve(json({ draft: draftOf({ id: "dA", patientId: "p1", medication: "Warfarin" }), safety: safetyCheck() })); });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/Warfarin/)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("Warfarin")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Medication")).toHaveValue("Naproxen");
    expect(s.writes()).toEqual([]);
  });

  it("starts a fresh composer when moving from one draft to another of the same patient", async () => {
    stub({ details: {
      d1: () => json({ draft: draftOf(), safety: safetyCheck() }),
      d2: () => json({ draft: draftOf({ id: "d2", medication: "Naproxen" }), safety: safetyCheck() }),
    } });
    const user = userEvent.setup();
    renderAt([`${LIST}/drafts/d1`]);
    await user.type(await screen.findByLabelText("Instructions for the patient"), " Extra.");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await act(async () => { await router.navigate(`${LIST}/drafts/d2`); });
    expect(await screen.findByDisplayValue("Naproxen")).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/Extra\./)).not.toBeInTheDocument();
  });
});

describe("ALV-N042 first save, refresh and leaving", () => {
  it("replaces /new with the draft URL on the first save and keeps everything typed in the same composer", async () => {
    const s = stub();
    const user = userEvent.setup();
    renderAt([LIST, `${LIST}/new`]);
    await screen.findByRole("form", { name: "Prescription composer" });
    await fillCore(user);
    const box = composer().getByLabelText("Medication");
    await user.type(composer().getByLabelText("Instructions for the patient"), "Typed but not yet saved");
    await user.click(composer().getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(here()).toBe(`${LIST}/drafts/d1`));
    expect(router.state.historyAction).toBe("REPLACE");
    expect(composer().getByLabelText("Medication")).toBe(box);                                             // the same element: the composer was not remounted
    expect(composer().getByLabelText("Instructions for the patient")).toHaveValue("Typed but not yet saved");
    expect(screen.getByText("Draft saved. Nothing is final until you finalize it.")).toBeInTheDocument();
    expect(s.draftReads().filter((c) => c.url.endsWith("/api/prescription-drafts/d1"))).toEqual([]);        // nothing was re-read: the instance kept its own draft
    // Back from the draft URL goes where Back from /new would have gone: the list
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await act(async () => { await router.navigate(-1); });
    expect(here()).toBe(LIST);
  });

  it("reopens the saved draft by its URL (a refresh)", async () => {
    stub({ details: { d1: () => json({ draft: draftOf({ instructions: "Saved words." }), safety: safetyCheck() }) } });
    renderAt([`${LIST}/drafts/d1`]);
    expect(await screen.findByLabelText("Instructions for the patient")).toHaveValue("Saved words.");
  });

  it("asks before Back, the Prescriptions link or Close discard unsaved edits, and stays when the answer is no", async () => {
    stub({ drafts: [draftOf()], details: { d1: () => json({ draft: draftOf(), safety: safetyCheck() }) } });
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "Continue draft Amoxicillin" }));
    await user.type(await screen.findByLabelText("Instructions for the patient"), " More.");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await act(async () => { await router.navigate(-1); });
    await user.click(screen.getByRole("link", { name: "Prescriptions" }));
    await user.click(composer().getByRole("button", { name: "Close" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(3));
    expect(confirm).toHaveBeenCalledWith(DISCARD_PROMPT);
    expect(here()).toBe(`${LIST}/drafts/d1`);
    expect(composer().getByLabelText("Instructions for the patient")).toHaveValue("Take one capsule with food. More.");
  });
});

describe("ALV-N042 Close", () => {
  it("from a composer the list opened goes Back, so a later Back does not reopen it", async () => {
    stub({ drafts: [draftOf()], details: { d1: () => json({ draft: draftOf(), safety: safetyCheck() }) } });
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "Continue draft Amoxicillin" }));
    await screen.findByRole("form", { name: "Prescription composer" });
    expect(here()).toBe(`${LIST}/drafts/d1`);
    await user.click(composer().getByRole("button", { name: "Close" }));
    await waitFor(() => expect(here()).toBe(LIST));
    expect(router.state.historyAction).toBe("POP");                                                       // the composer's entry is behind us, not a new entry in front
    await screen.findByRole("heading", { name: "Prescriptions on record" });
  });

  it("from a composer opened directly replaces it with that patient's list", async () => {
    stub({ details: { d1: () => json({ draft: draftOf(), safety: safetyCheck() }) } });
    const user = userEvent.setup();
    renderAt(["/somewhere-else", `${LIST}/drafts/d1`]);
    await screen.findByRole("form", { name: "Prescription composer" });
    await user.click(composer().getByRole("button", { name: "Close" }));
    await waitFor(() => expect(here()).toBe(LIST));
    expect(router.state.historyAction).toBe("REPLACE");
  });
});

describe("ALV-N042 after finalizing", () => {
  it("returns (replace) to the verified patient's list, focuses the new record and announces the existing message", async () => {
    stub({ records: [recordOf({ id: "rx0", medication: "Naproxen" }), recordOf()], details: { d1: () => json({ draft: draftOf(), safety: safetyCheck() }) } });
    const user = userEvent.setup();
    renderAt([LIST, `${LIST}/drafts/d1`]);
    await screen.findByRole("form", { name: "Prescription composer" });
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await user.click(await screen.findByRole("button", { name: "Finalize prescription" }));
    await waitFor(() => expect(here()).toBe(LIST));
    expect(router.state.historyAction).toBe("REPLACE");
    expect(await screen.findByText("Amoxicillin finalized and logged.")).toHaveAttribute("role", "status");     // announced in the list's polite status line
    await waitFor(() => expect(screen.getByRole("heading", { name: "Amoxicillin", level: 4 })).toHaveFocus());
    expect(router.state.location.state).toBeNull();                                                        // a refresh does not announce it again
  });

  it("returns to the list with the existing message after a discard", async () => {
    stub({ details: { d1: () => json({ draft: draftOf(), safety: safetyCheck() }) } });
    const user = userEvent.setup();
    renderAt([LIST, `${LIST}/drafts/d1`]);
    await screen.findByRole("form", { name: "Prescription composer" });
    await user.click(composer().getByRole("button", { name: "Discard draft" }));
    await user.click(composer().getByRole("button", { name: "Confirm discard" }));
    await waitFor(() => expect(here()).toBe(LIST));
    expect(await screen.findByText("The draft was discarded. It is kept in the record and cannot be finalized.")).toBeInTheDocument();
  });
});

describe("ALV-N042 the composer page", () => {
  it("keeps the banner, the safety panel and a Prescriptions link, and focuses its heading when it opens", async () => {
    stub({ details: { d1: () => json({ draft: draftOf(), safety: safetyCheck() }) } });
    renderAt([`${LIST}/drafts/d1`]);
    await screen.findByRole("form", { name: "Prescription composer" });
    expect(screen.getByRole("note")).toHaveTextContent("Not configured");
    expect(screen.getByRole("complementary", { name: "Patient safety" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Prescriptions" })).toHaveAttribute("href", LIST);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Prescription composer", level: 2 })).toHaveFocus());
  });

  it("has no accessibility violations for an ownership refusal", async () => {
    stub({ details: { d1: notFound } });
    const view = renderAt([`${LIST}/drafts/d1`]);
    await screen.findByRole("alert");
    expect(await axe(view.container)).toHaveNoViolations();
  });
});

describe("ALV-N039 Phase B: the Prescriptions tab count follows the user's own draft changes", () => {
  it("asks for a refresh when a new draft is first saved and again when it is finalized", async () => {
    const s = stub();
    countRefresh.mockClear();
    const user = userEvent.setup();
    await open();
    expect(countRefresh).not.toHaveBeenCalled();                                                      // opening the list changes nothing
    await newDraft(user);
    await fillComplete(user);
    await user.click(composer().getByRole("button", { name: "Finalize…" }));
    await waitFor(() => expect(countRefresh).toHaveBeenCalledWith("prescriptions"));                  // the draft was created on the way to the confirmation
    const beforeFinalize = countRefresh.mock.calls.length;
    await user.click(within(await screen.findByRole("region", { name: "Confirm finalization" })).getByRole("button", { name: "Finalize prescription" }));
    expect(await screen.findByText("Amoxicillin finalized and logged.")).toBeInTheDocument();
    expect(s.posts("/finalize")).toHaveLength(1);
    expect(countRefresh.mock.calls.length).toBe(beforeFinalize + 1);
    expect(countRefresh.mock.calls.every(([kind]) => kind === "prescriptions")).toBe(true);
  });

  it("asks for a refresh after a confirmed discard", async () => {
    stub({ drafts: [draftOf()] });
    countRefresh.mockClear();
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole("button", { name: "Continue draft Amoxicillin" }));
    await screen.findByRole("form", { name: "Prescription composer" });
    await user.click(composer().getByRole("button", { name: "Discard draft" }));
    await user.click(composer().getByRole("button", { name: "Confirm discard" }));
    expect(await screen.findByText("The draft was discarded. It is kept in the record and cannot be finalized.")).toBeInTheDocument();
    expect(countRefresh).toHaveBeenCalledTimes(1);
    expect(countRefresh).toHaveBeenLastCalledWith("prescriptions");
  });

  it("asks for a refresh when an amendment opens a draft", async () => {
    const amended = draftOf({ id: "d9", supersedesPrescriptionId: "rx1" });
    stub({ records: [recordOf()], detail: { draft: amended, safety: safetyCheck() } });
    countRefresh.mockClear();
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole("button", { name: "Amend Amoxicillin" }));
    expect(await screen.findByRole("heading", { name: "Amend a prescription (draft)" })).toBeInTheDocument();
    expect(countRefresh).toHaveBeenCalledWith("prescriptions");
  });
});
