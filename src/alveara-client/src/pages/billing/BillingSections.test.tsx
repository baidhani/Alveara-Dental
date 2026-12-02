import { describe, it, expect, vi, afterEach } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PatientDetail } from "../../services/patientsApi";
import type { BillingAccount, BillingEntry, BillingEntryStanding } from "../../services/billingApi";
import type { DocumentPreview, IssuedDocument } from "../../services/billingStatementsApi";
import { billingLocation, openBillingSection, renderBillingPanel } from "../../test/billingRoutes";
import { BillingPanel } from "./BillingPanel";
import { BILLING_SECTIONS, billingSectionOf, billingSectionPath } from "./billingSections";

/**
 * ALV-N027 slice 4 (N27-S4-01, D-09): the Billing tab's sub-tabs - each at its own address, the plain address opening Account, an unknown address sent to
 * Account, the account loaded once for all of them, and the Receipt action on Account handing the receipt to Statements & receipts. What each sub-tab
 * does is proven by the billing panel, ledger and statements tests; this file proves the arrangement.
 */
const P = "aaaaaaaa-0000-0000-0000-000000000001";
const patient = { id: P, firstName: "Ann", lastName: "Alder" } as PatientDetail;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const entry = (over: Partial<BillingEntry>): BillingEntry => ({
  entryNumber: 1, kind: "Charge", amount: 100, balanceAfter: 100, planItemId: "i1", procedureCode: "PERIO-1", procedureDescription: "Periodontal maintenance", paymentMethod: null, reason: null,
  recordedAtUtc: "2030-01-01T10:00:00Z", recordedByName: "Beth Billing", ...over,
});
const standing = (n: number, over: Partial<BillingEntryStanding> = {}): BillingEntryStanding => ({
  entryNumber: n, isReversed: false, reversedByEntryNumber: null, paidAmount: null, openAmount: null, appliedAmount: null, unappliedAmount: null, ...over,
});
/** Charge 1 (100) and payment 3 of 60, all on charge 1 (the shapes of BillingStatementsPanel.test.tsx). Balance 40. */
const account = (): BillingAccount => ({
  patientId: P, hasAccount: true, balanceOwed: 40, currency: "USD", rowVersion: "v1", unappliedTotal: 0, openChargeTotal: 40,
  entries: [entry({ entryNumber: 1 }), entry({ entryNumber: 3, kind: "Payment", amount: -60, balanceAfter: 40, planItemId: null, procedureCode: null, procedureDescription: null, paymentMethod: "Cash", paymentMethodName: "Cash" })],
  standing: [standing(1, { paidAmount: 60, openAmount: 40 }), standing(3, { appliedAmount: 60, unappliedAmount: 0, refundedAmount: 0, refundableAmount: 60 })],
  allocations: [{ allocationNumber: 1, paymentEntryNumber: 3, chargeEntryNumber: 1, amount: 60, released: false, allocatedAtUtc: "2030-01-01T10:00:00Z", allocatedByName: "Beth Billing", releasedAmount: 0 }],
});
const party = { patientId: P, name: "Ann Alder", isSelf: true };
const receiptPreview: DocumentPreview = {
  documentType: "Receipt", cutOffs: { entryNumber: 3, allocationNumber: 1, releaseNumber: 0, responsibilitySequence: 0, asOfUtc: "2030-02-01T10:00:00Z" }, templateVersion: 1, contentHash: "a".repeat(64), previewToken: "tok-r", statement: null,
  receipt: { documentType: "Receipt", templateVersion: 1, asOfUtc: "2030-02-01T10:00:00Z", currency: "USD", patient: party, receivedFrom: party, paymentNumber: 3, amount: "60.00", method: "Cash", receivedAtUtc: "2030-01-02T10:00:00Z",
    applications: [{ chargeNumber: 1, procedureCode: "PERIO-1", procedureDescription: "Periodontal maintenance", amount: "60.00" }], unapplied: "0.00", refundedToDate: "0.00", balanceOwed: "40.00" },
};
const receiptDoc: IssuedDocument = { id: "r1", documentType: "Receipt", documentNumber: 1, paymentEntryNumber: 3, cutOffs: receiptPreview.cutOffs, templateVersion: 1, contentHash: "a".repeat(64), issuedAtUtc: "2030-02-01T10:00:01Z", issuedByName: "Beth Billing" };

interface Opts { documents?: () => Response }
function stubApi(opts: Opts = {}) {
  const calls: { url: string; method: string }[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    calls.push({ url: u, method });
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (u.includes("/billable-procedures")) return Promise.resolve(json([]));
    if (u.includes("/documents/preview")) return Promise.resolve(json(receiptPreview));
    if (u.includes("/billing/documents")) return Promise.resolve(opts.documents ? opts.documents() : json([]));
    if (u.includes("/aging") || u.includes("/timeline")) return Promise.resolve(json({ error: "server_error", message: "x" }, 500));
    if (u.includes("/responsibility") || u.includes("/guarantor-summary") || u.includes("/payer-choices") || u.includes("/payment-methods")) return Promise.resolve(json({ error: "server_error", message: "x" }, 500));
    return Promise.resolve(json(account()));
  }));
  return calls;
}
const accountLoads = (calls: { url: string; method: string }[]) => calls.filter((c) => c.method === "GET" && new RegExp(`/api/patients/${P}/billing$`).test(c.url)).length;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the sub-tab addresses (pure)", () => {
  it("names each sub-tab's address and reads it back; the plain address is Account", () => {
    expect(BILLING_SECTIONS.map((s) => s.label)).toEqual(["Account", "Procedures to bill", "Statements & receipts", "Timeline", "Guarantor account"]);   // Part 3: the last is offered only when it applies
    for (const s of BILLING_SECTIONS) expect(billingSectionOf(billingSectionPath(s.id).replace(/^billing\/?/, ""))).toBe(s.id);
    expect(billingSectionPath("account")).toBe("billing");
    expect(billingSectionOf(undefined)).toBe("account");
    expect(billingSectionOf("")).toBe("account");
    expect(billingSectionOf("statements/")).toBe("statements");             // a trailing slash names the same sub-tab
  });

  it("names no sub-tab for an unknown or nested address", () => {
    expect(billingSectionOf("no-such-section")).toBeNull();
    expect(billingSectionOf("statements/extra")).toBeNull();
    expect(billingSectionOf("Statements")).toBeNull();                       // addresses are exact
  });
});

describe("the Billing sub-tabs", () => {
  it("opens Account at the plain address, marks it current, and shows the account history there and nothing of the other sub-tabs", async () => {
    stubApi();
    renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P });
    expect(await screen.findByRole("heading", { name: "Account history" })).toBeInTheDocument();
    const tabs = within(screen.getByRole("tablist", { name: "Billing sections" })).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Account", "Procedures to bill", "Statements & receipts", "Timeline"]);
    expect(tabs.map((t) => t.getAttribute("href"))).toEqual([`/patients/${P}/billing`, `/patients/${P}/billing/procedures`, `/patients/${P}/billing/statements`, `/patients/${P}/billing/timeline`]);
    expect(screen.getByRole("tab", { name: "Account" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Balance owed: $40.00")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Completed procedures ready to bill" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Statements and receipts" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show the timeline" })).not.toBeInTheDocument();
  });

  it.each([
    ["procedures", "Procedures to bill", "Completed procedures ready to bill"],
    ["statements", "Statements & receipts", "Statements and receipts"],
    ["timeline", "Timeline", "Timeline"],
  ] as const)("opens %s from a deep link, marked current, without the account history", async (section, tab, heading) => {
    stubApi();
    renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P, section });
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("tab", { name: "Account" })).not.toHaveAttribute("aria-current");
    expect(screen.queryByRole("heading", { name: "Account history" })).not.toBeInTheDocument();
    expect(billingLocation()).toBe(`/patients/${P}/${billingSectionPath(section)}`);
  });

  it("sends an address that names no sub-tab to Account", async () => {
    stubApi();
    renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P, rest: "no-such-section" });
    expect(await screen.findByRole("heading", { name: "Account history" })).toBeInTheDocument();
    expect(billingLocation()).toBe(`/patients/${P}/billing`);
    expect(screen.getByRole("tab", { name: "Account" })).toHaveAttribute("aria-current", "page");
  });

  it("loads the account once for all sub-tabs and keeps the status line when moving between them", async () => {
    const calls = stubApi();
    const user = userEvent.setup();
    renderBillingPanel(<BillingPanel patient={patient} />, { patientId: P });
    await screen.findByRole("heading", { name: "Account history" });
    const loads = accountLoads(calls);
    for (const tab of ["Procedures to bill", "Statements & receipts", "Timeline", "Account"] as const) {
      await openBillingSection(user, tab);
      expect(screen.getByRole("tab", { name: tab })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("status")).toHaveTextContent("You can read this but your role cannot change it.");
    }
    expect(accountLoads(calls)).toBe(loads);                               // moving between sub-tabs reloads nothing
    expect(await screen.findByText("Balance owed: $40.00")).toBeInTheDocument();
  });

  it("a failed account load shows the error on every sub-tab and never a balance", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(json({ error: "server_error", message: "boom" }, 500))));
    renderBillingPanel(<BillingPanel patient={patient} />, { patientId: P, section: "statements" });
    expect(await screen.findByText("Could not load the billing account")).toBeInTheDocument();
    expect(screen.queryByText(/Balance owed/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Statements and receipts" })).not.toBeInTheDocument();
  });
});

describe("the receipt hand-off from Account to Statements & receipts", () => {
  it("opens a new receipt preview for a payment with none, once, and clears the request", async () => {
    const calls = stubApi();
    const user = userEvent.setup();
    renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P });
    await screen.findByRole("heading", { name: "Account history" });
    await user.click(screen.getByRole("button", { name: "Receipt for payment 3" }));
    expect(await screen.findByRole("heading", { name: "Receipt for payment 3" })).toBeInTheDocument();
    expect(billingLocation()).toBe(`/patients/${P}/billing/statements`);
    expect(screen.getByRole("tab", { name: "Statements & receipts" })).toHaveAttribute("aria-current", "page");
    expect(calls.filter((c) => c.url.includes("/documents/preview"))).toHaveLength(1);       // asked for once
    expect(calls.some((c) => c.method === "POST" && c.url.includes("/billing/documents"))).toBe(false);   // a preview issues nothing

    await openBillingSection(user, "Account");                                               // the request was used: coming back does not open it again
    await openBillingSection(user, "Statements & receipts");
    await screen.findByRole("heading", { name: "Statements and receipts" });
    expect(calls.filter((c) => c.url.includes("/documents/preview"))).toHaveLength(1);
  });

  it("opens the existing receipt when the payment has one, after the list has loaded (PD-17)", async () => {
    let release: (r: Response) => void = () => undefined;
    const slow = new Promise<Response>((resolve) => { release = resolve; });
    const calls = stubApi();
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const base = fetchMock.getMockImplementation() as (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/billing/documents")) return slow;                                      // the list answers late
      if (u.includes("/billing/documents/r1")) return Promise.resolve(json({ document: receiptDoc, statement: null, receipt: receiptPreview.receipt, currentStatus: [] }));
      return base(url, init);
    });
    const user = userEvent.setup();
    renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P });
    await screen.findByRole("heading", { name: "Account history" });
    await user.click(screen.getByRole("button", { name: "Receipt for payment 3" }));
    await screen.findByRole("heading", { name: "Statements and receipts" });
    expect(calls.some((c) => c.url.includes("/documents/preview"))).toBe(false);              // nothing is decided before the list is known
    release(json([receiptDoc]));
    expect(await screen.findByText(/Payment 3 already has receipt 1, shown below/)).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes("/documents/preview"))).toBe(false);              // the existing receipt, not a new preview
  });

  it("when the list of issued documents cannot be loaded, it behaves as the Receipt button always did: a new preview, nothing issued", async () => {
    const calls = stubApi({ documents: () => json({ error: "server_error", message: "x" }, 500) });
    const user = userEvent.setup();
    renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P });
    await screen.findByRole("heading", { name: "Account history" });
    await user.click(screen.getByRole("button", { name: "Receipt for payment 3" }));
    expect(await screen.findByRole("heading", { name: "Receipt for payment 3" })).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST" && c.url.includes("/billing/documents"))).toBe(false);
  });
});
