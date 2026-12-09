import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { FormField } from "../components/FormField";
import { Button } from "../components/Button";
import { LoadingState, ErrorState } from "../components/StatePatterns";
import { useAuth } from "../contexts/AuthContext";
import { ApiError, confirmMfa, enrollMfa, getMyPermissions } from "../services/authApi";
import type { MfaEnrollmentResult } from "../services/authApi";
import { accountFromLink, copyableKey, groupKey, svgDataUrl } from "./mfaProvisioningDisplay";
import "./LoginPage.css";
import "./MfaSettingsPage.css";

type PageState =
  | { kind: "loading" }
  | { kind: "signed-out" } // not an error - just needs to sign in first
  | { kind: "error" }
  | { kind: "idle" } // no enrollment in progress
  | { kind: "step-up-required" } // replacing an active factor: ask for current password first
  | { kind: "enrolling"; enrollment: MfaEnrollmentResult } // secret/codes shown, awaiting confirmation code
  | { kind: "confirmed" };

/**
 * ALV-001-C01's MFA enrollment/replacement screen (review finding ALV-001-C01-R01-05). Starting
 * enrollment never disables an already-active factor server-side (see AccountService's pending-
 * enrollment model) - this page reflects that: the secret/recovery codes shown here are inert
 * until the confirmation code below is submitted, and leaving this page without confirming costs
 * nothing.
 */
/** ALV-N030-C02 (brief 19.5 item 5): the notice for a Deployment Administrator the server requires to enrol (exact wording from the brief). */
export const MFA_REQUIRED_NOTICE = "Your Deployment Administrator account must set up multi-factor authentication before you continue.";
/** ALV-N033 (brief 7): the notice for a staff account whose MFA an administrator reset (it has entered the recovery code and now sets up a new app). */
export const MFA_RECOVERY_NOTICE = "An administrator reset your multi-factor authentication. Set up your authenticator app again before you continue. Finish within 30 minutes of entering your recovery code.";

/** ALV-N033: enrolment refused because this session is not (or no longer) the one bound by the recovery code, or the account changed meanwhile. */
const RECOVERY_ENROLMENT_ERRORS: Record<string, string> = {
  mfa_recovery_verification_required:
    "This setup can no longer be finished here: the 30 minutes after your recovery code have passed, or recovery was restarted. Ask your administrator for a new recovery code.",
  mfa_enrollment_state_changed: "Your account changed while you were setting up the authenticator app. Start again.",
};

/**
 * `standalone`: rendered at /enroll-mfa, outside the app shell (the required enrolment). It then offers Sign out, and Continue once MFA is confirmed.
 */
export function MfaSettingsPage({ standalone = false }: { standalone?: boolean } = {}) {
  const [state, setState] = useState<PageState>({ kind: "loading" });
  const [currentPassword, setCurrentPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copyMessage, setCopyMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const { state: auth, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const required = auth.kind === "signed-in" && auth.mustEnrollMfa === true;
  const requiredNotice = auth.kind === "signed-in" && auth.accountKind === "DeploymentAdministrator" ? MFA_REQUIRED_NOTICE : MFA_RECOVERY_NOTICE;

  useEffect(() => {
    (async () => {
      try {
        const permissions = await getMyPermissions();
        if (permissions === null) {
          setState({ kind: "signed-out" });
          return;
        }
        // MFA-enabled state isn't in the permissions payload; deriving it from a fresh enroll
        // attempt would be wrong (that starts a replacement) - instead this page starts "idle"
        // and lets the user choose to begin enrollment, at which point the server tells us via
        // current_password_required whether a factor is already active.
        setState({ kind: "idle" });
      } catch {
        setState({ kind: "error" });
      }
    })();
  }, []);

  async function handleBeginEnrollment(event?: FormEvent, passwordOverride?: string) {
    event?.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const enrollment = await enrollMfa(passwordOverride);
      setCopyMessage(null);
      setState({ kind: "enrolling", enrollment });
    } catch (err) {
      if (err instanceof ApiError && err.code === "current_password_required") {
        setState({ kind: "step-up-required" });
      } else if (err instanceof ApiError && err.code === "invalid_current_password") {
        setError("That password isn't correct.");
      } else if (err instanceof ApiError && RECOVERY_ENROLMENT_ERRORS[err.code]) {
        setError(RECOVERY_ENROLMENT_ERRORS[err.code]);
      } else {
        setError("Could not start MFA enrollment. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ALV-N030-C02: never silent - either "Key copied" or an explicit instruction to copy by hand (clipboard blocked or unavailable).
  async function handleCopyKey(base32: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(copyableKey(base32));
      setCopyMessage({ ok: true, text: "Key copied" });
    } catch {
      setCopyMessage({ ok: false, text: "Could not copy. Select the key and copy it yourself." });
    }
  }

  async function handleConfirm(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await confirmMfa(code);
      await refresh();
      setState({ kind: "confirmed" });
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "invalid_mfa_code"
          ? "That code isn't valid. Check the time on your authenticator app and try again."
          : err instanceof ApiError && RECOVERY_ENROLMENT_ERRORS[err.code]
            ? RECOVERY_ENROLMENT_ERRORS[err.code]
            : "Could not confirm MFA. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="alv-login alv-mfa-page">
      <PageHeader
        title="Multi-factor authentication"
        description="Add or replace the authenticator app used to sign in. No network access is required to use it."
      />

      {required && (
        <div className="alv-login__banner alv-login__banner--warning" role="status" data-testid="mfa-required-notice">
          {requiredNotice}
        </div>
      )}

      {/* ALV-N033: a session still held by the recovery gate enters the recovery code first (the server refuses enrolment until it does) */}
      {auth.kind === "signed-in" && auth.mustVerifyMfaRecovery && <Navigate to="/verify-mfa-recovery" replace />}
      {state.kind === "loading" && <LoadingState label="Loading…" />}
      {state.kind === "signed-out" && <Navigate to="/login?reason=expired" replace />}
      {state.kind === "error" && <ErrorState title="Could not load MFA settings" />}

      {error && (
        <div className="alv-login__banner alv-login__banner--danger" role="alert">
          {error}
        </div>
      )}

      {state.kind === "idle" && (
        <>
          {/* ALV-N030-C02 (brief 19.3 item 6, R17): static first-screen guidance. App names are plain text: free apps only, no links or logos. */}
          <section className="alv-mfa-help" aria-labelledby="mfa-help-heading" data-testid="mfa-help">
            <h2 id="mfa-help-heading" className="alv-mfa-help__heading">How it works</h2>
            <p>After you set this up, signing in needs your password and a 6-digit code from an app on your phone.</p>
            <p>Free authenticator apps that work with DentalKeep include Microsoft Authenticator, Google Authenticator and 2FAS.</p>
            <ol className="alv-mfa-help__steps">
              <li>Install an authenticator app on your phone.</li>
              <li>Click &quot;Set up an authenticator app&quot; and scan the QR code that appears.</li>
              <li>Type the 6-digit code the app shows and click Confirm, then keep the recovery codes somewhere safe.</li>
            </ol>
          </section>
          <Button variant="primary" onClick={() => handleBeginEnrollment()} disabled={submitting}>
            Set up an authenticator app
          </Button>
        </>
      )}

      {state.kind === "step-up-required" && (
        <>
          <p>An MFA factor is already active on this account. Enter your current password to replace it.</p>
          <form
            className="alv-login__form"
            onSubmit={(e) => {
              e.preventDefault();
              handleBeginEnrollment(undefined, currentPassword);
            }}
          >
            <FormField
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={submitting}
            />
            <Button type="submit" variant="primary" disabled={submitting}>
              Continue
            </Button>
          </form>
        </>
      )}

      {state.kind === "enrolling" && (
        <div className="alv-mfa-enroll">
          <p>
            Scan this QR code with your authenticator app. If you cannot scan it, type the key below.
            Your existing factor (if any) stays active until you confirm below.
          </p>
          <img
            className="alv-mfa-enroll__qr"
            data-testid="mfa-qr"
            src={svgDataUrl(state.enrollment.qrSvg)}
            alt="QR code for your authenticator app"
            width={200}
            height={200}
          />
          {(() => {
            const who = accountFromLink(state.enrollment.otpauthUri);
            return who ? (
              <dl className="alv-mfa-enroll__account" data-testid="mfa-account">
                <dt>Issuer</dt>
                <dd>{who.issuer}</dd>
                <dt>Account</dt>
                <dd>{who.account}</dd>
              </dl>
            ) : null;
          })()}
          <p className="alv-mfa-enroll__secret" data-testid="mfa-secret">
            {groupKey(state.enrollment.base32Secret)}
          </p>
          <Button variant="secondary" onClick={() => handleCopyKey(state.enrollment.base32Secret)}>
            Copy key
          </Button>
          {copyMessage && (
            <p
              className={copyMessage.ok ? "alv-mfa-enroll__copy-ok" : "alv-mfa-enroll__copy-failed"}
              role={copyMessage.ok ? "status" : "alert"}
              data-testid="mfa-copy-message"
            >
              {copyMessage.text}
            </p>
          )}
          <p>Save these one-time recovery codes somewhere safe - each works once if you lose access to the app:</p>
          <ul className="alv-mfa-enroll__codes" data-testid="mfa-recovery-codes">
            {state.enrollment.recoveryCodes.map((rc) => (
              <li key={rc}>{rc}</li>
            ))}
          </ul>

          <form className="alv-login__form" onSubmit={handleConfirm}>
            <FormField
              label="Enter the current code from your authenticator app"
              name="code"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={submitting}
            />
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Confirming…" : "Confirm"}
            </Button>
          </form>
        </div>
      )}

      {state.kind === "confirmed" && (
        <div className="alv-login__banner alv-login__banner--success">
          MFA is now active on your account.
        </div>
      )}

      {standalone && state.kind === "confirmed" && !required && (
        <Button variant="primary" onClick={() => navigate("/", { replace: true })}>
          Continue
        </Button>
      )}
      {standalone && state.kind !== "confirmed" && (
        <Button type="button" onClick={() => void logout()} disabled={submitting}>
          Sign out
        </Button>
      )}
    </div>
  );
}
