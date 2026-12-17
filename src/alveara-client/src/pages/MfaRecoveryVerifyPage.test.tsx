import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../contexts/AuthContext";
import { RequireAuth } from "../app/RouteGuards";
import { MfaRecoveryVerifyPage } from "./MfaRecoveryVerifyPage";
import { MfaSettingsPage, MFA_RECOVERY_NOTICE } from "./MfaSettingsPage";
import { signedInSession } from "../test/signedInSession";

// ALV-N033 (U-051, brief 4.4, 4.6 and 7): the employee's recovery screens. A session held by the recovery gate lands on "Enter your recovery code" from
// any page; wrong, expired and no-longer-valid codes get their own messages; a correct code leads to the authenticator setup with the recovery notice.
// The password change comes first. Presentation only: the server's gates are the control.

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubServer(opts: { mustChangePassword?: boolean; verify?: (code: string) => Response } = {}) {
  let verified = false;
  const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/auth/permissions"))
      return Promise.resolve(jsonResponse(signedInSession({ username: "hyg", role: "Hygienist", permissions: [], accountKind: "Staff",
        mustChangePassword: opts.mustChangePassword ?? false, mustEnrollMfa: true, mustVerifyMfaRecovery: !verified })));
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
    if (u.includes("/api/auth/mfa/recovery/verify")) {
      const code = (JSON.parse(String(init!.body)) as { code: string }).code;
      const res = opts.verify ? opts.verify(code) : jsonResponse({ verified: true });
      if (res.ok) verified = true;
      return Promise.resolve(res);
    }
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/verify-mfa-recovery" element={<MfaRecoveryVerifyPage />} />
          <Route path="/enroll-mfa" element={<MfaSettingsPage standalone />} />
          <Route path="/change-password" element={<p>Choose a new password</p>} />
          <Route path="/" element={<RequireAuth><p>Dashboard</p></RequireAuth>} />
          <Route path="/patients" element={<RequireAuth><p>Patients</p></RequireAuth>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ALV-N033 employee recovery screens", () => {
  it("a session held by the recovery gate lands on the recovery-code screen from the dashboard, a deep link or the setup page", async () => {
    for (const path of ["/", "/patients", "/enroll-mfa"]) {
      stubServer();
      const { unmount } = renderAt(path);
      expect(await screen.findByRole("heading", { name: "Enter your recovery code" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
      expect(screen.queryByText("Dashboard")).toBeNull();
      expect(screen.queryByText("Patients")).toBeNull();
      unmount();
      vi.unstubAllGlobals();
    }
  });

  it("a temporary password is changed first", async () => {
    stubServer({ mustChangePassword: true });
    renderAt("/verify-mfa-recovery");
    expect(await screen.findByText("Choose a new password")).toBeInTheDocument();
  });

  it.each([
    ["mfa_recovery_code_invalid", 400, /not correct.*five wrong attempts/],
    ["mfa_recovery_expired", 410, /has expired\. Ask your administrator for a new code/],
    ["mfa_recovery_not_pending", 409, /can no longer be used here.*another session/],
  ])("%s gets its own message, the field is cleared and the screen stays", async (code, status, text) => {
    stubServer({ verify: () => jsonResponse({ error: code, message: "x" }, status) });
    const user = userEvent.setup();
    renderAt("/verify-mfa-recovery");
    await user.type(await screen.findByLabelText(/Recovery code/), "AAAA-BBBB-CCCC");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(text));
    expect(screen.getByLabelText(/Recovery code/)).toHaveValue("");
    expect(screen.getByRole("heading", { name: "Enter your recovery code" })).toBeInTheDocument();
  });

  it("an empty code is refused before any request", async () => {
    const fetchMock = stubServer();
    const user = userEvent.setup();
    renderAt("/verify-mfa-recovery");
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the recovery code.");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/recovery/verify"))).toBe(false);
  });

  it("a correct code (keyboard only) opens the authenticator setup with the recovery notice; the code is not stored", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    stubServer();
    const user = userEvent.setup();
    renderAt("/verify-mfa-recovery");
    const field = await screen.findByLabelText(/Recovery code/);
    field.focus();
    await user.keyboard("k7mp v4tx 9rdc{Enter}");
    await waitFor(() => expect(screen.getByTestId("mfa-required-notice")).toHaveTextContent(MFA_RECOVERY_NOTICE));
    // ALV-N028 G8: the notice shows while the page still loads its status; the button follows once it is idle, so wait for it (7/20 failed when read at once)
    expect(await screen.findByRole("button", { name: "Set up an authenticator app" })).toBeInTheDocument();
    for (const call of setItem.mock.calls) expect(JSON.stringify(call).toLowerCase()).not.toContain("k7mp");
  });

  it("setup refused because the 30-minute binding lapsed says to ask for a new code", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
      const u = String(url);
      if (u.includes("/api/auth/permissions"))
        return Promise.resolve(jsonResponse(signedInSession({ username: "hyg", role: "Hygienist", permissions: [], accountKind: "Staff", mustEnrollMfa: true, mustVerifyMfaRecovery: false })));
      if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
      if (u.includes("/api/auth/mfa/enroll")) return Promise.resolve(jsonResponse({ error: "mfa_recovery_verification_required" }, 409));
      return Promise.resolve(jsonResponse({}));
    }));
    const user = userEvent.setup();
    renderAt("/enroll-mfa");
    await user.click(await screen.findByRole("button", { name: "Set up an authenticator app" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/30 minutes after your recovery code have passed.*new recovery code/));
  });
});
