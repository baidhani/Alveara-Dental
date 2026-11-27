import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";

describe("Application shell — disconnected/local-server-unavailable state", () => {
  it("shows a visible disconnected banner when the health check fails, never a silent offline mode", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));

    render(<App />);

    // ALV-N020 (F-007, F-012, F-013): the outage leaves a first visit on the plain sign-in page - no "session expired" notice - and the banner there is the
    // sign-in variant, without "Changes cannot be saved".
    await waitFor(() => {
      const alerts = screen.getAllByRole("alert");
      expect(alerts.some((el) => /local server unavailable/i.test(el.textContent ?? ""))).toBe(true);
    });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument());   // the failed session check has settled on the sign-in page
    await waitFor(() => expect(screen.queryByText(/changes cannot be saved/i)).not.toBeInTheDocument());
    expect(screen.queryByText(/your session expired/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/changes cannot be saved/i)).not.toBeInTheDocument();
  });

  // ALV-N027 (U-043): on a server waiting for first-run setup the health check answers (the server lets it through in every mode), so the setup page shows no
  // "server unavailable" banner; the banner still follows the health check itself, so a server that does not answer it is still reported.
  const setupServer = (health: () => Promise<Response>) => vi.fn().mockImplementation((input: RequestInfo) => {
    const url = String(input);
    const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    if (url.includes("/api/health")) return health();
    if (url.includes("/api/setup/status")) return json({ mode: "setup", setupAvailable: true });
    return json({ error: "setup_required" }, 503);
  });

  it("ALV-N027 (U-043): shows no banner on first-run setup when the server answers its health check", async () => {
    const fetchMock = setupServer(() => Promise.resolve(new Response(JSON.stringify({ status: "ok" }), { status: 200, headers: { "Content-Type": "application/json" } })));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    expect(await screen.findByLabelText("Setup token")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/api/health"))).toBe(true));
    await new Promise((r) => setTimeout(r, 50));                                                   // let the health answer settle
    expect(screen.queryByText(/local server unavailable/i)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("ALV-N027 (U-043): still shows the banner on first-run setup when the server does not answer", async () => {
    vi.stubGlobal("fetch", setupServer(() => Promise.reject(new TypeError("Failed to fetch"))));
    render(<App />);
    expect(await screen.findByLabelText("Setup token")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("alert").some((el) => /local server unavailable/i.test(el.textContent ?? ""))).toBe(true));
    vi.unstubAllGlobals();
  });
});
