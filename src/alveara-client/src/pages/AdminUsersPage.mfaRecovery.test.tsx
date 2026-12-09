import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AdminUsersPage } from "./AdminUsersPage";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationProvider } from "../components/Notification";
import { signedInSession } from "../test/signedInSession";
import { HANDOFF_INSTRUCTION } from "./MfaRecoveryDialog";
import { MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR } from "./mfaRecoveryRules";

// ALV-N033 (U-051, brief 7): Security Administration's MFA column, the Reset MFA / Issue new recovery code actions, and both dialogs with the one-time code.
// Mocked API; presentation only (the server re-checks every rule).

const CODE = "K7MP-V4TX-9RDC";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const base = { isDisabled: false, sessionTimeoutMinutes: 30, createdAtUtc: "2026-01-01T00:00:00Z", accountKind: "Staff" };
const USERS = [
  { ...base, id: "a-self", username: "office-admin", role: "Admin", mfaEnabled: true, mfaState: "Enabled", linkedStaffDisplayName: "Olive Admin" },
  { ...base, id: "a-da", username: "deploy", role: "Admin", mfaEnabled: true, mfaState: "Enabled", accountKind: "DeploymentAdministrator" },
  { ...base, id: "a-other-admin", username: "second-admin", role: "Admin", mfaEnabled: true, mfaState: "Enabled", linkedStaffDisplayName: "Sam Second" },
  { ...base, id: "a-hyg", username: "hyg", role: "Hygienist", mfaEnabled: true, mfaState: "Enabled", linkedStaffDisplayName: "Hana Hyg" },
  { ...base, id: "a-fd", username: "front", role: "FrontDesk", mfaEnabled: false, mfaState: "RecoveryCodeExpiredOrVoid", linkedStaffDisplayName: "Fran Front" },
  { ...base, id: "a-bill", username: "billing", role: "Billing", mfaEnabled: false, mfaState: "NotSetUp", linkedStaffDisplayName: "Bea Bill" },
];

interface Stub {
  permissions?: string[];
  actorHasMfa?: boolean;
  reset?: () => Response;
  reissue?: () => Response;
}

function stub({ permissions = ["ManageUsers", "ResetAccountMfa"], actorHasMfa = true, reset, reissue }: Stub = {}) {
  const posts: { url: string; body: unknown }[] = [];
  const users = USERS.map((u) => (u.id === "a-self" ? { ...u, mfaEnabled: actorHasMfa, mfaState: actorHasMfa ? "Enabled" : "NotSetUp" } : u));
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ username: "office-admin", role: "Admin", permissions, accountKind: "Staff" })));
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
    if (u.includes("/api/auth/users")) return Promise.resolve(jsonResponse(users));
    if (u.includes("/api/practice-owner")) return Promise.resolve(jsonResponse({ owner: null }));
    if (init?.method === "POST") posts.push({ url: u, body: JSON.parse(String(init.body)) });
    if (u.includes("/mfa/reset")) return Promise.resolve(reset ? reset() : jsonResponse({ changed: true, recoveryCode: CODE, expiresAtUtc: "2026-12-10T18:00:00Z" }));
    if (u.includes("/mfa/recovery/reissue")) return Promise.resolve(reissue ? reissue() : jsonResponse({ recoveryCode: CODE, expiresAtUtc: "2026-12-10T18:00:00Z" }));
    return Promise.resolve(jsonResponse({}));
  }));
  return posts;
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

const row = (username: string) => screen.getByText(username).closest("tr")!;

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, submit: string) {
  const dialog = screen.getByRole("dialog");
  await user.selectOptions(within(dialog).getByLabelText("Reason"), "DeviceLostOrStolen");
  await user.selectOptions(within(dialog).getByLabelText("How you verified the employee"), "InPersonPhotoId");
  await user.type(within(dialog).getByLabelText(/Your password/), "admin-password");
  await user.type(within(dialog).getByLabelText(/Authenticator code/), "123456");
  await user.click(within(dialog).getByRole("button", { name: submit }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ALV-N033 Security Administration: MFA state and actions", () => {
  it("shows each account's MFA state and offers the right action on the right rows", async () => {
    stub();
    renderPage();
    await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());

    // the fourth cell is the MFA column (the Status column also says "Enabled")
    const mfaCell = (username: string) => row(username).querySelectorAll("td")[3];
    expect(mfaCell("hyg")).toHaveTextContent(/^Enabled$/);
    expect(mfaCell("front")).toHaveTextContent(/^Recovery code expired or void$/);
    expect(mfaCell("billing")).toHaveTextContent(/^Not set up$/);

    expect(within(row("hyg")).getByRole("button", { name: "Reset MFA for hyg" })).toBeEnabled();
    expect(within(row("front")).getByRole("button", { name: "Issue new recovery code for front" })).toBeEnabled();
    expect(within(row("billing")).queryByRole("button", { name: /MFA|recovery code/ })).toBeNull();
    // hidden on the actor's own row and on the Deployment Administrator's
    expect(within(row("office-admin")).queryByRole("button", { name: /Reset MFA/ })).toBeNull();
    expect(within(row("deploy")).queryByRole("button", { name: /Reset MFA/ })).toBeNull();
    // disabled with the reason on another Administrator's row (the actor is not the Deployment Administrator)
    const adminButton = within(row("second-admin")).getByRole("button", { name: "Reset MFA for second-admin" });
    expect(adminButton).toBeDisabled();
    expect(adminButton).toHaveAccessibleDescription(MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR);
  });

  it("offers no MFA action without the permission, or when the actor has no authenticator of their own", async () => {
    for (const s of [{ permissions: ["ManageUsers"] }, { actorHasMfa: false }]) {
      stub(s);
      const { unmount } = renderPage();
      await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());
      expect(screen.queryByRole("button", { name: /Reset MFA|Issue new recovery code/ })).toBeNull();
      unmount();
      vi.unstubAllGlobals();
    }
  });

  it("Reset MFA: states the consequences, checks the form, sends the exact body, and shows the code once until the handover is confirmed", async () => {
    const posts = stub();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const logs = [vi.spyOn(console, "log"), vi.spyOn(console, "info"), vi.spyOn(console, "warn"), vi.spyOn(console, "error"), vi.spyOn(console, "debug")];
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());

    await user.click(within(row("hyg")).getByRole("button", { name: "Reset MFA for hyg" }));
    const dialog = screen.getByRole("dialog", { name: "Reset MFA" });
    expect(within(dialog).getByText(/Hana Hyg \(hyg\)/)).toBeInTheDocument();
    expect(within(dialog).getByText(/stop working at once/)).toBeInTheDocument();
    expect(within(dialog).getByText(/signed out everywhere/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Reset MFA" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Choose a reason and how you verified the employee in person.");
    expect(posts).toEqual([]);

    await fillAndSubmit(user, "Reset MFA");
    const codeDialog = await screen.findByRole("dialog", { name: "One-time recovery code" });
    expect(posts).toEqual([{ url: "/api/auth/a-hyg/mfa/reset",
      body: { currentPassword: "admin-password", mfaCode: "123456", reasonCode: "DeviceLostOrStolen", verificationMethod: "InPersonPhotoId" } }]);
    expect(within(codeDialog).getByTestId("mfa-recovery-code")).toHaveTextContent(CODE);
    expect(within(codeDialog).getByText(HANDOFF_INSTRUCTION)).toBeInTheDocument();
    expect(within(codeDialog).queryByRole("button", { name: /copy|print/i })).toBeNull();
    // the copy event is cancelled on the code
    const copy = new Event("copy", { bubbles: true, cancelable: true });
    within(codeDialog).getByTestId("mfa-recovery-code").dispatchEvent(copy);
    expect(copy.defaultPrevented).toBe(true);
    // not dismissible: Escape keeps it; Done waits for the handover confirmation
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "One-time recovery code" })).toBeInTheDocument();
    const done = within(codeDialog).getByRole("button", { name: "Done, hide the code" });
    expect(done).toBeDisabled();
    await user.click(within(codeDialog).getByRole("checkbox", { name: /given this code to the employee in person/ }));
    await user.click(done);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText(CODE)).toBeNull();

    // never stored in the browser or logged
    for (const call of setItem.mock.calls) expect(JSON.stringify(call)).not.toMatch(/K7MP|admin-password|123456/);
    for (const spy of logs) for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toMatch(/K7MP|admin-password|123456/);
  });

  it("Issue new recovery code: its own dialog and route", async () => {
    const posts = stub();
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("front")).toBeInTheDocument());
    await user.click(within(row("front")).getByRole("button", { name: "Issue new recovery code for front" }));
    const dialog = screen.getByRole("dialog", { name: "Issue new recovery code" });
    expect(within(dialog).getByText(/recovery code given earlier stops working/)).toBeInTheDocument();
    await fillAndSubmit(user, "Issue new code");
    expect(await screen.findByRole("dialog", { name: "One-time recovery code" })).toBeInTheDocument();
    expect(posts[0].url).toBe("/api/auth/a-fd/mfa/recovery/reissue");
  });

  it("a refusal is shown in the dialog in DentalKeep words and clears the password and the authenticator code", async () => {
    stub({ reset: () => jsonResponse({ error: "invalid_mfa_code", message: "x" }, 403) });
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());
    await user.click(within(row("hyg")).getByRole("button", { name: "Reset MFA for hyg" }));
    await fillAndSubmit(user, "Reset MFA");
    const dialog = screen.getByRole("dialog", { name: "Reset MFA" });
    await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent("That authenticator code is not correct. Recovery codes are not accepted here."));
    expect(within(dialog).getByLabelText(/Your password/)).toHaveValue("");
    expect(within(dialog).getByLabelText(/Authenticator code/)).toHaveValue("");
    expect(within(dialog).getByLabelText("Reason")).toHaveValue("DeviceLostOrStolen");
  });

  it("a target-rule refusal names the rule", async () => {
    stub({ reset: () => jsonResponse({ error: "account_target_not_allowed", rule: "mfa_reset_requires_deployment_administrator" }, 403) });
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());
    await user.click(within(row("hyg")).getByRole("button", { name: "Reset MFA for hyg" }));
    await fillAndSubmit(user, "Reset MFA");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR));
  });

  it("an account already in recovery: no code, the dialog closes and says no change was made", async () => {
    stub({ reset: () => jsonResponse({ changed: false }) });
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());
    await user.click(within(row("hyg")).getByRole("button", { name: "Reset MFA for hyg" }));
    await fillAndSubmit(user, "Reset MFA");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("Hana Hyg (hyg) is already in MFA recovery. This request made no change. The code given earlier may have expired, been voided or been used; if a replacement is needed, use Issue new recovery code.")).toBeInTheDocument();
    expect(screen.queryByText(/still works/)).toBeNull();
  });

  it("keyboard: the action opens from the keyboard, focus starts inside the dialog, and Escape closes a clean dialog", async () => {
    stub();
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(screen.getByText("hyg")).toBeInTheDocument());
    const opener = within(row("hyg")).getByRole("button", { name: "Reset MFA for hyg" });
    opener.focus();
    await user.keyboard("{Enter}");
    const dialog = screen.getByRole("dialog", { name: "Reset MFA" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
