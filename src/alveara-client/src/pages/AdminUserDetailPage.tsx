import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SafeLink } from "../components/SafeLink";
import { LoadingState, ErrorState } from "../components/StatePatterns";
import { PermissionDenied } from "../components/PermissionDenied";
import { FormField } from "../components/FormField";
import { Button } from "../components/Button";
import { useNotifications } from "../components/Notification";
import { useAuth } from "../contexts/AuthContext";
import {
  ApiError,
  changeRole,
  issuePasswordReset,
  listUsers,
  reissueTemporaryPassword,
  revokeSessions,
  setEnabled,
  setSessionTimeout,
} from "../services/authApi";
import type { AdminUserSummary } from "../services/authApi";
import { PresentationAdministratorControl } from "./PresentationAdministratorControl";
import { getPracticeOwner } from "../services/accountsApi";
import { OWNER_PROTECTED, SELF_DISABLE } from "./configuration/PeopleTabs";
import "./AdminUsersPage.css";
import { showInstant } from "../time/practiceTime";
import { ConfirmDialog } from "../components/surface/ConfirmDialog";
import { ModalDialog } from "../components/surface/ModalDialog";
import { TemporaryPasswordPanel } from "./configuration/StaffMemberDialogs";
import type { IssuedLogin } from "./configuration/StaffMemberDialogs";
import { useDateFormat } from "../time/dateFormat";

/** ALV-N027 (Amendment A2): why Reissue is not offered, or null when it is. Mirrors the server's refusals; the server decides regardless. */
export function reissueUnavailableReason(user: AdminUserSummary): string | null {
  if (user.accountKind === "DeploymentAdministrator") return "The Deployment Administrator is recovered from the server console.";
  if (user.isDisabled) return "Enable this account before reissuing its temporary password.";
  if (!user.mustChangePassword) return "This person has already chosen their own password. Use Issue password reset instead.";
  return null;
}

/** ALV-N027 (Amendment A2): the onboarding line on User details, from the server's expiry. */
export function onboardingStatus(user: AdminUserSummary, nowMs: number = Date.now()): string {
  if (!user.mustChangePassword) return "Complete";
  const expires = user.temporaryPasswordExpiresAtUtc;
  if (!expires) return "Waiting for the first password change";
  return Date.parse(expires) <= nowMs
    ? `Temporary password expired on ${showInstant(expires)}`
    : `Waiting for the first password change; the temporary password stops working on ${showInstant(expires)}`;
}

const ROLES = ["Dentist", "Hygienist", "Assistant", "FrontDesk", "Billing", "OfficeManager", "Admin"];

type PageState =
  | { kind: "loading" }
  | { kind: "permission-denied" }
  | { kind: "error" }
  | { kind: "not-found" }
  | { kind: "loaded"; user: AdminUserSummary };

interface LocationState {
  user?: AdminUserSummary;
}

/**
 * ALV-001-C01's user-detail workflow (review finding ALV-001-C01-R01-05): a single account's
 * full state, plus the same role/enable/reset/revoke actions AdminUsersPage offers, plus the
 * authorized session-timeout configuration control the story requires and R01 was missing
 * entirely. There is no single-user GET endpoint, so this refetches the list and finds the
 * matching row when reached directly (no location.state) - not the most efficient shape, but a
 * real, honest fetch rather than a client-only cache assumption.
 */
export function AdminUserDetailPage() {
  useDateFormat();
  const { userId } = useParams<{ userId: string }>();
  const location = useLocation();
  const [state, setState] = useState<PageState>(() => {
    const stateUser = (location.state as LocationState | null)?.user;
    return stateUser ? { kind: "loaded", user: stateUser } : { kind: "loading" };
  });
  const [timeoutInput, setTimeoutInput] = useState("");
  const [confirmReissue, setConfirmReissue] = useState(false);
  const [reissuing, setReissuing] = useState(false);
  const [issued, setIssued] = useState<IssuedLogin | null>(null);   // held only in this page's memory, never stored
  const { notify } = useNotifications();
  const { hasPermission, state: auth } = useAuth();
  // ALV-N030-C01 (brief 18.8, E3/E5): the owner's role and enabled state are locked here too; the server refuses regardless
  const [ownerName, setOwnerName] = useState<string | null>(null);
  const canReadOwner = hasPermission("ManageUsers");
  useEffect(() => {
    if (!canReadOwner) return;
    let cancelled = false;
    getPracticeOwner()
      .then((r) => { if (!cancelled) setOwnerName(r.owner?.displayName ?? null); })
      .catch((err) => console.warn("Reading the Practice Owner failed; the server still protects the owner's account", err));
    return () => { cancelled = true; };
  }, [canReadOwner]);
  const isOwner = state.kind === "loaded" && ownerName !== null && state.user.linkedStaffDisplayName === ownerName;
  // ALV-N027 (U-053): this is the signed-in account itself (usernames are unique); it cannot be disabled here, and the server refuses regardless
  const isSelf = state.kind === "loaded" && auth.kind === "signed-in" && state.user.username === auth.username;

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const users = await listUsers();
      const user = users.find((u) => u.id === userId);
      setState(user ? { kind: "loaded", user } : { kind: "not-found" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setState({ kind: "permission-denied" });
      } else {
        setState({ kind: "error" });
      }
    }
  }, [userId]);

  useEffect(() => {
    if (state.kind === "loading") load();
  }, [state.kind, load]);

  useEffect(() => {
    if (state.kind === "loaded") setTimeoutInput(String(state.user.sessionTimeoutMinutes));
  }, [state]);

  async function handleRoleChange(role: string) {
    if (!userId) return;
    try {
      await changeRole(userId, role);
      notify("success", "Role updated.");
      await load();
    } catch {
      notify("danger", "Could not update the role.");
    }
  }

  async function handleToggleEnabled(isDisabled: boolean) {
    if (!userId) return;
    try {
      await setEnabled(userId, isDisabled);
      notify("success", isDisabled ? "Account enabled." : "Account disabled.");
      await load();
    } catch {
      notify("danger", "Could not update the account's status.");
    }
  }

  async function handleIssueReset() {
    if (!userId) return;
    try {
      const { token } = await issuePasswordReset(userId);
      notify("info", `Reset code for the user: ${token}`);
    } catch {
      notify("danger", "Could not issue a reset code.");
    }
  }

  async function handleReissue(confirmed: boolean) {
    if (!confirmed || !userId || state.kind !== "loaded") { setConfirmReissue(false); return; }
    setReissuing(true);
    try {
      const r = await reissueTemporaryPassword(userId);
      setIssued({ displayName: state.user.linkedStaffDisplayName ?? state.user.username, username: state.user.username, temporaryPassword: r.temporaryPassword,
        expiresAtUtc: r.temporaryPasswordExpiresAtUtc });
      await load();
    } catch (err) {
      notify("danger", err instanceof ApiError && err.message ? err.message : "Could not reissue the temporary password.");
    } finally {
      setReissuing(false);
      setConfirmReissue(false);
    }
  }

  async function handleRevokeSessions() {
    if (!userId) return;
    try {
      await revokeSessions(userId);
      notify("success", "All sessions revoked for this account.");
    } catch {
      notify("danger", "Could not revoke sessions.");
    }
  }

  async function handleSetTimeout(event: FormEvent) {
    event.preventDefault();
    if (!userId) return;
    const minutes = Number(timeoutInput);
    try {
      await setSessionTimeout(userId, minutes);
      notify("success", "Session timeout updated.");
      await load();
    } catch (err) {
      notify("danger", err instanceof ApiError && err.code === "invalid_session_timeout" ? "Session timeout must be between 5 and 1440 minutes." : "Could not update the session timeout.");
    }
  }

  const canManageRoles = hasPermission("ManageRoles");
  const canManageStatus = hasPermission("ManageAccountStatus");
  const canIssueResets = hasPermission("IssuePasswordResets");
  const canRevokeSessions = hasPermission("RevokeSessions");

  return (
    <>
      {/* ALV-N027 (F-018): a way back to the list in every state (loaded, not found, refused) */}
      <PageHeader title="User details" actions={<SafeLink to="/admin/users" className="alv-workspace__link">Back to users</SafeLink>} />

      {state.kind === "loading" && <LoadingState label="Loading user…" />}
      {state.kind === "permission-denied" && <PermissionDenied requiredPermission="ManageUsers" />}
      {state.kind === "error" && <ErrorState title="Could not load this user" action={<Button onClick={load}>Retry</Button>} />}
      {state.kind === "not-found" && <ErrorState title="User not found" description="This account may have been removed." />}

      {state.kind === "loaded" && (
        <div className="alv-admin-users">
          <dl>
            <dt>Username</dt>
            <dd>{state.user.username}</dd>
            <dt>Role</dt>
            <dd>
              {canManageRoles ? (
                <select aria-label="Role" value={state.user.role} onChange={(e) => handleRoleChange(e.target.value)} disabled={isOwner && state.user.role === "Admin"}
                  title={isOwner && state.user.role === "Admin" ? "Practice Owner: must stay Administrator. Transfer the Practice Owner designation first." : undefined}>
                  {!ROLES.includes(state.user.role) && <option value={state.user.role}>{state.user.role}</option>}
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              ) : (
                state.user.role
              )}
            </dd>
            <dt>Status</dt>
            <dd>
              <span className={`alv-status-badge${state.user.isDisabled ? " alv-status-badge--disabled" : " alv-status-badge--enabled"}`}>
                {state.user.isDisabled ? "Disabled" : "Enabled"}
              </span>
            </dd>
            <dt>Initial password setup</dt>
            <dd data-testid="onboarding-status">{onboardingStatus(state.user)}</dd>
            <dt>MFA</dt>
            <dd>{state.user.mfaEnabled ? "Enabled" : "Not enabled"}</dd>
            <dt>Created</dt>
            <dd>{showInstant(state.user.createdAtUtc)}</dd>
          </dl>

          <div className="alv-admin-users__actions">
            {canManageStatus && (
              <Button variant="secondary" onClick={() => handleToggleEnabled(state.user.isDisabled)} disabled={(isOwner || isSelf) && !state.user.isDisabled}
                aria-describedby={isSelf && !state.user.isDisabled ? "alv-self-disable" : undefined}>
                {state.user.isDisabled ? "Enable" : "Disable"}
              </Button>
            )}
            {canManageStatus && isSelf && !state.user.isDisabled && <p id="alv-self-disable" className="alv-form-field__hint">{SELF_DISABLE}</p>}
            {isOwner && <p className="alv-form-field__hint">{OWNER_PROTECTED}</p>}
            {canIssueResets && (
              <Button variant="secondary" onClick={() => setConfirmReissue(true)} disabled={reissueUnavailableReason(state.user) !== null || reissuing}
                aria-describedby={reissueUnavailableReason(state.user) ? "alv-reissue-unavailable" : undefined}>
                Reissue temporary password
              </Button>
            )}
            {canIssueResets && reissueUnavailableReason(state.user) && (
              <p id="alv-reissue-unavailable" className="alv-form-field__hint">{reissueUnavailableReason(state.user)}</p>
            )}
            {canIssueResets && (
              <Button variant="secondary" onClick={handleIssueReset} aria-describedby="alv-reset-explained">
                Issue password reset
              </Button>
            )}
            {canIssueResets && (
              <p id="alv-reset-explained" className="alv-form-field__hint">A password reset gives a one-hour code the person uses to choose their own permanent password.</p>
            )}
            {canRevokeSessions && (
              <Button variant="danger" onClick={handleRevokeSessions}>
                Revoke sessions
              </Button>
            )}
          </div>

          {/* ALV-N027 S3-11 (Amendment A4 R03, F1, row 70b): one modal dialog - the question, then (D-5, a step of the same dialog) the password shown once */}
          {issued ? (
            <ModalDialog open title="Temporary password reissued" dismissible={false} onClose={() => setIssued(null)}>
              <TemporaryPasswordPanel issued={issued} onDismiss={() => setIssued(null)} />
            </ModalDialog>
          ) : confirmReissue && (
            <ConfirmDialog title="Reissue the temporary password?" busy={reissuing}
              message="The current temporary password stops working at once, the person is signed out everywhere, and any reset code stops working. The new password is shown once."
              confirmLabel="Reissue" cancelLabel="Cancel" onAnswer={(yes) => void handleReissue(yes)} />
          )}

          {canManageStatus && (
            <form onSubmit={handleSetTimeout} style={{ marginTop: "1.5rem", maxWidth: 320 }}>
              <FormField
                label="Session timeout (minutes)"
                name="sessionTimeoutMinutes"
                type="number"
                min={5}
                max={1440}
                value={timeoutInput}
                onChange={(e) => setTimeoutInput(e.target.value)}
                hint="Between 5 and 1440 minutes (24 hours)."
              />
              <Button type="submit" variant="secondary">
                Update timeout
              </Button>
            </form>
          )}

          {/* ALV-N020-C01: the ordinary, audited grant/revoke path for the sign-in presentation permission. */}
          {hasPermission("ManageUsers") && <PresentationAdministratorControl accountId={state.user.id} username={state.user.username} />}
        </div>
      )}
    </>
  );
}
