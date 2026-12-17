import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PatientDetail } from "../../services/patientsApi";
import type { BillingAccount, BillingEntry } from "../../services/billingApi";
import { renderBillingPanel } from "../../test/billingRoutes";
import { BillingPanel } from "./BillingPanel";

/**
 * ALV-N028 U-139: the reversal dialog's Reload after a conflict. While the account is read again the reversal is blocked (button and submit handler), the
 * reason is kept and "Reloading…" is shown; the next reversal carries the refreshed version. A failed Reload says so, keeps the reversal blocked and offers
 * Reload again. The account read is held by a controlled promise, so "during Reload" is a state the test holds, not a race.
 */
const P = "aaaaaaaa-0000-0000-0000-000000000001";
const patient = { id: P } as PatientDetail;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const entry = (over: Partial<BillingEntry>): BillingEntry => ({
  entryNumber: 1, kind: "Charge", amount: 100, balanceAfter: 100, planItemId: "i1", procedureCode: "PERIO-1", procedureDescription: "Periodontal maintenance", paymentMethod: null, reason: null,
  recordedAtUtc: "2030-01-01T10:00:00Z", recordedByName: "Beth Billing", ...over,
});
const account = (rowVersion: string, balanceOwed = 40): BillingAccount => ({
  patientId: P, hasAccount: true, balanceOwed, currency: "USD", rowVersion,
  entries: [entry({}), entry({ entryNumber: 2, kind: "Payment", amount: -60, balanceAfter: 40, planItemId: null, procedureCode: null, procedureDescription: null, paymentMethod: "Cash" })],
});

interface Call { url: string; method: string; body: Record<string, unknown> | null }
interface Api { calls: Call[]; account: BillingAccount; hold: { resolve: (r: Response) => void } | null; holdNext: boolean; reverse: (body: Record<string, unknown> | null) => Response }

function stubApi(): Api {
  const api: Api = { calls: [], account: account("v1"), hold: null, holdNext: false, reverse: () => json({ error: "concurrency_conflict", message: "stale" }, 409) };
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : null;
    api.calls.push({ url: u, method, body });
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (method === "POST" && u.includes("/reversals")) return Promise.resolve(api.reverse(body));
    if (u.includes("/billable-procedures")) return Promise.resolve(json([]));
    if (method === "GET" && u.endsWith(`/patients/${P}/billing`) && api.holdNext) {
      api.holdNext = false;
      return new Promise<Response>((resolve) => { api.hold = { resolve }; });                // the controlled, delayed account read
    }
    if (method === "GET" && u.endsWith(`/patients/${P}/billing`)) return Promise.resolve(json(api.account));
    return Promise.resolve(json({ error: "not_found" }, 404));
  }));
  return api;
}
const reversals = (api: Api) => api.calls.filter((c) => c.method === "POST" && c.url.includes("/reversals"));
const dialog = () => within(screen.getByRole("dialog", { name: /Reverse payment 2/ }));

async function conflictInDialog(api: Api, user: ReturnType<typeof userEvent.setup>) {
  renderBillingPanel(<BillingPanel patient={patient} canWrite />, { patientId: P });
  await screen.findByRole("heading", { name: "Account history" });
  await user.click(screen.getByRole("button", { name: "Reverse entry 2" }));
  await user.type(dialog().getByLabelText("Why is it being reversed?"), "Card declined");
  await user.click(dialog().getByRole("button", { name: "Reverse entry" }));
  expect(await dialog().findByText(/Not recorded: someone else changed this account/)).toBeInTheDocument();
  expect(reversals(api)).toHaveLength(1);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("U-139: Reload in the reversal dialog", () => {
  it("sends no reversal while the account is being read again, keeps the reason, then sends the refreshed version and succeeds", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    await conflictInDialog(api, user);

    api.account = account("v2");
    api.holdNext = true;
    await user.click(dialog().getByRole("button", { name: /Reload/ }));
    expect(await dialog().findByText("Reloading…")).toBeInTheDocument();
    const submit = dialog().getByRole("button", { name: "Reverse entry" });
    expect(submit).toBeDisabled();
    expect(dialog().getByLabelText("Why is it being reversed?")).toHaveValue("Card declined");
    await user.click(submit);                                                               // the disabled button
    fireEvent.submit(screen.getByRole("form", { name: "Reverse entry 2" }));               // the submit handler itself (Enter in the reason)
    expect(reversals(api)).toHaveLength(1);                                                 // nothing went out during Reload

    api.reverse = (body) => (body?.rowVersion === "v2" ? json({ ...account("v3", 100) }) : json({ error: "concurrency_conflict", message: "stale" }, 409));
    api.hold!.resolve(json(api.account));                                                   // the refreshed account arrives
    await vi.waitFor(() => expect(dialog().getByRole("button", { name: "Reverse entry" })).toBeEnabled());
    expect(dialog().queryByText("Reloading…")).not.toBeInTheDocument();
    await user.click(dialog().getByRole("button", { name: "Reverse entry" }));
    expect(await screen.findByText("Payment 2 reversed. Balance owed is now $100.00.")).toBeInTheDocument();
    expect(reversals(api)).toHaveLength(2);
    expect(reversals(api)[1].body).toMatchObject({ entryNumber: 2, reason: "Card declined", rowVersion: "v2" });
  });

  it("a failed Reload says so, keeps the reversal blocked and the reason, and Reload again recovers", async () => {
    const user = userEvent.setup();
    const api = stubApi();
    await conflictInDialog(api, user);

    api.holdNext = true;
    await user.click(dialog().getByRole("button", { name: /Reload/ }));
    api.hold!.resolve(json({ error: "server_error", message: "boom" }, 500));
    expect(await dialog().findByText(/Could not reload the account, so the reversal cannot be sent yet/)).toBeInTheDocument();
    expect(dialog().getByRole("button", { name: "Reverse entry" })).toBeDisabled();
    expect(dialog().getByLabelText("Why is it being reversed?")).toHaveValue("Card declined");
    fireEvent.submit(screen.getByRole("form", { name: "Reverse entry 2" }));
    expect(reversals(api)).toHaveLength(1);

    api.account = account("v2");
    api.reverse = (body) => (body?.rowVersion === "v2" ? json({ ...account("v3", 100) }) : json({ error: "concurrency_conflict", message: "stale" }, 409));
    await user.click(dialog().getByRole("button", { name: "Reload again" }));
    await vi.waitFor(() => expect(dialog().getByRole("button", { name: "Reverse entry" })).toBeEnabled());
    expect(dialog().queryByText(/Could not reload the account/)).not.toBeInTheDocument();
    await user.click(dialog().getByRole("button", { name: "Reverse entry" }));
    expect(await screen.findByText("Payment 2 reversed. Balance owed is now $100.00.")).toBeInTheDocument();
    expect(reversals(api)[1].body).toMatchObject({ rowVersion: "v2", reason: "Card declined" });
  });
});
