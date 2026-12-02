import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { PatientDetail } from "../../services/patientsApi";
import type { BillingAccount, GuarantorSummary, Responsibility } from "../../services/billingApi";
import { isGuarantorSummary } from "../../services/billingApi";
import { billingLocation, openBillingSection, renderBillingPanel } from "../../test/billingRoutes";
import { BillingGuarantorSection } from "./BillingGuarantorSection";
import { BillingPanel } from "./BillingPanel";
import { guarantorVisibility } from "./billingSections";

/**
 * ALV-N027 slice 4 Part 3 (N27-S4-03, D-10; Addendum 01 approved in review R01): the read-only Guarantor account sub-tab. Proves the visibility rule (decided
 * apart from the content request), the dependent's request for the responsible party's whole summary, MRNs as text and links by each row's own patient id,
 * the failure, refusal, malformed-answer and stale-answer cases, and that nothing in the sub-tab can change anything.
 */
const ANN = "aaaaaaaa-1111-4111-8111-000000000001";      // the open patient in most cases
const GUS = "bbbbbbbb-2222-4222-8222-000000000002";      // a guarantor
const DAN = "cccccccc-3333-4333-8333-000000000003";      // another dependent of Gus
const NIA = "dddddddd-4444-4444-8444-000000000004";      // nobody's guarantor, no guarantor
const MRN = { [ANN]: 10000000001, [GUS]: 10000000002, [DAN]: 10000000003 } as Record<string, number>;
const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const patient = (id: string, first = "Ann") => ({ id, firstName: first, lastName: "Alder" }) as PatientDetail;
const account = (id: string): BillingAccount => ({ patientId: id, hasAccount: true, balanceOwed: 0, currency: "USD", rowVersion: "v1", entries: [], standing: [], unappliedTotal: 0, openChargeTotal: 0 });
const responsibility = (patientId: string, responsiblePatientId: string, responsibleName = "Gus Garner"): Responsibility =>
  ({ patientId, responsiblePatientId, responsibleName, isSelf: patientId === responsiblePatientId, source: patientId === responsiblePatientId ? "Self" : "Recorded", effectiveFrom: null, rowVersion: "v1", history: [] });
const row = (id: string, name: string, isGuarantor: boolean, balanceOwed: number) => ({ patientId: id, patientName: name, isGuarantor, balanceOwed, openChargeTotal: balanceOwed, unappliedTotal: 0, mrn: MRN[id] });
/** Gus's summary: his own account and his two dependents, Ann and Dan. */
const gusSummary = (): GuarantorSummary => ({ guarantorPatientId: GUS, guarantorName: "Gus Garner", currency: "USD", totalOwed: 175, accounts: [row(GUS, "Gus Garner", true, 25), row(ANN, "Ann Alder", false, 100), row(DAN, "Dan Alder", false, 50)] });
const ownOnly = (id: string, name: string): GuarantorSummary => ({ guarantorPatientId: id, guarantorName: name, currency: "USD", totalOwed: 0, accounts: [] });

type Answer = () => Response | Promise<Response>;
function stubApi(answers: { responsibility: Record<string, Answer>; summary: Record<string, Answer> }) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    calls.push(`${init?.method ?? "GET"} ${u}`);
    const id = /\/api\/patients\/([^/]+)\//.exec(u)?.[1] ?? "";
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (u.includes("/billing/responsibility")) return Promise.resolve(answers.responsibility[id]?.() ?? json({ error: "server_error", message: "x" }, 500));
    if (u.includes("/billing/guarantor-summary")) return Promise.resolve(answers.summary[id]?.() ?? json({ error: "server_error", message: "x" }, 500));
    if (u.includes("/billable-procedures")) return Promise.resolve(json([]));
    if (u.includes("/billing/aging") || u.includes("/billing/timeline") || u.includes("/payment-methods") || u.includes("/payer-choices")) return Promise.resolve(json({ error: "server_error", message: "x" }, 500));
    return Promise.resolve(json(account(id)));
  }));
  return calls;
}
const summaryCalls = (calls: string[]) => calls.filter((c) => c.includes("/guarantor-summary"));
const table = () => screen.findByRole("table", { name: "Accounts this guarantor is responsible for" });
const section = () => screen.getByRole("region", { name: "Guarantor account" });

/** Every link in the table goes to that row's own patient's Billing, and no link carries an MRN. */
async function expectLinksByRowPatientId(expected: Record<string, string>) {
  const t = await table();
  const links = within(t).getAllByRole("link");
  expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual(Object.entries(expected).map(([name, id]) => [name, `/patients/${id}/billing`]));
  for (const l of links) for (const mrn of Object.values(MRN)) expect(l.getAttribute("href")).not.toContain(String(mrn));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the visibility rule (pure)", () => {
  it("is pending until both reads have answered, either way", () => {
    expect(guarantorVisibility(ANN, { settled: false, responsiblePatientId: null }, { settled: true, hasOthers: true })).toEqual({ state: "pending" });
    expect(guarantorVisibility(ANN, { settled: true, responsiblePatientId: GUS }, { settled: false, hasOthers: false })).toEqual({ state: "pending" });
  });
  it("shows the responsible party's summary to a dependent, the patient's own to a guarantor, and hides it otherwise", () => {
    expect(guarantorVisibility(ANN, { settled: true, responsiblePatientId: GUS }, { settled: true, hasOthers: false })).toEqual({ state: "shown", summaryFor: GUS, role: "dependent" });
    expect(guarantorVisibility(GUS, { settled: true, responsiblePatientId: GUS }, { settled: true, hasOthers: true })).toEqual({ state: "shown", summaryFor: GUS, role: "guarantor" });
    expect(guarantorVisibility(NIA, { settled: true, responsiblePatientId: NIA }, { settled: true, hasOthers: false })).toEqual({ state: "hidden" });
  });
  it("never makes a patient a dependent from an unreadable responsibility; a dependent rule wins over being a guarantor too", () => {
    expect(guarantorVisibility(NIA, { settled: true, responsiblePatientId: null }, { settled: true, hasOthers: false })).toEqual({ state: "hidden" });
    expect(guarantorVisibility(GUS, { settled: true, responsiblePatientId: null }, { settled: true, hasOthers: true })).toEqual({ state: "shown", summaryFor: GUS, role: "guarantor" });
    expect(guarantorVisibility(ANN, { settled: true, responsiblePatientId: GUS }, { settled: true, hasOthers: true })).toMatchObject({ summaryFor: GUS, role: "dependent" });
  });
});

describe("reading a guarantor summary (Addendum 01 clarification 2: mrn must be a safe integer)", () => {
  const withMrn = (mrn: unknown) => ({ ...gusSummary(), accounts: [{ ...row(GUS, "Gus Garner", true, 25), mrn }] });
  it("accepts a summary whose every account has a whole, safe mrn", () => {
    expect(isGuarantorSummary(gusSummary())).toBe(true);
    expect(isGuarantorSummary(ownOnly(NIA, "Nia"))).toBe(true);                              // no accounts is a valid answer
  });
  it.each([
    ["missing", undefined], ["a string", "10000000002"], ["fractional", 10000000002.5], ["unsafe", 2 ** 53], ["not a number", Number.NaN], ["null", null],
  ])("refuses an account whose mrn is %s", (_, mrn) => {
    const s = withMrn(mrn) as Record<string, unknown>;
    if (mrn === undefined) delete (s.accounts as Record<string, unknown>[])[0].mrn;
    expect(isGuarantorSummary(s)).toBe(false);
  });
});

describe("the Guarantor account sub-tab", () => {
  it("guarantor: offered on Gus's Billing, shows his whole summary with names, MRNs as text and balances, links each row by its own patient id, and changes nothing", async () => {
    const calls = stubApi({ responsibility: { [GUS]: () => json(responsibility(GUS, GUS)) }, summary: { [GUS]: () => json(gusSummary()) } });
    const user = userEvent.setup();
    renderBillingPanel(<BillingPanel patient={patient(GUS, "Gus")} canWrite />, { patientId: GUS });
    await screen.findByRole("heading", { name: "Account history" });
    expect(screen.queryByRole("table", { name: /Accounts this (patient|guarantor) is responsible for/ })).not.toBeInTheDocument();   // not on Account any more
    await openBillingSection(user, "Guarantor account");
    expect(billingLocation()).toBe(`/patients/${GUS}/billing/guarantor`);
    const t = await table();
    for (const id of [GUS, ANN, DAN]) expect(within(t).getByText(String(MRN[id]))).toBeInTheDocument();        // MRNs shown as text
    expect(within(t).getByRole("row", { name: /Gus Garner \(this patient, the guarantor\).*\$25\.00/ })).toBeInTheDocument();
    expect(within(t).getByRole("row", { name: /Ann Alder.*\$100\.00/ })).toBeInTheDocument();
    expect(within(t).getByRole("row", { name: /Total owed.*\$175\.00/ })).toBeInTheDocument();
    expect(section()).toHaveTextContent("Amounts are in USD");
    await expectLinksByRowPatientId({ "Gus Garner": GUS, "Ann Alder": ANN, "Dan Alder": DAN });
    expect(GUID.test(section().textContent ?? "")).toBe(false);                                 // no internal id as text
    expect(within(section()).queryAllByRole("button")).toHaveLength(0);                          // read-only
    expect(section().querySelectorAll("input, select, textarea, form")).toHaveLength(0);
    expect(summaryCalls(calls).every((c) => c.startsWith("GET "))).toBe(true);
    expect(summaryCalls(calls).some((c) => Object.values(MRN).some((m) => c.includes(String(m))))).toBe(false);   // no MRN in any request
  });

  it("dependent: Ann's sub-tab asks for Gus's summary and shows it whole - her own row included - with every link to that row's patient", async () => {
    const calls = stubApi({ responsibility: { [ANN]: () => json(responsibility(ANN, GUS)) }, summary: { [ANN]: () => json(ownOnly(ANN, "Ann Alder")), [GUS]: () => json(gusSummary()) } });
    renderBillingPanel(<BillingPanel patient={patient(ANN)} />, { patientId: ANN, section: "guarantor" });
    const t = await table();
    expect(summaryCalls(calls).map((c) => c.replace(/^GET /, ""))).toEqual([`/api/patients/${ANN}/billing/guarantor-summary`, `/api/patients/${GUS}/billing/guarantor-summary`]);
    expect(section()).toHaveTextContent("Gus Garner is responsible for this patient's account");
    expect(within(t).getAllByRole("row").filter((r) => r.closest("tbody"))).toHaveLength(3);    // the whole summary, not filtered to Ann
    expect(within(t).getByRole("row", { name: /Ann Alder \(this patient\).*\$100\.00/ })).toBeInTheDocument();
    expect(within(t).getByRole("row", { name: /Gus Garner \(guarantor\)/ })).toBeInTheDocument();
    await expectLinksByRowPatientId({ "Gus Garner": GUS, "Ann Alder": ANN, "Dan Alder": DAN });
    expect(GUID.test(section().textContent ?? "")).toBe(false);
    expect(screen.getByRole("tab", { name: "Guarantor account" })).toHaveAttribute("aria-current", "page");
  });

  it("no guarantor: not offered; its address opens Account only after the decision is known, never the previous content", async () => {
    let releaseResponsibility: (r: Response) => void = () => undefined;
    const held = new Promise<Response>((resolve) => { releaseResponsibility = resolve; });
    stubApi({ responsibility: { [NIA]: () => held }, summary: { [NIA]: () => json(ownOnly(NIA, "Nia Noguard")) } });
    renderBillingPanel(<BillingPanel patient={patient(NIA, "Nia")} />, { patientId: NIA, section: "guarantor" });
    expect(await screen.findByText("Checking whether this patient has a guarantor account…")).toBeInTheDocument();   // pending: neither content nor fallback
    expect(billingLocation()).toBe(`/patients/${NIA}/billing/guarantor`);
    expect(screen.queryByRole("table", { name: "Accounts this guarantor is responsible for" })).not.toBeInTheDocument();
    await act(async () => { releaseResponsibility(json(responsibility(NIA, NIA, "Nia Noguard"))); });
    await waitFor(() => expect(billingLocation()).toBe(`/patients/${NIA}/billing`));
    expect(await screen.findByRole("heading", { name: "Account history" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Guarantor account" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Account", "Procedures to bill", "Statements & receipts", "Timeline"]);
  });

  it.each([
    ["fails", () => json({ error: "server_error", message: "boom" }, 500)],
    ["is refused (403)", () => json({ error: "forbidden", message: "You do not have permission to do that." }, 403)],
    ["has no mrn", () => json({ ...gusSummary(), accounts: gusSummary().accounts.map(({ mrn: _mrn, ...a }) => a) })],
    ["has a fractional mrn", () => json({ ...gusSummary(), accounts: gusSummary().accounts.map((a) => ({ ...a, mrn: 10000000001.5 })) })],
    ["has an unsafe mrn", () => json({ ...gusSummary(), accounts: gusSummary().accounts.map((a) => ({ ...a, mrn: 2 ** 53 + 2 })) })],
    ["has a text mrn", () => json({ ...gusSummary(), accounts: gusSummary().accounts.map((a) => ({ ...a, mrn: String(a.mrn) })) })],
  ] as const)("when the summary it shows %s, the sub-tab stays offered and shows an error with no figures", async (_, answer) => {
    stubApi({ responsibility: { [ANN]: () => json(responsibility(ANN, GUS)) }, summary: { [ANN]: () => json(ownOnly(ANN, "Ann Alder")), [GUS]: answer } });
    renderBillingPanel(<BillingPanel patient={patient(ANN)} />, { patientId: ANN, section: "guarantor" });
    expect(await screen.findByText("Could not load the guarantor account")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Guarantor account" })).toHaveAttribute("aria-current", "page");     // the sub-tab did not disappear
    expect(billingLocation()).toBe(`/patients/${ANN}/billing/guarantor`);
    expect(screen.queryByRole("table", { name: "Accounts this guarantor is responsible for" })).not.toBeInTheDocument();
    expect(section().textContent).not.toMatch(/\$\d/);                                                            // no total, no balance
    for (const mrn of Object.values(MRN)) expect(section().textContent).not.toContain(String(mrn));
  });

  it("has no accessibility violations with the summary shown", async () => {
    stubApi({ responsibility: { [ANN]: () => json(responsibility(ANN, GUS)) }, summary: { [ANN]: () => json(ownOnly(ANN, "Ann Alder")), [GUS]: () => json(gusSummary()) } });
    const { container } = renderBillingPanel(<BillingPanel patient={patient(ANN)} />, { patientId: ANN, section: "guarantor" });
    await table();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("stale answers", () => {
  it("clears the previous summary before the next request and drops an answer that arrives for the earlier one", async () => {
    let releaseFirst: (r: Response) => void = () => undefined;
    let releaseSecond: (r: Response) => void = () => undefined;
    const first = new Promise<Response>((resolve) => { releaseFirst = resolve; });
    const second = new Promise<Response>((resolve) => { releaseSecond = resolve; });
    const other = { ...gusSummary(), guarantorPatientId: DAN, guarantorName: "Dan Alder", totalOwed: 999, accounts: [row(DAN, "Dan Alder", true, 999)] };
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL) => (String(url).includes(`/patients/${GUS}/`) ? first : second)));

    const view = render(<MemoryRouter><BillingGuarantorSection patientId={ANN} summaryFor={GUS} role="dependent" /></MemoryRouter>);
    view.rerender(<MemoryRouter><BillingGuarantorSection patientId={ANN} summaryFor={DAN} role="dependent" /></MemoryRouter>);    // the responsible party changed
    expect(screen.getByText("Loading the guarantor account…")).toBeInTheDocument();
    await act(async () => { releaseFirst(json(gusSummary())); });                                                  // the earlier answer arrives late
    expect(screen.queryByText("Gus Garner")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await act(async () => { releaseSecond(json(other)); });
    expect(within(await table()).getByRole("row", { name: /Total owed.*\$999\.00/ })).toBeInTheDocument();
    expect(screen.queryByText(/\$175\.00/)).not.toBeInTheDocument();
  });

  it("opens the next patient's Billing with nothing decided or shown from the previous patient", async () => {
    let releaseNia: (r: Response) => void = () => undefined;
    const niaResponsibility = new Promise<Response>((resolve) => { releaseNia = resolve; });
    stubApi({ responsibility: { [ANN]: () => json(responsibility(ANN, GUS)), [NIA]: () => niaResponsibility }, summary: { [ANN]: () => json(ownOnly(ANN, "Ann Alder")), [GUS]: () => json(gusSummary()), [NIA]: () => json(ownOnly(NIA, "Nia")) } });
    const view = renderBillingPanel(<BillingPanel patient={patient(ANN)} />, { patientId: ANN, section: "guarantor" });
    await table();
    view.rerender(<MemoryRouter initialEntries={[`/patients/${NIA}/billing/guarantor`]}><BillingPanelAt id={NIA} /></MemoryRouter>);
    expect(screen.queryByRole("table", { name: "Accounts this guarantor is responsible for" })).not.toBeInTheDocument();   // Ann's summary is gone at once
    expect(screen.queryByRole("tab", { name: "Guarantor account" })).not.toBeInTheDocument();
    await act(async () => { releaseNia(json(responsibility(NIA, NIA, "Nia"))); });
  });
});

/** The panel inside the product's route shape, for a re-render as another patient. */
function BillingPanelAt({ id }: { id: string }) {
  return <Routes><Route path="/patients/:patientId/billing/*" element={<BillingPanel patient={patient(id, "Nia")} />} /></Routes>;
}
