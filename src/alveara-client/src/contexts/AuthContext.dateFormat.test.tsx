import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "../app/AppShell";
import { AuthProvider, useAuth } from "./AuthContext";
import { signedInSession } from "../test/signedInSession";
import { showInstant } from "../time/practiceTime";
import { getRenderDateFormat, useDateFormat } from "../time/dateFormat";

// ALV-N027 slice 8 step 2 (Amendment 01 A5; implementation plan revision 3, step 2 items 3 and 9): the authenticated identity owns the screen date format.
// Every successful identity load sets it; a failed refresh keeps it; signing out resets it to MDY; and an already open screen - one that never reads the
// auth context, rendered through <Outlet> from an element created once - re-renders its dates when the format changes, with the time part unchanged.

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const INSTANT = "2030-01-15T03:30:00Z";   // 9:30 PM on the 14th in Chicago
const plain = (s: string | null) => s?.replace(/ /g, " ") ?? "";

/** The session check answers with each response in turn (the last repeats); "fail" answers with a network error. */
function stubSessions(...answers: (object | "fail")[]) {
  let i = 0;
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL) => {
    const u = String(url);
    if (u.includes("/api/auth/permissions")) {
      const a = answers[Math.min(i++, answers.length - 1)];
      return a === "fail" ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(json(a));
    }
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "t" }));
    if (u.includes("/api/auth/logout")) return Promise.resolve(new Response(null, { status: 204 }));
    return Promise.resolve(json({ status: "ok" }));
  }));
}

/** A screen that renders a formatted date and never calls useAuth: only useDateFormat() can re-render it. */
function DatesPage() {
  useDateFormat();
  return <p data-testid="when">{showInstant(INSTANT)}</p>;
}

/** The controls live outside the screen, so the screen itself is never re-rendered by the auth context. */
function Controls() {
  const { refresh, logout, state } = useAuth();
  return (
    <div>
      <span data-testid="kind">{state.kind}</span>
      <button onClick={() => void refresh()}>refresh</button>
      <button onClick={() => void logout()}>logout</button>
    </div>
  );
}

const page = <DatesPage />;   // created once, as the route tree in App.tsx is
const renderApp = () => render(
  <MemoryRouter initialEntries={["/"]}>
    <AuthProvider>
      <Controls />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={page} />
        </Route>
      </Routes>
    </AuthProvider>
  </MemoryRouter>
);
const session = (practiceDateFormat?: string | null) => signedInSession({ username: "u", role: "Billing", permissions: [], ...(practiceDateFormat === undefined ? {} : { practiceDateFormat }) });

afterEach(() => vi.unstubAllGlobals());

describe("the practice date format in the session (ALV-N027 slice 8, A5)", () => {
  it("is set from the identity, and an open screen re-renders when a newer identity carries another format - time part unchanged", async () => {
    stubSessions(session("MDY"), session("DMY"), session("YMD"));
    renderApp();
    await waitFor(() => expect(plain(screen.getByTestId("when").textContent)).toBe("01/14/2030, 9:30:00 PM"));
    await act(async () => { screen.getByText("refresh").click(); });
    await waitFor(() => expect(plain(screen.getByTestId("when").textContent)).toBe("14/01/2030, 9:30:00 PM"));
    await act(async () => { screen.getByText("refresh").click(); });
    await waitFor(() => expect(plain(screen.getByTestId("when").textContent)).toBe("2030-01-14, 9:30:00 PM"));
  });

  it("reads a missing or unknown format as MDY", async () => {
    stubSessions(session(undefined), session("dmy"));
    renderApp();
    await waitFor(() => expect(screen.getByTestId("kind")).toHaveTextContent("signed-in"));
    expect(getRenderDateFormat()).toBe("MDY");
    await act(async () => { screen.getByText("refresh").click(); });
    expect(getRenderDateFormat()).toBe("MDY");
    expect(plain(screen.getByTestId("when").textContent)).toBe("01/14/2030, 9:30:00 PM");
  });

  it("keeps the last format when a refresh fails (the screen does not change)", async () => {
    stubSessions(session("DMY"), "fail");
    renderApp();
    await waitFor(() => expect(plain(screen.getByTestId("when").textContent)).toBe("14/01/2030, 9:30:00 PM"));
    await act(async () => { screen.getByText("refresh").click(); });
    expect(getRenderDateFormat()).toBe("DMY");
    expect(plain(screen.getByTestId("when").textContent)).toBe("14/01/2030, 9:30:00 PM");
  });

  it("resets to MDY when the session ends", async () => {
    stubSessions(session("YMD"));
    renderApp();
    await waitFor(() => expect(getRenderDateFormat()).toBe("YMD"));
    await act(async () => { screen.getByText("logout").click(); });
    await waitFor(() => expect(screen.getByTestId("kind")).toHaveTextContent("signed-out"));
    expect(getRenderDateFormat()).toBe("MDY");
  });
});
