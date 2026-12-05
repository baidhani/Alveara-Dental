import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { axe } from "jest-axe";
import { PatientMergePage } from "./PatientMergePage";

// STORY-017 screens against a small in-memory server that answers like the real API (stable error codes; request bodies and headers recorded).

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const err = (status: number, error: string, message = "server words") => json({ error, message }, status);

const brief = (over: Record<string, unknown> = {}) => ({
  id: "a", firstName: "Ann", middleName: null, lastName: "Lee", dateOfBirth: "1985-03-09", phone: "(555) 010-0001", email: null, city: "Austin", state: "TX", isActive: true,
  createdAtUtc: "2026-01-01T10:00:00Z", householdId: null, ...over,
});
const ann = brief(); const anne = brief({ id: "b", firstName: "Anne", phone: "(555) 010-0002", email: "anne@example.org", createdAtUtc: "2026-02-01T10:00:00Z" });
const pair = { first: ann, second: anne, score: 40, reasons: ["Same last name and date of birth"], suggestedSurvivorId: "a", suggestionReason: "The older record", sameHousehold: false };
const preview = (over: Record<string, unknown> = {}) => ({
  source: anne, survivor: ann, conflicts: [{ field: "Phone", survivorValue: "(555) 010-0001", sourceValue: "(555) 010-0002" }], autoFills: [{ field: "Email", sourceValue: "anne@example.org" }],
  moves: [{ table: "Appointments", column: "PatientId", rows: 3 }, { table: "Diagnoses", column: "PatientId", rows: 2 }, { table: "Notes", column: "PatientId", rows: 0 }], leftBehind: [], blockers: [], canMerge: true,
  sourceRowVersion: "VS", survivorRowVersion: "VV", identityConflicts: [], ...over,
});
const mergeResult = () => ({
  mergeId: "m1", sourcePatientId: "b", survivorPatientId: "a", mergedByUserId: "u1", mergedAtUtc: "2026-10-25T10:00:00Z", reason: "Same person", replayed: false,
  moves: [{ table: "Appointments", column: "PatientId", rows: 3 }, { table: "Diagnoses", column: "PatientId", rows: 2 }], resolutions: [{ kind: "Field", subject: "Phone", choice: "TookSource", replacedValue: "(555) 010-0001" }],
});

type Call = { method: string; url: string; body: any; headers: Record<string, string> };
let calls: Call[];
let reply: (c: Call) => Response | null;
let pairs: unknown[];
let log: unknown[];
let dismissals: Record<string, unknown>[];
let undoPreview: Record<string, unknown>;
let current: ReturnType<typeof preview>;

beforeEach(() => {
  calls = []; reply = () => null; pairs = [pair]; log = []; dismissals = []; current = preview();
  undoPreview = { mergeId: "m0", source: anne, survivor: ann, canUndo: true, blockers: [], moves: [{ table: "Appointments", column: "PatientId", rows: 3 }, { table: "Diagnoses", column: "PatientId", rows: 2 }], fieldsToRestore: ["Phone", "Email"], fieldsKept: ["City"], sourceRowVersion: "US", survivorRowVersion: "UV" };
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url); const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (u.includes("csrf-token")) return Promise.resolve(json({ token: "t" }));
    const call = { method, url: u, body, headers: (init?.headers ?? {}) as Record<string, string> };
    calls.push(call);
    const custom = reply(call);
    if (custom) return Promise.resolve(custom);
    if (u.endsWith("/unmerge-preview")) return Promise.resolve(json(undoPreview));
    if (u.endsWith("/unmerge") && method === "POST") { log = log.map((l) => ({ ...(l as object), undoneAtUtc: "2026-10-25T13:00:00Z", undoneByName: "admin-hana", canUndo: false })); return Promise.resolve(json({ unmergeId: "x1", mergeId: "m0", rowsMovedBack: 5, replayed: false })); }
    if (u.includes("/api/patient-merges/dismissals") && u.endsWith("/restore") && method === "POST") { const id = u.split("/").at(-2); dismissals = dismissals.filter((d) => d.id !== id); pairs = [pair]; return Promise.resolve(json({ id, replayed: false })); }
    if (u.includes("/api/patient-merges/dismissals") && method === "POST") { dismissals = [{ id: "d1", first: ann, second: anne, reason: body.reason, dismissedByUserId: "u1", dismissedByName: "admin-hana", dismissedAtUtc: "2026-10-25T12:00:00Z", replayed: false }]; pairs = []; return Promise.resolve(json(dismissals[0])); }
    if (u.includes("/api/patient-merges/dismissals")) return Promise.resolve(json(dismissals));
    if (u.includes("/api/patient-merges/duplicates")) return Promise.resolve(json({ pairs, truncated: false, patientsConsidered: 2, dismissed: dismissals.length }));
    if (u.includes("/api/patient-merges/log")) return Promise.resolve(json(log));
    if (u.includes("/api/patient-merges/preview")) return Promise.resolve(json(current));
    if (u.endsWith("/api/patient-merges") && method === "POST") return Promise.resolve(json(mergeResult()));
    return Promise.resolve(err(404, "not_found"));
  }));
});
afterEach(() => vi.unstubAllGlobals());

const renderPage = () => render(<MemoryRouter><PatientMergePage /></MemoryRouter>);
const posts = () => calls.filter((c) => c.method === "POST");

async function openReview() {
  renderPage();
  await userEvent.click(await screen.findByRole("button", { name: /Compare records for Ann Lee and Anne Lee/ }));
  await screen.findByRole("heading", { name: /Merge Anne Lee into Ann Lee/ });
}

describe("ALV-N025 (Q-5cb, owner decision MRG-1): the merge keeps the surviving record's identity", () => {
  it("explains that name and date of birth are never merge choices and how to keep the other record's identity instead", async () => {
    await openReview();                                                                              // Anne Lee into Ann Lee: the first names differ
    expect(screen.getByTestId("merge-identity-rule")).toHaveTextContent(
      "The surviving record keeps its own name and date of birth. If the other record has the correct identity, use \"Keep the other record instead\" to make it the surviving record.");   // U-026 wording (owner D1, 2026-12-03)
    expect(screen.getByRole("row", { name: /Name Anne Lee Ann Lee/ })).toBeInTheDocument();          // both identities shown side by side
    for (const field of ["First name", "Last name", "Date of birth", "FirstName", "LastName", "DateOfBirth"])
      expect(screen.queryByRole("group", { name: field })).not.toBeInTheDocument();                   // never offered as a choice
    expect(screen.getByRole("group", { name: /Phone/ })).toBeInTheDocument();                        // every other differing field is
    expect(screen.queryByText(/correct them on the patient's page/i)).not.toBeInTheDocument();
  });
});

describe("ALV-N027 slice 6 Part D (U-026, U-027): one table, and the same-person confirmation on its own line", () => {
  const several = () => preview({
    identityConflicts: ["first name"],
    conflicts: [
      { field: "Phone", survivorValue: "(555) 010-0001", sourceValue: "(555) 010-0002" },
      { field: "AddressLine1", survivorValue: "1 Main St", sourceValue: "9 Oak Ave" },
      { field: "State", survivorValue: "TX", sourceValue: "NM" },
    ],
    autoFills: [{ field: "Email", sourceValue: "anne@example.org" }, { field: "PostalCode", sourceValue: "78701" }],
  });

  it("boundary: shows no identity sentence when the name and date of birth are the same", async () => {
    current = preview({ source: brief({ id: "b", phone: "(555) 010-0002" }) });                       // same name and birth date
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /Compare records for Ann Lee and Anne Lee/ }));
    await screen.findByRole("heading", { name: /Merge Ann Lee into Ann Lee/ });
    expect(screen.queryByTestId("merge-identity-rule")).not.toBeInTheDocument();
  });

  it("keeps the red alert to the warning; the confirmation is an ordinary checkbox outside it", async () => {
    current = several();
    await openReview();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("These records may be different people. They differ in first name. Merging two people into one chart is hard to undo.");
    const box = screen.getByRole("checkbox", { name: /I confirm they are the same person despite these differences/ });
    expect(alert).not.toContainElement(box);
    expect(box.closest(".alv-fu-error")).toBeNull();
  });

  it("puts every row in one table: name and date of birth without a choice, a named group for each field that differs, filled fields marked, and no separate section", async () => {
    current = several();
    await openReview();
    const table = screen.getByRole("table", { name: /The two records side by side/ });
    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: /Fields that differ/ })).not.toBeInTheDocument();
    for (const fixed of [/^Name /, /^Date of birth /]) expect(within(within(table).getByRole("row", { name: fixed })).queryAllByRole("radio")).toHaveLength(0);
    for (const group of ["Phone", "Address line 1", "State"]) {
      const g = within(table).getByRole("group", { name: group });
      expect(within(g).getAllByRole("radio")).toHaveLength(2);
      expect(within(g).queryByRole("radio", { checked: true })).toBeNull();                         // D4: nothing chosen by default
    }
    const cells = (label: string) => within(within(table).getByRole("rowheader", { name: label }).closest("tr")!).getAllByRole("cell").map((c) => c.textContent);
    expect(cells("Email")).toEqual(["anne@example.org", "None Filled in with the retired record's value."]);   // filled, and marked
    expect(cells("Postal code")).toEqual(["78701", "None Filled in with the retired record's value."]);
    expect(cells("City")).toEqual(["Austin", "Austin"]);                                             // City and State split once State differs
    expect(screen.getByTestId("merge-choices-count")).toHaveTextContent("(3 still to answer)");
  });

  it("moves the answer with the arrow keys inside one field's group", async () => {
    current = several();
    await openReview();
    const phone = screen.getByRole("group", { name: "Phone" });
    await userEvent.click(within(phone).getByLabelText(/Take the retired record's/));
    await userEvent.keyboard("{ArrowRight}");
    expect(within(phone).getByLabelText(/Keep the kept record's/)).toBeChecked();
    expect(within(screen.getByRole("group", { name: "Address line 1" })).queryByRole("radio", { checked: true })).toBeNull();   // the next field is untouched
  });

  it("sends exactly the request the old layout sent for the same answers (the server, unchanged, therefore merges the same)", async () => {
    current = several();
    await openReview();
    await userEvent.click(within(screen.getByRole("group", { name: "Phone" })).getByLabelText(/Take the retired record's/));
    await userEvent.click(within(screen.getByRole("group", { name: "Address line 1" })).getByLabelText(/Keep the kept record's/));
    await userEvent.click(within(screen.getByRole("group", { name: "State" })).getByLabelText(/Take the retired record's/));
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    await userEvent.click(screen.getByLabelText(/I confirm they are the same person despite these differences/));
    await userEvent.click(screen.getByRole("button", { name: "Merge the records" }));
    await screen.findByRole("link", { name: "Open the record that carries on" });
    expect(posts().find((c) => c.url.endsWith("/api/patient-merges"))!.body).toEqual({
      sourcePatientId: "b", survivorPatientId: "a", reason: "Same person", sourceRowVersion: "VS", survivorRowVersion: "VV",
      fieldChoices: { Phone: "Source", AddressLine1: "Survivor", State: "Source" }, confirmed: true, confirmIdentityDifference: true,
    });
  });

  it("failure path: one unanswered row keeps the merge off and sends nothing, with the reason said", async () => {
    current = several();
    await openReview();
    await userEvent.click(within(screen.getByRole("group", { name: "Phone" })).getByLabelText(/Take the retired record's/));
    await userEvent.click(within(screen.getByRole("group", { name: "State" })).getByLabelText(/Keep the kept record's/));
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    await userEvent.click(screen.getByLabelText(/I confirm they are the same person despite these differences/));
    expect(screen.getByRole("button", { name: "Merge the records" })).toBeDisabled();
    expect(screen.getByText("Answer every field that differs.")).toBeInTheDocument();
    expect(screen.getByTestId("merge-choices-count")).toHaveTextContent("(1 still to answer)");
    expect(posts()).toHaveLength(0);
  });
});

describe("the duplicate list", () => {
  it("lists a pair with its reasons, the match and a review action, and has no accessibility violations", async () => {
    const { container } = renderPage();
    expect(await screen.findByText("Same last name and date of birth")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  // ALV-N027 slice 8 pre-change capture (gap 4, baseline review R04): both merge screens show the date of birth as stored (date-only, no zone).
  // The pair list's Date of birth cell and the review table's Date of birth row read "1985-03-09" for Ann and Anne. Slice 8 converts it to the practice format.
  it("shows the shared date of birth as stored in the pair list and in the review table (pre-change capture)", async () => {
    await openReview();
    const table = screen.getByRole("table", { name: /The two records side by side/ });
    const dob = within(within(table).getByRole("rowheader", { name: "Date of birth" }).closest("tr")!).getAllByRole("cell").map((c) => c.textContent);
    expect(dob).toEqual(["03/09/1985", "03/09/1985"]);   // ALV-N027 slice 8 step 3c: the practice format (MDY)
  });

  it("shows the pair's date of birth as stored in the list of possible duplicates (pre-change capture)", async () => {
    renderPage();
    const list = await screen.findByRole("table", { name: "Possible duplicate patient records" });
    const row = within(list).getByRole("button", { name: /Compare records for Ann Lee and Anne Lee/ }).closest("tr")!;
    expect(within(row).getByRole("cell", { name: "03/09/1985" })).toBeInTheDocument();
  });

  it("says so when there is nothing to review and shows the merge log with who and when", async () => {
    pairs = [];
    log = [{ mergeId: "m0", source: anne, survivor: ann, mergedByUserId: "u1", mergedByName: "admin-hana", mergedAtUtc: "2026-10-24T10:00:00Z", reason: "Front desk registered twice", rowsMoved: 5, recordsLeftBehind: 1 }];
    const { container } = renderPage();
    expect(await screen.findByText(/No possible duplicates found/)).toBeInTheDocument();
    const row = within(await screen.findByRole("table", { name: "Merges made" })).getAllByRole("row")[1];
    expect(within(row).getByText("Front desk registered twice")).toBeInTheDocument();
    expect(within(row).getByText("admin-hana")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("explains a failed load instead of showing an empty list", async () => {
    reply = (c) => (c.url.includes("/duplicates") ? err(500, "boom") : null);
    renderPage();
    expect(await screen.findByText("Could not load the duplicate review")).toBeInTheDocument();
  });
});

const logEntry = (over: Record<string, unknown> = {}) => ({ mergeId: "m0", source: anne, survivor: ann, mergedByUserId: "u1", mergedByName: "admin-hana", mergedAtUtc: "2026-10-24T10:00:00Z", reason: "Registered twice", rowsMoved: 5, recordsLeftBehind: 0, undoneAtUtc: null, undoneByName: null, canUndo: true, ...over });

describe("undoing a merge", () => {
  it("shows each merge as in force with an Undo action, or as undone with who and when and no action", async () => {
    pairs = [];
    log = [logEntry(), logEntry({ mergeId: "m1", canUndo: false, undoneAtUtc: "2026-10-25T09:00:00Z", undoneByName: "admin-lee" }), logEntry({ mergeId: "m2", canUndo: false })];
    renderPage();
    const table = await screen.findByRole("table", { name: "Merges made" });
    expect(within(table).getAllByText("In force")).toHaveLength(2);
    expect(within(table).getByText(/Undone .* by admin-lee/)).toBeInTheDocument();
    expect(within(table).getAllByRole("button", { name: "Undo the merge of Anne Lee into Ann Lee" })).toHaveLength(1);      // only the one that can be undone
  });

  it("reviews what goes back, keeps the undo off until a reason is written and it is confirmed, then sends the versions it showed and an Idempotency-Key", async () => {
    pairs = []; log = [logEntry()];
    const { container } = renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Undo the merge of Anne Lee into Ann Lee" }));
    expect(await screen.findByRole("heading", { name: "Undo the merge of Anne Lee into Ann Lee" })).toBeInTheDocument();
    expect(screen.getByText("5 rows move back to Anne Lee.")).toBeInTheDocument();
    expect(screen.getByText(/Put back on Ann Lee: Phone, Email/)).toBeInTheDocument();
    expect(screen.getByText(/Kept as they are now, because they were edited after the merge: City/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
    const undo = screen.getByRole("button", { name: "Undo the merge" });
    expect(undo).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Reason for the undo/), "They are different people");
    expect(undo).toBeDisabled();                                                                                     // not confirmed yet
    await userEvent.click(screen.getByLabelText(/I have reviewed what goes back/));
    expect(undo).toBeEnabled();
    await userEvent.click(undo);
    expect(await screen.findByText(/Undid the merge of Anne Lee into Ann Lee: 5 rows moved back, and Anne Lee is active again\./)).toBeInTheDocument();
    const post = posts().find((c) => c.url.endsWith("/api/patient-merges/m0/unmerge"))!;
    expect(post.body).toEqual({ reason: "They are different people", sourceRowVersion: "US", survivorRowVersion: "UV", confirmed: true });
    expect(post.headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{8,}$/i);
    expect(await screen.findByText(/Undone .* by admin-hana/)).toBeInTheDocument();                                  // the log reloads and says so
  });

  it("says what stops an undo and offers no way to go ahead", async () => {
    pairs = []; log = [logEntry()];
    undoPreview = { ...undoPreview, canUndo: false, blockers: [{ code: "newer_records", message: "2 DiagnosisLinks record(s) made after the merge depend on Diagnoses rows that would move back. Resolve or remove them first." }] };
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Undo the merge of Anne Lee into Ann Lee" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This merge cannot be undone yet.");
    await userEvent.type(screen.getByLabelText(/Reason for the undo/), "Different people");
    await userEvent.click(screen.getByLabelText(/I have reviewed what goes back/));
    expect(screen.getByRole("button", { name: "Undo the merge" })).toBeDisabled();
    expect(posts()).toHaveLength(0);
  });

  it("explains a merge that cannot be reviewed for an undo and goes back to the list", async () => {
    pairs = []; log = [logEntry()];
    reply = (c) => (c.url.endsWith("/unmerge-preview") ? err(409, "unmerge_unavailable") : null);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Undo the merge of Anne Lee into Ann Lee" }));
    expect(await screen.findByText("This merge cannot be reviewed for an undo")).toBeInTheDocument();
    expect(screen.getByText(/before merges kept a ledger/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to the list" }));
    expect(await screen.findByRole("heading", { name: "Merge log" })).toBeInTheDocument();
  });

  it("explains a refused undo, changes nothing and offers to reload the review", async () => {
    pairs = []; log = [logEntry()];
    reply = (c) => (c.method === "POST" && c.url.endsWith("/unmerge") ? err(409, "patient_changed") : null);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Undo the merge of Anne Lee into Ann Lee" }));
    await userEvent.type(await screen.findByLabelText(/Reason for the undo/), "Different people");
    await userEvent.click(screen.getByLabelText(/I have reviewed what goes back/));
    await userEvent.click(screen.getByRole("button", { name: "Undo the merge" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("changed after you reviewed it");
    const before = calls.filter((c) => c.url.endsWith("/unmerge-preview")).length;
    await userEvent.click(screen.getByRole("button", { name: "Reload the review" }));
    await vi.waitFor(() => expect(calls.filter((c) => c.url.endsWith("/unmerge-preview")).length).toBe(before + 1));
  });
});

describe("pairs dismissed as not a duplicate", () => {
  it("asks why, sends the pair and the reason, says the pair is no longer suggested and lists it with who and why", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" }));
    const why = screen.getByLabelText("Reason (required)");                                          // ALV-N025 (F-148): a visible label
    expect(why).toBeRequired();
    expect(why).toHaveAccessibleDescription(/Ann Lee and Anne Lee are different people/);        // the instruction names the pair
    await userEvent.type(why, "They are twins");
    await userEvent.click(screen.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ }));
    expect(await screen.findByRole("status")).toHaveTextContent("Ann Lee and Anne Lee are no longer suggested.");
    const post = posts().find((c) => c.url.endsWith("/api/patient-merges/dismissals"))!;
    expect(post.body).toEqual({ firstPatientId: "a", secondPatientId: "b", reason: "They are twins" });
    const table = await screen.findByRole("table", { name: "Pairs dismissed as not a duplicate" });
    expect(within(table).getByText("They are twins")).toBeInTheDocument();
    expect(within(table).getByText("admin-hana")).toBeInTheDocument();
    expect(screen.getByText(/No possible duplicates found/)).toBeInTheDocument();
  });

  it("will not dismiss without a reason, and cancelling changes nothing", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" }));
    await userEvent.click(screen.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Write why these are different people");
    expect(posts()).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" })).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("suggests a dismissed pair again on request", async () => {
    pairs = [];
    dismissals = [{ id: "d9", first: ann, second: anne, reason: "Twins", dismissedByUserId: "u1", dismissedByName: "admin-hana", dismissedAtUtc: "2026-10-25T12:00:00Z", replayed: false }];
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Suggest Ann Lee and Anne Lee again" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Ann Lee and Anne Lee are suggested again.");
    expect(posts().some((c) => c.url.endsWith("/api/patient-merges/dismissals/d9/restore"))).toBe(true);
    expect(await screen.findByRole("button", { name: "Compare records for Ann Lee and Anne Lee" })).toBeInTheDocument();
  });

  it("explains a refused dismissal and keeps the pair on the list", async () => {
    reply = (c) => (c.method === "POST" && c.url.endsWith("/api/patient-merges/dismissals") ? err(409, "already_merged") : null);
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" }));
    await userEvent.type(screen.getByLabelText("Reason (required)"), "Twins");
    await userEvent.click(screen.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already been merged");
    expect(screen.getByRole("button", { name: "Compare records for Ann Lee and Anne Lee" })).toBeInTheDocument();
  });
});

describe("the review and the merge", () => {
  it("shows the records side by side and keeps the merge button off until every field is answered, the reason is written and the merge is confirmed", async () => {
    await openReview();
    const merge = screen.getByRole("button", { name: "Merge the records" });
    expect(merge).toBeDisabled();
    expect(screen.getByText(/5 rows move/)).toBeInTheDocument();
    expect(screen.getByText(/Filled in from the retired record.*Email/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Take the retired record's: \(555\) 010-0002/));
    expect(merge).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    expect(merge).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    expect(merge).toBeEnabled();
  });

  it("sends the answers, the reason, the versions it showed and an Idempotency-Key, then says what happened and links to the record that carries on", async () => {
    await openReview();
    await userEvent.click(screen.getByLabelText(/Take the retired record's/));
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    await userEvent.click(screen.getByRole("button", { name: "Merge the records" }));
    const status = (await screen.findAllByRole("status")).find((s) => s.textContent?.includes("Merged Anne Lee"))!;
    expect(status).toHaveTextContent("Merged Anne Lee into Ann Lee. 5 rows moved");
    expect(within(status).getByRole("link", { name: "Open the record that carries on" })).toHaveAttribute("href", "/patients/a");
    const post = posts().find((c) => c.url.endsWith("/api/patient-merges"))!;
    expect(post.body).toEqual({ sourcePatientId: "b", survivorPatientId: "a", reason: "Same person", sourceRowVersion: "VS", survivorRowVersion: "VV", fieldChoices: { Phone: "Source" }, confirmed: true, confirmIdentityDifference: false });
    expect(post.headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{8,}$/i);
  });

  it.each([
    ["an unanswered field", { answer: false, reason: true, confirm: true }],
    ["no reason", { answer: true, reason: false, confirm: true }],
    ["no confirmation", { answer: true, reason: true, confirm: false }],
  ])("keeps the merge button off for %s even when everything else is done", async (_name, done) => {
    await openReview();
    if (done.answer) await userEvent.click(screen.getByLabelText(/Take the retired record's/));
    if (done.reason) await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    if (done.confirm) await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    expect(screen.getByRole("button", { name: "Merge the records" })).toBeDisabled();
    expect(posts()).toHaveLength(0);
  });

  it("warns when the records look like different people and keeps the merge off until that is confirmed on purpose, then says so to the server", async () => {
    current = preview({ identityConflicts: ["date of birth", "last name"] });
    await openReview();
    expect(screen.getByRole("alert")).toHaveTextContent("These records may be different people. They differ in date of birth and last name");
    await userEvent.click(screen.getByLabelText(/Take the retired record's/));
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    const merge = screen.getByRole("button", { name: "Merge the records" });
    expect(merge).toBeDisabled();                                                                   // everything else is done: only the identity confirmation is missing
    expect(screen.getByText("Confirm that these are the same person.")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/I confirm they are the same person despite these differences/));
    expect(merge).toBeEnabled();
    await userEvent.click(merge);
    await screen.findByRole("link", { name: "Open the record that carries on" });
    expect(posts().find((c) => c.url.endsWith("/api/patient-merges"))!.body).toMatchObject({ confirmed: true, confirmIdentityDifference: true });
  });

  it("shows no identity warning for a genuine duplicate", async () => {
    await openReview();
    expect(screen.queryByText(/may be different people/)).not.toBeInTheDocument();
  });

  it("can swap which record is kept", async () => {
    await openReview();
    current = preview({ source: ann, survivor: anne });
    await userEvent.click(screen.getByRole("button", { name: "Keep the other record instead" }));
    await screen.findByRole("heading", { name: /Merge Ann Lee into Anne Lee/ });
    expect(calls.some((c) => c.url.includes("sourceId=a") && c.url.includes("survivorId=b"))).toBe(true);
  });

  it("shows what stops a merge and offers no way to go ahead", async () => {
    current = preview({ canMerge: false, blockers: [{ code: "shared_record", message: "A SafetyAlerts record that must stay with the retired patient is linked to a ClinicalRecordItems record that would move. Resolve it before merging." }] });
    await openReview();
    expect(screen.getByRole("alert")).toHaveTextContent("This merge cannot go ahead yet.");
    await userEvent.click(screen.getByLabelText(/Take the retired record's/));
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    expect(screen.getByRole("button", { name: "Merge the records" })).toBeDisabled();
    expect(posts()).toHaveLength(0);
  });

  it("explains a record that changed meanwhile, merges nothing, and reloads the review on request", async () => {
    reply = (c) => (c.method === "POST" && c.url.endsWith("/api/patient-merges") ? err(409, "patient_changed") : null);
    await openReview();
    await userEvent.click(screen.getByLabelText(/Keep the kept record's/));
    await userEvent.type(screen.getByLabelText(/Reason for the merge/), "Same person");
    await userEvent.click(screen.getByLabelText(/I have compared the two records/));
    await userEvent.click(screen.getByRole("button", { name: "Merge the records" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("changed after you reviewed it");
    const before = calls.filter((c) => c.url.includes("/preview")).length;
    await userEvent.click(screen.getByRole("button", { name: "Reload the review" }));
    await waitFor(() => expect(calls.filter((c) => c.url.includes("/preview")).length).toBe(before + 1));
    expect(screen.queryByText(/changed after you reviewed it/)).not.toBeInTheDocument();
  });

  it("goes back to the list without changing anything", async () => {
    await openReview();
    await userEvent.click(screen.getByRole("button", { name: "Back to the list" }));
    expect(await screen.findByRole("heading", { name: "Possible duplicates" })).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });
});

// ALV-N027 S3-11 (A4 F5 part 12): U-025 wording (owner 2026-11-30) and row 16, marking a pair as not duplicates in a modal dialog.
describe("U-025: the pair actions say what they do", () => {
  it("offers a neutral Compare records… and Mark as not duplicates, named after the pair, with a hint that nothing merges until confirmed", async () => {
    renderPage();
    const compare = await screen.findByRole("button", { name: "Compare records for Ann Lee and Anne Lee" });
    expect(compare).toHaveTextContent("Compare records…");
    expect(screen.getByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" })).toHaveTextContent("Mark as not duplicates");
    expect(screen.getByText("Compare a pair to decide whether to merge the records. Nothing is merged until you review and confirm.")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });
});

describe("row 16: marking a pair as not duplicates in a dialog", () => {
  const dialog = () => screen.getByRole("dialog", { name: "Mark Ann Lee and Anne Lee as not duplicates?" });
  async function openDismiss() {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" }));
    return within(dialog());
  }

  it("is a modal dialog; a typed reason makes Escape and Cancel ask, Keep editing keeps it, and discarding sends nothing", async () => {
    const d = await openDismiss();
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    await userEvent.type(d.getByLabelText("Reason (required)"), "Different parents");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(d.getByLabelText("Reason (required)")).toHaveValue("Different parents");
    await userEvent.click(d.getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts()).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" })).toBeInTheDocument();
  });

  it("the required reason and a server refusal are each said once, inside the dialog, and focused", async () => {
    reply = (c) => (c.method === "POST" && c.url.endsWith("/api/patient-merges/dismissals") ? err(409, "already_merged") : null);
    const d = await openDismiss();
    await userEvent.click(d.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ }));
    expect(await d.findByRole("alert")).toHaveTextContent("Write why these are different people");
    await waitFor(() => expect(d.getByLabelText("Reason (required)")).toHaveFocus());               // the field to fix
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(posts()).toHaveLength(0);
    await userEvent.type(d.getByLabelText("Reason (required)"), "Twins");
    await userEvent.click(d.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ }));
    await waitFor(() => expect(d.getByRole("alert")).toHaveTextContent("already been merged"));
    await waitFor(() => expect(d.getByRole("alert")).toHaveFocus());
    expect(screen.getAllByRole("alert")).toHaveLength(1);                                           // the page stays quiet
    expect(dialog()).toBeInTheDocument();
  });

  it("busy: while the call runs the dialog cannot be closed or confirmed again; after success it closes, the notice shows and focus is on the Possible duplicates heading", async () => {
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST" && String(url).endsWith("/api/patient-merges/dismissals")) await gate;
      return inner(url, init);
    }));
    const d = await openDismiss();
    await userEvent.type(d.getByLabelText("Reason (required)"), "Twins");
    await userEvent.click(d.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ }));
    await waitFor(() => expect(d.getByRole("button", { name: /Confirm:/ })).toHaveAttribute("aria-busy", "true"));
    expect(d.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeInTheDocument();
    open();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts().filter((c) => c.url.endsWith("/api/patient-merges/dismissals"))).toHaveLength(1);
    expect(await screen.findByText("Ann Lee and Anne Lee are no longer suggested.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: /^Possible duplicates/ })).toHaveFocus());
  });

  // ALV-N027 F5 row 16 focus correction (owner 2026-11-30): the heading is focused after the row is gone, only after a successful dismissal
  const markOther = "Mark Cal Moe and Cora Moe as not duplicates";
  const confirmAs = (d: ReturnType<typeof within>) => d.getByRole("button", { name: /Confirm: Ann Lee and Anne Lee are not duplicates/ });

  it("focus correction: a successful dismissal removes the row and focuses the Possible duplicates heading, also when other pairs remain", async () => {
    const other = { ...pair, first: brief({ id: "c", firstName: "Cal", lastName: "Moe" }), second: brief({ id: "d", firstName: "Cora", lastName: "Moe" }), suggestedSurvivorId: "c" };
    pairs = [pair, other];
    reply = (c) => {
      if (c.method !== "POST" || !c.url.endsWith("/api/patient-merges/dismissals")) return null;
      dismissals = [{ id: "d1", first: ann, second: anne, reason: "Twins", dismissedByUserId: "u1", dismissedByName: "admin-hana", dismissedAtUtc: "2026-10-25T12:00:00Z", replayed: false }];
      pairs = [other];
      return json(dismissals[0]);
    };
    const d = await openDismiss();
    await userEvent.type(d.getByLabelText("Reason (required)"), "Twins");
    await userEvent.click(confirmAs(d));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: markOther })).toBeInTheDocument();                  // the other pair remains
    await waitFor(() => expect(screen.getByRole("heading", { name: /^Possible duplicates/ })).toHaveFocus());
    expect(screen.getByRole("heading", { name: /^Possible duplicates/ })).toHaveAttribute("tabindex", "-1"); // focusable, not in the Tab order
  });

  it("focus correction: Cancel and Escape return focus to the row action, not the heading", async () => {
    const opener = () => screen.getByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" });
    await openDismiss();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(opener()).toHaveFocus());
    await userEvent.click(opener());
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(opener()).toHaveFocus());
    expect(posts()).toHaveLength(0);
  });

  it("focus correction: a failed dismissal keeps the dialog open with focus inside it, and the heading is not focused", async () => {
    reply = (c) => (c.method === "POST" && c.url.endsWith("/api/patient-merges/dismissals") ? err(503, "unavailable") : null);
    const d = await openDismiss();
    await userEvent.type(d.getByLabelText("Reason (required)"), "Twins");
    await userEvent.click(confirmAs(d));
    await d.findByRole("alert");
    await waitFor(() => expect(dialog().contains(document.activeElement)).toBe(true));
    expect(screen.getByRole("heading", { name: /^Possible duplicates/ })).not.toHaveFocus();
  });

  it("focus correction: after the heading has had focus once, later re-renders do not take focus back", async () => {
    const d = await openDismiss();
    await userEvent.type(d.getByLabelText("Reason (required)"), "Twins");
    await userEvent.click(confirmAs(d));
    const heading = () => screen.getByRole("heading", { name: /^Possible duplicates/ });
    await waitFor(() => expect(heading()).toHaveFocus());
    const again = await screen.findByRole("button", { name: "Suggest Ann Lee and Anne Lee again" });
    again.focus();
    await userEvent.click(again);                                                                   // notice, reload and a re-render
    expect(await screen.findByText("Ann Lee and Anne Lee are suggested again.")).toBeInTheDocument();
    await screen.findByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" });
    expect(heading()).not.toHaveFocus();
  });

  it("each opening starts clean: no message or reason from an earlier attempt", async () => {
    const d = await openDismiss();
    await userEvent.click(d.getByRole("button", { name: /Confirm:/ }));
    await d.findByRole("alert");
    await userEvent.click(d.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Mark Ann Lee and Anne Lee as not duplicates" }));
    expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("");
  });
});
