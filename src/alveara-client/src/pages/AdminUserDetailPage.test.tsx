import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminUserDetailPage, onboardingStatus, reissueUnavailableReason } from "./AdminUserDetailPage";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationProvider } from "../components/Notification";
import { signedInSession } from "../test/signedInSession";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const user = {
  id: "11111111-1111-1111-1111-111111111111",
  username: "front-desk-1",
  role: "FrontDesk",
  isDisabled: false,
  mfaEnabled: false,
  sessionTimeoutMinutes: 30,
  createdAtUtc: new Date().toISOString(),
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/admin/users/${user.id}`]}>
      <NotificationProvider>
        <AuthProvider>
          <Routes>
            <Route path="/admin/users/:userId" element={<AdminUserDetailPage />} />
          </Routes>
        </AuthProvider>
      </NotificationProvider>
    </MemoryRouter>
  );
}

describe("AdminUserDetailPage", () => {
  it("shows the user's details and lets an admin update the session timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers", "ManageAccountStatus", "ManageRoles"] })));
        if (u.includes("/api/auth/users") && (!init || init.method === undefined)) return Promise.resolve(jsonResponse([user]));
        if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
        if (u.includes("/session-timeout")) return Promise.resolve(jsonResponse({ id: user.id, username: user.username, sessionTimeoutMinutes: 60 }));
        return Promise.resolve(jsonResponse([user]));
      })
    );

    renderPage();
    const ue = userEvent.setup();

    await waitFor(() => expect(screen.getByText("front-desk-1")).toBeInTheDocument());
    const input = screen.getByLabelText("Session timeout (minutes)");
    await ue.clear(input);
    await ue.type(input, "60");
    await ue.click(screen.getByRole("button", { name: "Update timeout" }));

    await waitFor(() => expect(screen.getByText("front-desk-1")).toBeInTheDocument());
    vi.unstubAllGlobals();
  });

  it("shows a not-found state for an id that isn't in the user list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        const u = String(url);
        if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers"] })));
        if (u.includes("/api/auth/users")) return Promise.resolve(jsonResponse([]));
        return Promise.resolve(jsonResponse({}));
      })
    );

    renderPage();

    await waitFor(() => expect(screen.getByText("User not found")).toBeInTheDocument());
    vi.unstubAllGlobals();
  });

  it("ALV-N027 (U-053): on the signed-in account's own details its Disable is off and says why", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
      const u = String(url);
      if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ username: "front-desk-1", role: "Admin", permissions: ["ManageUsers", "ManageAccountStatus"] })));
      return Promise.resolve(jsonResponse([user]));
    }));
    renderPage();
    const disable = await screen.findByRole("button", { name: "Disable" });
    await waitFor(() => expect(disable).toBeDisabled());
    expect(disable).toHaveAccessibleDescription("You cannot disable your own account.");
    vi.unstubAllGlobals();
  });

  it("ALV-N027 (F-018): offers Back to users, also when the user is not found", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
      if (String(url).includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers"] })));
      return Promise.resolve(jsonResponse([]));
    }));
    renderPage();
    expect(await screen.findByText("User not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to users" })).toHaveAttribute("href", "/admin/users");
    vi.unstubAllGlobals();
  });

  describe("ALV-N027 (Amendment A2): Reissue temporary password", () => {
    const pending = { ...user, mustChangePassword: true, temporaryPasswordExpiresAtUtc: "2026-11-30T09:00:00Z", linkedStaffDisplayName: "Pat Lee" };

    it("confirms, shows the new password once with its expiry, and keeps the reset action separate", async () => {
      const calls: string[] = [];
      vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        const u = String(url);
        if (init?.method === "POST") calls.push(u);
        if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers", "IssuePasswordResets"] })));
        if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
        if (u.includes("/temporary-password/reissue"))
          return Promise.resolve(jsonResponse({ userId: user.id, temporaryPassword: "Quiet-Harbor-427", temporaryPasswordExpiresAtUtc: "2026-12-07T09:00:00Z" }));
        if (u.includes("/api/auth/users")) return Promise.resolve(jsonResponse([pending]));
        return Promise.resolve(jsonResponse({}));
      }));
      renderPage();
      const ue = userEvent.setup();

      await ue.click(await screen.findByRole("button", { name: "Reissue temporary password" }));
      expect(calls.some((c) => c.includes("/reissue"))).toBe(false);                          // nothing happens before the confirmation
      expect(screen.getByRole("alertdialog", { name: "Reissue the temporary password?" })).toBeInTheDocument();
      await ue.click(screen.getByRole("button", { name: "Reissue" }));

      expect(await screen.findByTestId("temporary-password")).toHaveTextContent("Quiet-Harbor-427");
      expect(screen.getByTestId("temporary-password-expiry")).toHaveTextContent(/stops working on/);
      expect(screen.getByText(/cannot be viewed again/)).toBeInTheDocument();
      expect(calls.filter((c) => c.includes("/temporary-password/reissue"))).toHaveLength(1);
      expect(calls.some((c) => c.includes("/reset-password"))).toBe(false);                     // reissue never issues a reset code
      expect(screen.getByText(/one-hour code the person uses to choose their own permanent password/)).toBeInTheDocument();

      await ue.click(screen.getByRole("button", { name: "Done, hide the password" }));
      expect(screen.queryByText("Quiet-Harbor-427")).not.toBeInTheDocument();
      vi.unstubAllGlobals();
    });

    it("Cancel changes nothing", async () => {
      const posts: string[] = [];
      vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        const u = String(url);
        if (init?.method === "POST") posts.push(u);
        if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers", "IssuePasswordResets"] })));
        if (u.includes("/api/auth/users")) return Promise.resolve(jsonResponse([pending]));
        return Promise.resolve(jsonResponse({}));
      }));
      renderPage();
      const ue = userEvent.setup();
      await ue.click(await screen.findByRole("button", { name: "Reissue temporary password" }));
      await ue.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(posts.filter((p) => p.includes("/reissue"))).toHaveLength(0);
      vi.unstubAllGlobals();
    });

    it("is off, with the reason, for an established, disabled or Deployment Administrator account", () => {
      expect(reissueUnavailableReason({ ...user, mustChangePassword: false })).toMatch(/already chosen their own password/);
      expect(reissueUnavailableReason({ ...pending, isDisabled: true })).toMatch(/Enable this account/);
      expect(reissueUnavailableReason({ ...pending, accountKind: "DeploymentAdministrator" })).toMatch(/server console/);
      expect(reissueUnavailableReason(pending)).toBeNull();
    });

    it("shows pending, expired and complete onboarding from the server's expiry", () => {
      const before = Date.parse("2026-11-29T09:00:00Z");
      const after = Date.parse("2026-11-30T09:00:00Z");
      expect(onboardingStatus(pending, before)).toMatch(/^Waiting for the first password change; the temporary password stops working on /);
      expect(onboardingStatus(pending, after)).toMatch(/^Temporary password expired on /);                // at the instant: expired, as on the server
      expect(onboardingStatus({ ...user, mustChangePassword: false })).toBe("Complete");
    });
  });
});
