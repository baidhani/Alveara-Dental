import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../contexts/AuthContext";
import { RequireAuth } from "./RouteGuards";
import { MfaSettingsPage, MFA_REQUIRED_NOTICE } from "../pages/MfaSettingsPage";
import { signedInSession } from "../test/signedInSession";

// ALV-N030-C02 Stage 2, S52 (client half; brief 19.5 item 5): a user whose GET /api/auth/permissions says mustEnrollMfa lands on the enrolment page with the
// notice and cannot navigate away; once enrolment is confirmed (permissions now say false) Continue opens the app. Presentation only: the server is the control.

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const ENROLLMENT = {
  base32Secret: "ABCDEFGHIJKLMNOP",
  otpauthUri: "otpauth://totp/DentalKeep:deploy?secret=ABCDEFGHIJKLMNOP&issuer=DentalKeep&algorithm=SHA1&digits=6&period=30",
  qrSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><rect x="0" y="0" width="29" height="29" fill="#ffffff"/></svg>',
  recoveryCodes: ["AAAA1111"],
};

/** permissions answers with the current value of the flag; confirm flips it (as the server does). */
function stubServer(initiallyRequired: boolean) {
  let required = initiallyRequired;
  const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/auth/permissions"))
      return Promise.resolve(jsonResponse(signedInSession({ username: "deploy", role: "Admin", permissions: [], accountKind: "DeploymentAdministrator", mustEnrollMfa: required })));
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
    if (u.includes("/api/auth/mfa/enroll") && init?.method === "POST") return Promise.resolve(jsonResponse(ENROLLMENT));
    if (u.includes("/api/auth/mfa/confirm") && init?.method === "POST") {
      required = false;
      return Promise.resolve(jsonResponse({}));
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
          <Route path="/enroll-mfa" element={<MfaSettingsPage standalone />} />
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

describe("S52: required MFA enrolment (client)", () => {
  it("a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page", async () => {
    for (const path of ["/", "/patients"]) {
      stubServer(true);
      const { unmount } = renderAt(path);
      await waitFor(() => expect(screen.getByTestId("mfa-required-notice")).toHaveTextContent(MFA_REQUIRED_NOTICE));
      expect(await screen.findByRole("button", { name: "Set up an authenticator app" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
      expect(screen.queryByText("Dashboard")).toBeNull();
      expect(screen.queryByText("Patients")).toBeNull();
      unmount();
      vi.unstubAllGlobals();
    }
  });

  it("a user without the flag is not redirected and sees no notice", async () => {
    stubServer(false);
    renderAt("/");
    await waitFor(() => expect(screen.getByText("Dashboard")).toBeInTheDocument());
    expect(screen.queryByTestId("mfa-required-notice")).toBeNull();
  });

  it("after confirming, the notice is gone and Continue opens the app", async () => {
    stubServer(true);
    renderAt("/");
    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByTestId("mfa-required-notice")).toBeInTheDocument());
    await user.click(await screen.findByRole("button", { name: "Set up an authenticator app" }));
    await waitFor(() => expect(screen.getByTestId("mfa-secret")).toBeInTheDocument());
    await user.type(screen.getByLabelText("Enter the current code from your authenticator app"), "123456");
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(screen.getByText("MFA is now active on your account.")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByTestId("mfa-required-notice")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(screen.getByText("Dashboard")).toBeInTheDocument());
  });
});
