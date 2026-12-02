import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import type { PatientDetail } from "../../services/patientsApi";
import type { BillingAccount, BillingEntry, BillingEntryStanding, GuarantorSummary, PayerChoices, PaymentMethod, Responsibility } from "../../services/billingApi";
import { openBillingSection, renderBillingPanel } from "../../test/billingRoutes";
import { BillingPanel } from "./BillingPanel";

/**
 * ALV-007-C01: the billing screen's ledger features against a scripted API. The rules (allocation caps, reversal rules, responsibility, method configuration) are proven by the backend tests and the real-backend
 * walkthrough; what is proven here is the UI's behaviour for each outcome: what each entry stands for shown beside it, reversal and apply flows that name gaps before sending and keep what was typed, allocations
 * sent as chosen and refused beside their charge, a payment under a configured method and as paid by the responsible party, responsibility and payment-method changes, and secondary panels that disappear quietly
 * (never an alert, never a guess) when they cannot be read.
 */
const P = "aaaaaaaa-0000-0000-0000-000000000001";
const patient = { id: P, guarantor: { id: "g1", displayName: "Gus Guarantor", isActive: true } } as PatientDetail;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const entry = (over: Partial<BillingEntry>): BillingEntry => ({
  entryNumber: 1, kind: "Charge", amount: 100, balanceAfter: 100, planItemId: "i1", procedureCode: "PERIO-1", procedureDescription: "Periodontal maintenance", paymentMethod: null, reason: null,
  recordedAtUtc: "2030-01-01T10:00:00Z", recordedByName: "Beth Billing", ...over,
});
const standing = (n: number, over: Partial<BillingEntryStanding> = {}): BillingEntryStanding => ({
  entryNumber: n, isReversed: false, reversedByEntryNumber: null, paidAmount: null, openAmount: null, appliedAmount: null, unappliedAmount: null, ...over,
});

/** Two charges (100 and 70) and a payment of 60 that has not been applied to either: balance 110. */
const unapplied = (): BillingAccount => ({
  patientId: P, hasAccount: true, balanceOwed: 110, currency: "USD", rowVersion: "v1", unappliedTotal: 60, openChargeTotal: 170,
  entries: [
    entry({ entryNumber: 1 }),
    entry({ entryNumber: 2, procedureCode: "SCALE-1", procedureDescription: "Scaling", amount: 70, balanceAfter: 170, planItemId: "i2" }),
    entry({ entryNumber: 3, kind: "Payment", amount: -60, balanceAfter: 110, planItemId: null, procedureCode: null, procedureDescription: null, paymentMethod: "Cash", paymentMethodName: "Cash" }),
  ],
  standing: [standing(1, { paidAmount: 0, openAmount: 100 }), standing(2, { paidAmount: 0, openAmount: 70 }), standing(3, { appliedAmount: 0, unappliedAmount: 60 })],
  allocations: [],
});

/** A charge of 100, a payment of 50 that was applied to it and then reversed (entry 3): balance 100, the payment shown as reversed. */
const reversed = (): BillingAccount => ({
  patientId: P, hasAccount: true, balanceOwed: 100, currency: "USD", rowVersion: "v9", unappliedTotal: 0, openChargeTotal: 100,
  entries: [
    entry({ entryNumber: 1 }),
    entry({ entryNumber: 2, kind: "Payment", amount: -50, balanceAfter: 50, planItemId: null, procedureCode: null, procedureDescription: null, paymentMethod: "Cash", paymentMethodName: "Cash" }),
    entry({ entryNumber: 3, kind: "Reversal", amount: 50, balanceAfter: 100, planItemId: null, procedureCode: null, procedureDescription: null, reason: "Paid on the wrong account", reversesEntryNumber: 2 }),
  ],
  standing: [standing(1, { paidAmount: 0, openAmount: 100 }), standing(2, { isReversed: true, reversedByEntryNumber: 3, appliedAmount: 50, unappliedAmount: 0 }), standing(3)],
  allocations: [{ allocationNumber: 1, paymentEntryNumber: 2, chargeEntryNumber: 1, amount: 50, released: true, allocatedAtUtc: "2030-01-01T10:00:00Z", allocatedByName: "Beth Billing" }],
});

const selfResponsible = (): Responsibility => ({ patientId: P, responsiblePatientId: P, responsibleName: "Ann Alder", isSelf: true, source: "Self", effectiveFrom: null, rowVersion: "v1", history: [] });
const guarantorResponsible = (): Responsibility => ({
  patientId: P, responsiblePatientId: "g1", responsibleName: "Gus Guarantor", isSelf: false, source: "Recorded", effectiveFrom: "2030-01-01", rowVersion: "v1",
  history: [{ sequence: 1, responsiblePatientId: "g1", responsibleName: "Gus Guarantor", isSelf: false, effectiveFrom: "2030-01-01", reason: "Gus pays for Ann", setAtUtc: "2030-01-01T10:00:00Z", setByName: "Beth Billing" }],
});
const builtIns = (): PaymentMethod[] => ["Card", "Cash", "Check", "Other"].map((n) => ({ id: `m-${n}`, name: n, kind: n, isBuiltIn: true, isActive: true, rowVersion: "mv" }));
const patientOnly = (): PayerChoices => ({ patientId: P, defaultPayerId: P, payers: [{ patientId: P, name: "Ann Alder", relationship: "the patient" }] });
const withGuarantor = (defaultPayerId = "g1"): PayerChoices => ({ patientId: P, defaultPayerId, payers: [...patientOnly().payers, { patientId: "g1", name: "Gus Guarantor", relationship: "registered guarantor" }, { patientId: "h1", name: "Hal Alder", relationship: "household member (spouse)" }] });
const venmo = (over: Partial<PaymentMethod> = {}): PaymentMethod => ({ id: "m-venmo", name: "Venmo", kind: "Other", isBuiltIn: false, isActive: true, rowVersion: "vv1", ...over });

interface Call { url: string; method: string; body: Record<string, unknown> | null }
type Handler = (body: Record<string, unknown> | null) => Response;
interface Api {
  account: BillingAccount;
  responsibility: Responsibility | null;
  summary: GuarantorSummary | null;
  methods: PaymentMethod[] | null;
  /** ALV-N024 (PD-18): the server's payer read. */
  payers: PayerChoices | null;
  calls: Call[];
  post: Record<string, Handler>;
}

function stubApi(over: Partial<Api> = {}): Api {
  const api: Api = { account: unapplied(), responsibility: selfResponsible(), summary: null, methods: builtIns(), payers: patientOnly(), calls: [], post: {}, ...over };
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : null;
    api.calls.push({ url: u, method, body });
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (method === "POST") {
      for (const [fragment, handler] of Object.entries(api.post)) if (u.includes(fragment)) return Promise.resolve(handler(body));
      return Promise.resolve(json(api.account));
    }
    if (u.includes("/billable-procedures")) return Promise.resolve(json([]));
    if (u.includes("/billing/responsibility")) return Promise.resolve(api.responsibility ? json(api.responsibility) : json({ error: "server_error", message: "boom" }, 500));
    if (u.includes("/billing/guarantor-summary")) return Promise.resolve(api.summary ? json(api.summary) : json({ error: "server_error", message: "boom" }, 500));
    if (u.includes("/api/billing/payment-methods")) return Promise.resolve(api.methods ? json(api.methods) : json({ error: "server_error", message: "boom" }, 500));
    if (u.includes("/billing/payers")) return Promise.resolve(api.payers ? json(api.payers) : json({ error: "server_error", message: "boom" }, 500));
    return Promise.resolve(json(api.account));
  }));
  return api;
}

const posts = (api: Api, fragment?: string) => api.calls.filter((c) => c.method === "POST" && !c.url.includes("csrf") && (!fragment || c.url.includes(fragment)));
const openPanel = async (canWrite: boolean) => {
  renderBillingPanel(<BillingPanel patient={patient} canWrite={canWrite} />, { patientId: P });       // ALV-N027 slice 4: the Account sub-tab
  await screen.findByRole("heading", { name: "Account history" });
};
/** ALV-N027 S3-11 (A4 F2i): the payment, adjustment and responsibility forms open from a button in a side panel. */
const OPENER: Record<string, string> = { "Record a payment": "Record a payment", "Record an adjustment": "Record an adjustment", "Record who is responsible": "Change responsibility" };
async function openForm(form: string) {
  if (screen.queryByRole("form", { name: form })) return;
  await userEvent.setup().click(screen.getByRole("button", { name: OPENER[form] }));
  await screen.findByRole("form", { name: form });
}
const status = () => screen.getByRole("status");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("reading the ledger", () => {
  it("shows what each entry stands for beside it: paid and open on a charge, applied and unapplied on a payment, and reversed with the entry that undid it", async () => {
    stubApi({ account: reversed() });
    await openPanel(false);
    const rows = within(screen.getByRole("table", { name: "Account history" })).getAllByRole("row");
    expect(within(rows[1]).getByText(/Paid \$0\.00, open \$100\.00/)).toBeInTheDocument();
    expect(within(rows[2]).getByText(/Reversed by entry 3/)).toBeInTheDocument();
    expect(within(rows[3]).getByText(/Reverses entry 2/)).toBeInTheDocument();
    expect(within(rows[3]).getByText(/Paid on the wrong account/)).toBeInTheDocument();
    expect(screen.getByText(/Still to pay on charges: \$100\.00\. Payments not yet applied to a charge: \$0\.00\./)).toBeInTheDocument();
  });

  it("shows an unapplied payment's amounts and offers a reader no way to change anything", async () => {
    stubApi({ summary: { guarantorPatientId: P, guarantorName: "Ann Alder", currency: "USD", totalOwed: 110, accounts: [{ patientId: P, patientName: "Ann Alder", isGuarantor: true, balanceOwed: 110, openChargeTotal: 170, unappliedTotal: 60 }] } });
    await openPanel(false);
    expect(screen.getByText(/Applied \$0\.00, unapplied \$60\.00/)).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reverse|Apply|Record|Add method|Stop using/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Payment methods")).not.toBeInTheDocument();
    expect(screen.queryByText(/Accounts this patient is responsible for/)).not.toBeInTheDocument();     // only their own account: nothing beyond it to show
  });

  it("says who is responsible and where that comes from, with the history, and lists the accounts a guarantor answers for", async () => {
    stubApi({
      responsibility: guarantorResponsible(),
      summary: { guarantorPatientId: P, guarantorName: "Ann Alder", currency: "USD", totalOwed: 210, accounts: [
        { patientId: P, patientName: "Ann Alder", isGuarantor: true, balanceOwed: 110, openChargeTotal: 170, unappliedTotal: 60 },
        { patientId: "d1", patientName: "Dan Alder", isGuarantor: false, balanceOwed: 100, openChargeTotal: 100, unappliedTotal: 0 }] },
    });
    await openPanel(false);
    expect(screen.getByText(/Gus Guarantor/, { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/recorded on this account/)).toBeInTheDocument();                              // ALV-N024 (F-198): no role named beside a table that names people
    expect(within(screen.getByRole("table", { name: "Who has been responsible" })).getByText("Gus pays for Ann")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Accounts this patient is responsible for" });
    expect(within(table).getByText("Dan Alder")).toBeInTheDocument();
    expect(within(table).getByText("Ann Alder (this patient)")).toBeInTheDocument();
    expect(within(table).getByText("$210.00")).toBeInTheDocument();
  });

  it("leaves the responsibility, summary and method panels out without any alert when they cannot be read, and still offers the four built-in methods", async () => {
    const user = userEvent.setup();
    stubApi({ responsibility: null, summary: null, methods: null });
    await openPanel(true);
    expect(screen.queryByText("Who is responsible for this account")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment methods")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await openForm("Record a payment");                                                    // A4 F2i
    const select = within(screen.getByRole("form", { name: "Record a payment" })).getByLabelText("How it was received");
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Choose a method", "Cash", "Check", "Card", "Other"]);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    expect(screen.getByRole("form", { name: "Reverse entry 3" })).toBeInTheDocument();
  });
});

describe("reversing an entry", () => {
  it("offers a reversal for an entry that can be reversed and none for a reversal or an entry already reversed", async () => {
    stubApi({ account: reversed() });
    await openPanel(true);
    expect(screen.getByRole("button", { name: "Reverse entry 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reverse entry 2" })).not.toBeInTheDocument();      // already reversed
    expect(screen.queryByRole("button", { name: "Reverse entry 3" })).not.toBeInTheDocument();      // a reversal
  });

  it("needs a reason before anything is sent, then sends the entry, the reason, the account version and a key, and shows the new balance", async () => {
    const user = userEvent.setup();
    const api = stubApi({ account: unapplied() });
    api.post["/reversals"] = () => json({ ...reversed(), balanceOwed: 170 });
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    const form = within(screen.getByRole("form", { name: "Reverse entry 3" }));
    await user.click(form.getByRole("button", { name: "Reverse entry" }));
    expect(await screen.findByText("A reversal needs a reason, so the history explains it.")).toBeInTheDocument();
    expect(posts(api)).toHaveLength(0);

    await user.type(form.getByLabelText("Why is it being reversed?"), "Paid on the wrong account");
    await user.click(form.getByRole("button", { name: "Reverse entry" }));
    const [post] = posts(api, "/reversals");
    expect(post.body).toMatchObject({ entryNumber: 3, reason: "Paid on the wrong account", rowVersion: "v1" });
    expect(typeof post.body?.idempotencyKey).toBe("string");
    expect(await screen.findByText("Balance owed: $170.00")).toBeInTheDocument();
    expect(status()).toHaveTextContent("Payment 3 reversed. Balance owed is now $170.00.");
    expect(screen.queryByRole("form", { name: "Reverse entry 3" })).not.toBeInTheDocument();
  });

  it("marks the entry a change recorded as Just saved (ALV-N027 A4 D-10)", async () => {
    const user = userEvent.setup();
    const api = stubApi({ account: unapplied() });
    const after = unapplied();
    api.post["/reversals"] = () => json({ ...after, balanceOwed: 170, entries: [...after.entries, entry({ entryNumber: 4, kind: "Reversal", amount: 60, balanceAfter: 170, planItemId: null, procedureCode: null, procedureDescription: null, reason: "Paid on the wrong account", reversesEntryNumber: 3 })] });
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    const form = within(screen.getByRole("form", { name: "Reverse entry 3" }));
    await user.type(form.getByLabelText("Why is it being reversed?"), "Paid on the wrong account");
    await user.click(form.getByRole("button", { name: "Reverse entry" }));
    const table = within(await screen.findByRole("table", { name: "Account history" }));
    await screen.findByText("Balance owed: $170.00");
    const marked = table.getAllByText("Just saved");
    expect(marked).toHaveLength(1);
    expect(marked[0].closest("tr")).toHaveAttribute("id", "alv-saved-row-4");                             // the new reversal, not an older entry
  });

  it("shows why a charge that still has payments cannot be reversed, keeps the reason typed and retries under the same key", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/reversals"] = () => json({ error: "charge_has_payments", message: "Charge 1 has payments applied to it. Reverse those payments first, then reverse the charge.", fieldErrors: {} }, 409);
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 1" }));
    const form = within(screen.getByRole("form", { name: "Reverse entry 1" }));
    await user.type(form.getByLabelText("Why is it being reversed?"), "Billed in error");
    await user.click(form.getByRole("button", { name: "Reverse entry" }));
    expect(await screen.findByText(/Not recorded: Charge 1 has payments applied to it/)).toBeInTheDocument();
    expect(form.getByLabelText("Why is it being reversed?")).toHaveValue("Billed in error");
    await user.click(form.getByRole("button", { name: "Reverse entry" }));
    const [first, second] = posts(api, "/reversals");
    expect(second.body?.idempotencyKey).toBe(first.body?.idempotencyKey);
  });

  it("a stale account shows the conflict banner and says nothing was recorded", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/reversals"] = () => json({ error: "concurrency_conflict", message: "stale" }, 409);
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    await user.type(screen.getByLabelText("Why is it being reversed?"), "Wrong account");
    await user.click(screen.getByRole("button", { name: "Reverse entry" }));
    expect(await screen.findByText(/Not recorded: someone else changed this account/)).toBeInTheDocument();
    expect(screen.getByText("Someone else changed this while you were editing")).toBeInTheDocument();
  });

  // ALV-N027 S3-11 (A4 F5, row 138; owner 2026-11-29): reversing is a modal dialog
  const reverseDialog = () => screen.getByRole("dialog", { name: /^Reverse payment 3 / });

  it("is a modal dialog naming the entry; a typed reason makes Escape ask, and Keep editing keeps it", async () => {
    const user = userEvent.setup();
    stubApi();
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    expect(reverseDialog()).toHaveAttribute("aria-modal", "true");
    await user.type(within(reverseDialog()).getByLabelText("Why is it being reversed?"), "Wrong account");
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Discard unsaved changes?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(within(reverseDialog()).getByLabelText("Why is it being reversed?")).toHaveValue("Wrong account");
  });

  it("keeps a conflict inside the dialog (once, with Reload); Reload refreshes the account and keeps the reason; the retry uses the new version, then focus is on the ledger heading", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    let stale = true;
    api.post["/reversals"] = () => (stale ? json({ error: "concurrency_conflict", message: "stale" }, 409) : json({ ...reversed(), balanceOwed: 170, rowVersion: "v3" }));
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    const dialog = within(reverseDialog());
    await user.type(dialog.getByLabelText("Why is it being reversed?"), "Wrong account");
    await user.click(dialog.getByRole("button", { name: "Reverse entry" }));
    expect(await dialog.findByText(/Not recorded: someone else changed this account/)).toBeInTheDocument();
    expect(dialog.getByText("Someone else changed this while you were editing")).toBeInTheDocument();
    expect(screen.getAllByText("Someone else changed this while you were editing")).toHaveLength(1);     // no copy on the page
    expect(reverseDialog()).toContainElement(document.activeElement as HTMLElement);                       // focus stays inside, on the problem

    api.account = { ...unapplied(), rowVersion: "v2" };                                                    // what the server holds now
    const before = api.calls.length;
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await screen.findByText("Balance owed: $110.00");
    expect(api.calls.length).toBeGreaterThan(before);                                                      // the account was read again
    expect(reverseDialog()).toBeInTheDocument();                                                           // not remounted, not closed
    expect(dialog.getByLabelText("Why is it being reversed?")).toHaveValue("Wrong account");
    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();

    stale = false;
    await user.click(dialog.getByRole("button", { name: "Reverse entry" }));
    expect(await screen.findByText("Payment 3 reversed. Balance owed is now $170.00.")).toBeInTheDocument();
    expect(posts(api, "/reversals").at(-1)?.body).toMatchObject({ entryNumber: 3, reason: "Wrong account", rowVersion: "v2" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole("heading", { name: "Account history" })).toHaveFocus());
  });

  it("shows Saving… while the reversal is sent; it cannot be sent twice or closed meanwhile, and the reason is kept", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    let release: (r: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    api.post["/reversals"] = () => pending as unknown as Response;
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));
    const dialog = within(reverseDialog());
    await user.type(dialog.getByLabelText("Why is it being reversed?"), "Wrong account");
    await user.click(dialog.getByRole("button", { name: "Reverse entry" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Reverse entry" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(reverseDialog()).toBeInTheDocument();
    expect(dialog.getByLabelText("Why is it being reversed?")).toHaveValue("Wrong account");
    expect(posts(api, "/reversals")).toHaveLength(1);
    release(json({ ...reversed(), balanceOwed: 170 }));
    expect(await screen.findByText("Payment 3 reversed. Balance owed is now $170.00.")).toBeInTheDocument();
  });
});

describe("applying what a payment still holds", () => {
  it("is offered only for a payment with something unapplied, and by default sends no charges so the oldest are paid first", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/payments/apply"] = () => json({ ...unapplied(), unappliedTotal: 0 });
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Apply payment 3" }));
    expect(screen.getByRole("dialog", { name: "Apply payment 3" })).toHaveAttribute("aria-modal", "true");    // A4 F2i (row 134): a side panel
    await user.click(within(screen.getByRole("form", { name: "Apply payment 3" })).getByRole("button", { name: "Apply payment" }));
    const [post] = posts(api, "/payments/apply");
    expect(post.body).toMatchObject({ paymentEntryNumber: 3, rowVersion: "v1" });
    expect(post.body).not.toHaveProperty("allocations");
    expect(await screen.findByText(/Payment 3 applied\. \$0\.00 of payments is still unapplied\./)).toBeInTheDocument();
  });

  it("sends the charges that were chosen and shows a refusal beside the charge it is about", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/payments/apply"] = () => json({ error: "validation_failed", message: "Some entries need attention.", fieldErrors: { "allocations[0]": "Charge 2 has only 70.00 USD left to pay." } }, 400);
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Apply payment 3" }));
    const form = within(screen.getByRole("form", { name: "Apply payment 3" }));
    await user.click(form.getByLabelText("Choose which charges to pay"));
    await user.type(form.getByLabelText("Apply to charge 2 (US dollars)"), "80");
    await user.click(form.getByRole("button", { name: "Apply payment" }));
    expect(posts(api, "/payments/apply")[0].body).toMatchObject({ paymentEntryNumber: 3, allocations: [{ chargeEntryNumber: 2, amount: 80 }] });
    expect(await screen.findByText("Charge 2 has only 70.00 USD left to pay.")).toBeInTheDocument();
    expect(form.getByLabelText("Apply to charge 2 (US dollars)")).toHaveValue("80");                         // what was typed is kept
  });

  it("is not offered for a payment that is fully applied", async () => {
    stubApi({ account: { ...unapplied(), standing: unapplied().standing!.map((s) => (s.entryNumber === 3 ? { ...s, appliedAmount: 60, unappliedAmount: 0 } : s)) } });
    await openPanel(true);
    expect(screen.queryByRole("button", { name: "Apply payment 3" })).not.toBeInTheDocument();
  });
});

describe("taking a payment with the practice's methods, charges and payer", () => {
  it("offers the configured methods, sends the chosen charges and who paid, and refuses to send a choice that names no charge", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: [...builtIns(), venmo()], responsibility: guarantorResponsible(), payers: withGuarantor() });
    api.post["/billing/payments"] = () => json(unapplied());
    await openPanel(true);
    await openForm("Record a payment");                                                    // A4 F2i
    const form = within(screen.getByRole("form", { name: "Record a payment" }));
    expect(within(form.getByLabelText("How it was received")).getAllByRole("option").map((o) => o.textContent)).toContain("Venmo");
    // ALV-N024 (PD-18, F-205): the server's list - patient, guarantor, household - and the responsible party chosen to start with
    expect(within(form.getByLabelText("Who paid")).getAllByRole("option").map((o) => o.textContent)).toEqual(["Ann Alder (the patient)", "Gus Guarantor (registered guarantor)", "Hal Alder (household member (spouse))"]);
    expect(form.getByLabelText("Who paid")).toHaveValue("g1");

    await user.type(form.getByLabelText(/^Amount/), "50");
    await user.selectOptions(form.getByLabelText("How it was received"), "Venmo");
    await user.selectOptions(form.getByLabelText("Who paid"), "g1");
    await user.click(form.getByLabelText(/Choose which charges this pays/));
    await user.click(form.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText(/Name at least one charge/)).toBeInTheDocument();
    expect(posts(api, "/billing/payments")).toHaveLength(0);

    await user.type(form.getByLabelText("Apply to charge 1 (US dollars)"), "50");
    await user.click(form.getByRole("button", { name: "Record payment" }));
    expect(posts(api, "/billing/payments")[0].body).toMatchObject({ amount: 50, method: "Venmo", paidByPatientId: "g1", rowVersion: "v1", allocations: [{ chargeEntryNumber: 1, amount: 50 }] });
  });

  it("shows a refusal of one allocation beside its charge and what the server said about the payer beside the payer", async () => {
    const user = userEvent.setup();
    const api = stubApi({ responsibility: guarantorResponsible(), payers: withGuarantor(P) });
    api.post["/billing/payments"] = () => json({ error: "validation_failed", message: "Some entries need attention.", fieldErrors: { "allocations[0]": "Charge 1 has only 100.00 USD left to pay.", paidBy: "Only the patient, or someone recorded as responsible for this account, can be recorded as having paid it." } }, 400);
    await openPanel(true);
    await openForm("Record a payment");                                                    // A4 F2i
    const form = within(screen.getByRole("form", { name: "Record a payment" }));
    await user.type(form.getByLabelText(/^Amount/), "150");
    await user.selectOptions(form.getByLabelText("How it was received"), "Cash");
    await user.selectOptions(form.getByLabelText("Who paid"), "g1");
    await user.click(form.getByLabelText(/Choose which charges this pays/));
    await user.type(form.getByLabelText("Apply to charge 1 (US dollars)"), "150");
    await user.click(form.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText("Charge 1 has only 100.00 USD left to pay.")).toBeInTheDocument();
    expect(screen.getByText(/Only the patient, or someone recorded as responsible/)).toBeInTheDocument();
    expect(form.getByLabelText("Apply to charge 1 (US dollars)")).toHaveValue("150");
  });
});

describe("who is responsible, and the payment methods", () => {
  it("records the patient or the registered guarantor as responsible with the account's version and a reason", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/billing/responsibility"] = () => json(guarantorResponsible());
    await openPanel(true);
    await openForm("Record who is responsible");                                                    // A4 F2i
    const form = within(screen.getByRole("form", { name: "Record who is responsible" }));
    expect(within(form.getByLabelText("Responsible party")).getAllByRole("option").map((o) => o.textContent)).toEqual(["The patient", "Gus Guarantor (registered guarantor)"]);
    await user.selectOptions(form.getByLabelText("Responsible party"), "g1");
    await user.type(form.getByLabelText("Why (optional)"), "Gus pays for Ann");
    await user.click(form.getByRole("button", { name: "Record responsibility" }));
    expect(posts(api, "/billing/responsibility")[0].body).toMatchObject({ responsiblePatientId: "g1", reason: "Gus pays for Ann", rowVersion: "v1" });
    expect(await screen.findByText("Gus Guarantor is recorded as responsible for this account.")).toBeInTheDocument();
  });

  it("always offers the party who is currently responsible, even when they are neither the patient nor the registered guarantor", async () => {
    stubApi({ responsibility: { ...guarantorResponsible(), responsiblePatientId: "x9", responsibleName: "Xena Payer" } });
    await openPanel(true);
    await openForm("Record who is responsible");                                                    // A4 F2i
    const select = within(screen.getByRole("form", { name: "Record who is responsible" })).getByLabelText("Responsible party");
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["The patient", "Gus Guarantor (registered guarantor)", "Xena Payer (currently responsible)"]);
    expect(select).toHaveValue("x9");                                                                          // the form starts on who is responsible now, never on a different choice
  });

  it("offers the form to record who is responsible before anything is billed, while payments and adjustments wait for the account (ALV-N024, Q-5bf)", async () => {
    stubApi({ account: { ...unapplied(), hasAccount: false, rowVersion: null, balanceOwed: 0, entries: [], standing: [], unappliedTotal: 0, openChargeTotal: 0 } });
    await openPanel(true);
    await openForm("Record who is responsible");                                                    // A4 F2i
    expect(screen.getByRole("form", { name: "Record who is responsible" })).toBeInTheDocument();
    for (const name of ["Record a payment", "Record an adjustment"]) expect(screen.queryByRole("form", { name })).not.toBeInTheDocument();
    expect(screen.queryByText(/can be recorded once something has been billed/)).not.toBeInTheDocument();
    expect(screen.getByText(/the patient, because no guarantor is registered/)).toBeInTheDocument();
  });

  it("says nothing changed when the party named is already responsible (ALV-N024, F-197)", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/billing/responsibility"] = () => json({ ...selfResponsible(), changed: false });
    await openPanel(true);
    await openForm("Record who is responsible");                                           // A4 F2i (row 133)
    await user.click(screen.getByRole("button", { name: "Record responsibility" }));
    expect(await screen.findByText("Nothing changed: Ann Alder is already responsible for this account, so nothing was recorded.")).toBeInTheDocument();
  });

  it("says nothing was changed and keeps the form when billing refuses the change", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/billing/responsibility"] = () => json({ error: "validation_failed", message: "Some entries need attention.", fieldErrors: { responsiblePatientId: "Only an active patient can be responsible for an account." } }, 400);
    await openPanel(true);
    await openForm("Record who is responsible");                                           // A4 F2i (row 133)
    await user.selectOptions(screen.getByLabelText("Responsible party"), "g1");
    await user.click(screen.getByRole("button", { name: "Record responsibility" }));
    expect(await screen.findByText(/Not changed: some entries need correcting/)).toBeInTheDocument();
    expect(screen.getByText("Only an active patient can be responsible for an account.")).toBeInTheDocument();
  });

  it("lists the methods with built-ins always in use, adds a named method of one of the four kinds, and stops using one without deleting it", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: [...builtIns(), venmo()] });
    api.post["/payment-methods/m-venmo/active"] = () => json(venmo({ isActive: false, rowVersion: "vv2" }));
    api.post["/api/billing/payment-methods"] = () => json(venmo({ id: "m-zelle", name: "Zelle" }));
    await openPanel(true);
    const section = screen.getByText("Payment methods").closest("details")!;
    await user.click(screen.getByText("Payment methods"));
    const table = within(section).getByRole("table", { name: "Payment methods" });
    expect(within(table).getAllByRole("button").map((b) => b.textContent)).toEqual(["Stop using Venmo"]);       // a built-in has no button

    await user.click(screen.getByRole("button", { name: "Add a payment method" }));                       // ALV-N027 F3c (row 66): the form opens in a side panel
    await user.type(screen.getByLabelText("Method name"), "Zelle");
    await user.click(screen.getByRole("button", { name: "Add method" }));
    expect(posts(api, "/api/billing/payment-methods").find((c) => !c.url.includes("/active"))?.body).toEqual({ name: "Zelle", kind: "Other" });
    expect(await screen.findByText("Payment method Zelle is available.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();                                          // closed after the add, the new method marked
    expect(within(table).getByText("Zelle").closest("tr")).toHaveTextContent("Just saved");

    await user.click(within(section).getByRole("button", { name: "Stop using Venmo" }));
    expect(posts(api, "/active")[0].body).toEqual({ active: false, rowVersion: "vv1" });
    expect(await screen.findByText("Venmo is no longer offered for new payments.")).toBeInTheDocument();
  });

  it("shows why a method could not be added and keeps what was typed", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: builtIns() });
    api.post["/api/billing/payment-methods"] = () => json({ error: "method_exists", message: "A payment method named Cash already exists (as Cash).", fieldErrors: {} }, 409);
    await openPanel(true);
    await user.click(screen.getByText("Payment methods"));
    await user.click(screen.getByRole("button", { name: "Add a payment method" }));                       // ALV-N027 F3c (row 66): the form opens in a side panel
    await user.type(screen.getByLabelText("Method name"), "cash");
    await user.click(screen.getByRole("button", { name: "Add method" }));
    expect(await screen.findByText(/Not added: A payment method named Cash already exists/)).toBeInTheDocument();
    expect(screen.getByLabelText("Method name")).toHaveValue("cash");
  });
});

describe("accessibility", () => {
  it("has no violations with the responsibility form, the payment form with its charge chooser, a reversal form and the method settings open", async () => {
    const user = userEvent.setup();
    stubApi({ methods: [...builtIns(), venmo()], responsibility: guarantorResponsible(), summary: { guarantorPatientId: P, guarantorName: "Ann Alder", currency: "USD", totalOwed: 210, accounts: [
      { patientId: P, patientName: "Ann Alder", isGuarantor: true, balanceOwed: 110, openChargeTotal: 170, unappliedTotal: 60 }, { patientId: "d1", patientName: "Dan Alder", isGuarantor: false, balanceOwed: 100, openChargeTotal: 100, unappliedTotal: 0 }] } });
    await openPanel(true);
    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));                          // inline (F5)
    await user.click(screen.getByText("Payment methods"));
    expect(await axe(document.body)).toHaveNoViolations();
    await openForm("Record a payment");                                                                     // A4 F2i: each side panel on its own
    await user.click(screen.getByLabelText(/Choose which charges this pays/));
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(within(screen.getByRole("form", { name: "Record a payment" })).getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Discard changes" }));
    await openForm("Record who is responsible");                                           // A4 F2i (row 133)
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("has no violations for a reader looking at a reversed payment and a guarantor's accounts", async () => {
    stubApi({ account: reversed(), responsibility: guarantorResponsible() });
    await openPanel(false);
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe("front desk collecting payments (ALV-N021 A2, OD-27)", () => {
  const openAsFrontDesk = async () => {
    renderBillingPanel(<BillingPanel patient={patient} canCollect />, { patientId: P });             // ALV-N027 slice 4: the Account sub-tab
    await screen.findByRole("heading", { name: "Account history" });
  };

  it("offers taking a payment and applying one, and none of the other billing changes", async () => {
    stubApi();
    await openAsFrontDesk();
    expect(screen.getByRole("status")).toHaveTextContent("You can take and apply payments. Other billing changes need the billing role.");
    expect(screen.getByRole("button", { name: "Record a payment" })).toBeInTheDocument();                  // A4 F2i: the openers
    expect(screen.getByRole("button", { name: "Apply payment 3" })).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Record an adjustment" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Record an adjustment|Change responsibility)$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Reverse entry|Refund payment|Move payment|Correct entry) / })).not.toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Add a payment method" })).not.toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Payment methods" })).not.toBeInTheDocument();
  });

  it("applies a payment through the same route as billing", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/payments/apply"] = () => json({ ...unapplied(), unappliedTotal: 0 });
    await openAsFrontDesk();
    await user.click(screen.getByRole("button", { name: "Apply payment 3" }));
    await user.click(within(screen.getByRole("form", { name: "Apply payment 3" })).getByRole("button", { name: "Apply payment" }));
    expect(posts(api, "/payments/apply")[0].body).toMatchObject({ paymentEntryNumber: 3, rowVersion: "v1" });
    expect(await screen.findByText(/Payment 3 applied\./)).toBeInTheDocument();
  });

  it("a refusal from the server (the grant was revoked) is shown and nothing is claimed as recorded", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/payments/apply"] = () => json({ error: "forbidden", message: "You do not have permission to do that." }, 403);
    await openAsFrontDesk();
    await user.click(screen.getByRole("button", { name: "Apply payment 3" }));
    await user.click(within(screen.getByRole("form", { name: "Apply payment 3" })).getByRole("button", { name: "Apply payment" }));
    expect(posts(api, "/payments/apply")).toHaveLength(1);
    expect(await within(screen.getByRole("form", { name: "Apply payment 3" })).findByRole("alert")).toBeInTheDocument();   // the form stays open with the refusal
    expect(screen.queryByText(/Payment 3 applied\./)).not.toBeInTheDocument();
  });
});

describe("ALV-N024: payment methods, adjustments, refunded payments and field errors", () => {
  it("says a payment method already existed when adding it again (F-120)", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: [...builtIns(), venmo()] });
    api.post["/api/billing/payment-methods"] = () => json({ ...venmo(), created: false });
    await openPanel(true);
    await user.click(screen.getByText("Payment methods"));
    await user.click(screen.getByRole("button", { name: "Add a payment method" }));                       // ALV-N027 F3c (row 66): the form opens in a side panel
    await user.type(screen.getByLabelText("Method name"), "venmo");
    await user.click(screen.getByRole("button", { name: "Add method" }));
    expect(await screen.findByText("Payment method Venmo already exists, so nothing was added. It is available.")).toBeInTheDocument();
  });

  it("explains the adjustments that are in the balance but in no age group (F-116)", async () => {
    stubApi({ account: { ...unapplied(), adjustmentTotal: -31 } });
    await openPanel(false);
    expect(screen.getByText(/Adjustments not applied to a charge: -\$31\.00/)).toBeInTheDocument();
  });

  it("says why a refunded payment can no longer be reversed or corrected (Q-5ax)", async () => {
    const account = unapplied();
    const why = "Part of this payment has been refunded, so it cannot be reversed or corrected: reversing it would return the refunded money a second time.";
    stubApi({ account: { ...account, standing: account.standing!.map((st) => st.entryNumber === 3 ? { ...st, refundedAmount: 5, cannotChangeBecause: why } : st) } });
    await openPanel(true);
    expect(screen.getByText(why)).toBeInTheDocument();
  });

  it("clears a field's error as soon as that field changes, before the next save (F-121)", async () => {
    const user = userEvent.setup();
    stubApi();
    await openPanel(true);
    await openForm("Record a payment");                                                    // A4 F2i
    const form = within(screen.getByRole("form", { name: "Record a payment" }));
    await user.click(form.getByRole("button", { name: "Record payment" }));
    expect(await form.findByText("Choose how the payment was received.")).toBeInTheDocument();
    expect(form.getByText("Not recorded: some entries need correcting.")).toBeInTheDocument();          // F-122: one wording
    await user.selectOptions(form.getByLabelText("How it was received"), "Cash");
    expect(form.queryByText("Choose how the payment was received.")).not.toBeInTheDocument();
    expect(form.getByText("Enter the payment amount.")).toBeInTheDocument();                              // the other field's error stays until it changes
  });
});

describe("ALV-N024 R02 (CR-2): client proofs for F-207 and F-195", () => {
  it("clears an older status line as soon as another billing or document action starts (F-207)", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    api.post["/billing/payments"] = () => json({ ...unapplied(), balanceOwed: 100 });
    await openPanel(true);
    await openForm("Record a payment");                                                    // A4 F2i
    const form = within(screen.getByRole("form", { name: "Record a payment" }));
    await user.type(form.getByLabelText(/^Amount/), "10");
    await user.selectOptions(form.getByLabelText("How it was received"), "Cash");
    await user.click(form.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByText(/Payment of \$10\.00 recorded/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reverse entry 3" }));                 // a row action
    expect(status()).not.toHaveTextContent("Payment of $10.00 recorded");

    // U-081 (owner 2026-12-01): the second half must start from a status line that really exists. Since A4 F2i the payment form closes after a save, so the
    // form captured above is detached; the reversal dialog is closed, the form reopened and a second payment recorded to put a real line back on the page.
    await user.keyboard("{Escape}");                                                                           // nothing typed in the reversal, so it closes without asking
    expect(await screen.findByRole("heading", { name: "Account history" })).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await openForm("Record a payment");
    const again = within(screen.getByRole("form", { name: "Record a payment" }));
    await user.type(again.getByLabelText(/^Amount/), "10");
    await user.selectOptions(again.getByLabelText("How it was received"), "Cash");
    await user.click(again.getByRole("button", { name: "Record payment" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/Payment of \$10\.00 recorded/);         // BEFORE: a real older status line is shown ...
    expect(posts(api, "/billing/payments")).toHaveLength(2);
    await openBillingSection(user, "Statements & receipts");                                                   // slice 4: documents are on their own sub-tab
    expect(status()).toHaveTextContent(/Payment of \$10\.00 recorded/);                                       // ... and opening a sub-tab alone does not clear it
    await user.click(screen.getByRole("button", { name: "Preview a statement" }));                            // the document action
    expect(status()).not.toHaveTextContent(/Payment of|Not recorded/);                                         // AFTER: that line is gone because the action started
  });

  it("explains the account history and the timeline in two distinct sentences (F-195)", async () => {
    stubApi();
    await openPanel(false);
    expect(screen.getByText(/^Every entry on this account in the order it was recorded, with the balance after it/)).toBeInTheDocument();
    await openBillingSection(userEvent.setup(), "Timeline");                                                   // slice 4: the timeline is on its own sub-tab
    expect(await screen.findByText(/^The same history as the account history on the Account sub-tab, told as dated events/)).toBeInTheDocument();   // slice 4 (owner 2026-12-01): "above" became "on the Account sub-tab"
  });
});


describe("ALV-N027 (U-014): money boxes are refused on save when they are not dollars and cents", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("a typed letter is kept, nothing is sent, and the box says what to type; per-charge boxes too", async () => {
    const { BillingPaymentForm } = await import("./BillingPaymentForm");
    const sent = vi.fn(() => Promise.resolve(json({})));
    vi.stubGlobal("fetch", sent);
    render(<BillingPaymentForm account={unapplied()} methods={["Cash"]} onDone={() => undefined} onConflict={() => undefined} />);
    const ue = userEvent.setup();

    await ue.type(screen.getByLabelText("Amount (US dollars)"), "2O.00");          // a letter O, not a zero
    await ue.selectOptions(screen.getByLabelText("How it was received"), "Cash");
    await ue.click(screen.getByRole("checkbox", { name: /Choose which charges this pays/ }));
    await ue.type(screen.getByLabelText("Apply to charge 1 (US dollars)"), "ten");
    await ue.type(screen.getByLabelText("Apply to charge 2 (US dollars)"), "5.00");
    await ue.click(screen.getByRole("button", { name: /Record payment/i }));

    expect(screen.getAllByText("Enter an amount in dollars and cents, like 25.00")).toHaveLength(2);   // the amount and charge 1, not charge 2
    expect(screen.getByLabelText("Amount (US dollars)")).toHaveValue("2O.00");
    expect(screen.getByLabelText("Amount (US dollars)")).toHaveAttribute("aria-invalid", "true");
    expect(sent).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Amount (US dollars)")).toHaveClass("alv-money");
  });
});
