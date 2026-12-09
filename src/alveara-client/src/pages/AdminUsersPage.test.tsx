import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AdminUsersPage } from "./AdminUsersPage";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationProvider } from "../components/Notification";
import { signedInSession } from "../test/signedInSession";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <NotificationProvider>
        <AuthProvider>
          <AdminUsersPage />
        </AuthProvider>
      </NotificationProvider>
    </MemoryRouter>
  );
}

describe("AdminUsersPage", () => {
  it("shows a clear permission-denied state when the caller lacks ManageUsers, not a generic error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes("/api/auth/permissions")) {
          return Promise.resolve(jsonResponse(signedInSession({ role: "Billing", permissions: ["ManageBilling"] })));
        }
        if (String(url).includes("/api/auth/users")) {
          return Promise.resolve(jsonResponse({ error: "permission_denied", required: "ManageUsers" }, 403));
        }
        return Promise.resolve(jsonResponse({}));
      })
    );

    renderPage();

    await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
    vi.unstubAllGlobals();
  });

  it("lists users with role/status/MFA state when the caller has ManageUsers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes("/api/auth/permissions")) {
          return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers", "ManageRoles", "ManageAccountStatus"] })));
        }
        if (String(url).includes("/api/auth/users")) {
          return Promise.resolve(
            jsonResponse([
              {
                id: "11111111-1111-1111-1111-111111111111",
                username: "front-desk-1",
                role: "FrontDesk",
                isDisabled: false,
                mfaEnabled: false,
                createdAtUtc: new Date().toISOString(),
              },
            ])
          );
        }
        return Promise.resolve(jsonResponse({}));
      })
    );

    renderPage();

    await waitFor(() => expect(screen.getByText("front-desk-1")).toBeInTheDocument());
    expect(screen.getByText("Enabled")).toBeInTheDocument();
    // ALV-N033 (brief 7): the MFA column says "Not set up" (an older server without mfaState falls back to mfaEnabled)
    expect(screen.getByText("Not set up")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("shows an empty state, not a blank table, when there are no users", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes("/api/auth/permissions")) {
          return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers"] })));
        }
        if (String(url).includes("/api/auth/users")) {
          return Promise.resolve(jsonResponse([]));
        }
        return Promise.resolve(jsonResponse({}));
      })
    );

    renderPage();

    await waitFor(() => expect(screen.getByText("No users yet")).toBeInTheDocument());
    vi.unstubAllGlobals();
  });
});

describe("AdminUsersPage linked staff profile (ALV-N020, F-021)", () => {
  it("shows the staff profile linked to each account, marking an inactive one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Admin", permissions: ["ManageUsers"] })));
        if (String(url).includes("/api/auth/users")) {
          return Promise.resolve(
            jsonResponse([
              { id: "1", username: "dentist1", role: "Dentist", isDisabled: true, mfaEnabled: false, sessionTimeoutMinutes: 30, createdAtUtc: new Date().toISOString(), linkedStaffDisplayName: "Dr. Dana", linkedStaffIsActive: false },
              { id: "2", username: "billing1", role: "Billing", isDisabled: false, mfaEnabled: false, sessionTimeoutMinutes: 30, createdAtUtc: new Date().toISOString(), linkedStaffDisplayName: null, linkedStaffIsActive: null },
            ])
          );
        }
        return Promise.resolve(jsonResponse({}));
      })
    );

    renderPage();

    await waitFor(() => expect(screen.getByText("Dr. Dana (inactive)")).toBeInTheDocument());
    expect(screen.getByRole("columnheader", { name: "Staff profile" })).toBeInTheDocument();
    expect(screen.getByText("None")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("ALV-N027 (U-053): the signed-in account's own Disable is off and says why; every other account keeps its Disable", async () => {
    const row = (id: string, username: string) => ({ id, username, role: "Admin", isDisabled: false, mfaEnabled: false, sessionTimeoutMinutes: 30, createdAtUtc: new Date().toISOString(), linkedStaffDisplayName: null, linkedStaffIsActive: null });
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
      if (String(url).includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ username: "me.admin", role: "Admin", permissions: ["ManageUsers", "ManageAccountStatus"] })));
      if (String(url).includes("/api/auth/users")) return Promise.resolve(jsonResponse([row("1", "me.admin"), row("2", "other.admin")]));
      return Promise.resolve(jsonResponse({}));
    }));
    renderPage();
    await waitFor(() => expect(screen.getByText("other.admin")).toBeInTheDocument());
    const [own, other] = screen.getAllByRole("button", { name: "Disable" });
    expect(own).toBeDisabled();
    expect(own).toHaveAccessibleDescription("You cannot disable your own account.");
    expect(screen.getByText("You cannot disable your own account.")).toBeVisible();
    expect(other).toBeEnabled();
    expect(other).not.toHaveAttribute("aria-describedby");
    vi.unstubAllGlobals();
  });
});
