import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { App } from "../../App";
import { moduleRegistry } from "../../app/moduleRegistry";
import type { PaymentMethod } from "../../services/billingApi";
import { signedInSession } from "../../test/signedInSession";
import { BillingSettingsPage } from "./BillingSettingsPage";

/**
 * ALV-N027 slice 4 (N27-S4-02, F-193): payment methods are managed on the Billing settings page (Practice setup), no longer on a patient's Billing tab.
 * The three method tests below moved here from BillingLedgerPanel.test.tsx with their assertions unchanged (only what is rendered changed: the page instead of
 * the patient panel). The server's payment-method endpoints and their permissions are unchanged; their permission tests are the backend's, untouched.
 */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const builtIns = (): PaymentMethod[] => ["Cash", "Check", "Card", "Other"].map((n) => ({ id: `m-${n}`, name: n, kind: n, isBuiltIn: true, isActive: true, rowVersion: `v-${n}` }));
const venmo = (over: Partial<PaymentMethod> = {}): PaymentMethod => ({ id: "m-venmo", name: "Venmo", kind: "Other", isBuiltIn: false, isActive: true, rowVersion: "vv1", ...over });

interface Call { url: string; method: string; body: Record<string, unknown> | null }
type Handler = (body: Record<string, unknown> | null) => Response;
interface Api { methods: PaymentMethod[] | null; calls: Call[]; post: Record<string, Handler> }

function stubApi(over: Partial<Api> = {}): Api {
  const api: Api = { methods: builtIns(), calls: [], post: {}, ...over };
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : null;
    api.calls.push({ url: u, method, body });
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (method === "POST") {
      for (const [fragment, handler] of Object.entries(api.post)) if (u.includes(fragment)) return Promise.resolve(handler(body));
      return Promise.resolve(json({ error: "unexpected", message: "unexpected POST" }, 500));
    }
    if (u.includes("/api/billing/payment-methods")) return Promise.resolve(api.methods ? json(api.methods) : json({ error: "server_error", message: "boom" }, 500));
    return Promise.resolve(json({ error: "not_found", message: "x" }, 404));
  }));
  return api;
}
const posts = (api: Api, fragment?: string) => api.calls.filter((c) => c.method === "POST" && !c.url.includes("csrf") && (!fragment || c.url.includes(fragment)));
const openPage = async () => {
  render(<BillingSettingsPage />);
  await screen.findByRole("heading", { name: "Billing settings" });
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the Billing settings page", () => {
  it("loads every method, active or not, and says nothing has changed yet", async () => {
    const api = stubApi({ methods: [...builtIns(), venmo({ isActive: false })] });
    await openPage();
    expect(api.calls.some((c) => c.method === "GET" && c.url.includes("/api/billing/payment-methods") && c.url.includes("includeInactive=true"))).toBe(true);
    expect(screen.getByRole("status")).toBeEmptyDOMElement(); // U-098: no default status text before any action
    await userEvent.setup().click(screen.getByText("Payment methods"));
    expect(within(screen.getByRole("table", { name: "Payment methods" })).getByText("Venmo")).toBeInTheDocument();
  });

  it("says the settings could not be loaded instead of showing an empty list, and offers nothing to change", async () => {
    stubApi({ methods: null });
    render(<BillingSettingsPage />);
    expect(await screen.findByText("Could not load the billing settings")).toBeInTheDocument();
    expect(screen.queryByText("Payment methods")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a payment method" })).not.toBeInTheDocument();
  });

  /** U-098: the page's polite live status region (the one under the heading, not a row's "Just saved" label). */
  const liveStatus = () => { const el = document.querySelector<HTMLElement>(".alv-bill > p.alv-clinical__status"); expect(el).toHaveAttribute("role", "status"); expect(el).toHaveAttribute("aria-live", "polite"); return el!; };
  it("lists the methods with built-ins always in use, adds a named method of one of the four kinds, and stops using one without deleting it", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: [...builtIns(), venmo()] });
    api.post["/payment-methods/m-venmo/active"] = () => json(venmo({ isActive: false, rowVersion: "vv2" }));
    api.post["/api/billing/payment-methods"] = () => json(venmo({ id: "m-zelle", name: "Zelle" }));
    await openPage();
    const section = screen.getByText("Payment methods").closest("details")!;
    await user.click(screen.getByText("Payment methods"));
    const table = within(section).getByRole("table", { name: "Payment methods" });
    expect(within(table).getAllByRole("button").map((b) => b.textContent)).toEqual(["Stop using Venmo"]);       // a built-in has no button

    await user.click(screen.getByRole("button", { name: "Add a payment method" }));                       // ALV-N027 F3c (row 66): the form opens in a side panel
    await user.type(screen.getByLabelText("Method name"), "Zelle");
    await user.click(screen.getByRole("button", { name: "Add method" }));
    expect(posts(api, "/api/billing/payment-methods").find((c) => !c.url.includes("/active"))?.body).toEqual({ name: "Zelle", kind: "Other" });
    expect(await screen.findByText("Payment method Zelle is available.")).toBeInTheDocument();
    expect(liveStatus()).toHaveTextContent("Payment method Zelle is available.");                         // U-098: the action message is in the live status region
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();                                          // closed after the add, the new method marked
    expect(within(table).getByText("Zelle").closest("tr")).toHaveTextContent("Just saved");

    await user.click(within(section).getByRole("button", { name: "Stop using Venmo" }));
    expect(posts(api, "/active")[0].body).toEqual({ active: false, rowVersion: "vv1" });
    expect(await screen.findByText("Venmo is no longer offered for new payments.")).toBeInTheDocument();
    expect(liveStatus()).toHaveTextContent("Venmo is no longer offered for new payments.");
  });

  it("shows why a method could not be added and keeps what was typed", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: builtIns() });
    api.post["/api/billing/payment-methods"] = () => json({ error: "method_exists", message: "A payment method named Cash already exists (as Cash).", fieldErrors: {} }, 409);
    await openPage();
    await user.click(screen.getByText("Payment methods"));
    await user.click(screen.getByRole("button", { name: "Add a payment method" }));                       // ALV-N027 F3c (row 66): the form opens in a side panel
    await user.type(screen.getByLabelText("Method name"), "cash");
    await user.click(screen.getByRole("button", { name: "Add method" }));
    expect(await screen.findByText(/Not added: A payment method named Cash already exists/)).toBeInTheDocument();
    expect(screen.getByLabelText("Method name")).toHaveValue("cash");
  });

  it("says a payment method already existed when adding it again (F-120)", async () => {
    const user = userEvent.setup();
    const api = stubApi({ methods: [...builtIns(), venmo()] });
    api.post["/api/billing/payment-methods"] = () => json({ ...venmo(), created: false });
    await openPage();
    await user.click(screen.getByText("Payment methods"));
    await user.click(screen.getByRole("button", { name: "Add a payment method" }));                       // ALV-N027 F3c (row 66): the form opens in a side panel
    await user.type(screen.getByLabelText("Method name"), "venmo");
    await user.click(screen.getByRole("button", { name: "Add method" }));
    expect(await screen.findByText("Payment method Venmo already exists, so nothing was added. It is available.")).toBeInTheDocument();
  });

  it("has no accessibility violations with the methods open and with the add panel open", async () => {
    const user = userEvent.setup();
    stubApi({ methods: [...builtIns(), venmo()] });
    await openPage();
    await user.click(screen.getByText("Payment methods"));
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(screen.getByRole("button", { name: "Add a payment method" }));
    await screen.findByLabelText("Method name");
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe("where the page is and who may open it", () => {
  function signInAs(role: string, permissions: string[]) {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
      const u = String(url);
      if (u.includes("/api/auth/permissions")) return Promise.resolve(json(signedInSession({ username: "user-1", role, permissions })));
      if (u.includes("/api/billing/payment-methods")) return Promise.resolve(json(builtIns()));
      return Promise.resolve(json({ status: "ok" }));
    }));
  }

  it("is the Billing settings entry of Practice setup, gated by ManageBilling", () => {
    const entry = moduleRegistry.find((m) => m.id === "billing-settings");
    expect(entry).toMatchObject({ group: "practice-setup", label: "Billing settings", path: "/admin/billing-settings", requiredPermission: "ManageBilling" });
  });

  it("opens at /admin/billing-settings for a person with ManageBilling", async () => {
    signInAs("Billing", ["ViewBilling", "ManageBilling"]);
    window.history.pushState({}, "", "/admin/billing-settings");
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Billing settings" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Billing settings" })).toHaveAttribute("aria-current", "page");
  });

  it("is refused, with no menu entry and no method read, to a person who can read billing but not manage it", async () => {
    signInAs("FrontDesk", ["ViewBilling", "CollectPayments"]);
    window.history.pushState({}, "", "/admin/billing-settings");
    render(<App />);
    await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: "Billing settings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Billing settings" })).not.toBeInTheDocument();
    const fetched = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(fetched.some((u) => u.includes("/api/billing/payment-methods"))).toBe(false);
  });
});
