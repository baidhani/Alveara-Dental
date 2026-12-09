import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { FormField } from "../components/FormField";
import { Button } from "../components/Button";
import { LoadingState } from "../components/StatePatterns";
import { useAuth } from "../contexts/AuthContext";
import { verifyMfaRecovery, verifyOutcome } from "../services/mfaRecoveryApi";
import "./LoginPage.css";

/**
 * ALV-N033 (U-051, brief 4.4 and 7): the employee's "Enter your recovery code" screen. The route guard sends a session here while the server's recovery
 * gate holds it; the server refuses every other route for this session until the code is verified. A correct code signs out every other session and
 * binds this one; the identity is re-read and the guards then open the authenticator setup (/enroll-mfa). The code is held only in this page's state.
 */
export function MfaRecoveryVerifyPage() {
  const { state, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.kind === "loading") return <LoadingState label="Checking your session…" />;
  if (state.kind === "signed-out") return <Navigate to="/login" replace />;
  // the password gate clears first (brief 4.6); a session that is not held by the recovery gate has nothing to do here
  if (state.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (!state.mustVerifyMfaRecovery) return <Navigate to="/" replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (code.trim() === "") return setError("Enter the recovery code.");
    setSubmitting(true);
    try {
      await verifyMfaRecovery(code.trim());
      setCode("");
      await refresh();
      navigate("/enroll-mfa", { replace: true });
    } catch (err) {
      setCode("");
      const outcome = verifyOutcome(err);
      if (outcome.kind === "refresh") {
        await refresh();
        navigate("/", { replace: true });
      } else {
        setError(outcome.text);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="alv-login">
      <PageHeader
        title="Enter your recovery code"
        description="An administrator reset the authenticator app for your account. Enter the recovery code they gave you in person, then set up your authenticator app again."
      />
      {error && (
        <div className="alv-login__banner alv-login__banner--danger" role="alert">
          {error}
        </div>
      )}
      <form className="alv-login__form" onSubmit={handleSubmit} noValidate>
        <FormField label="Recovery code" name="recoveryCode" autoComplete="off" spellCheck={false} required value={code}
          hint="12 letters and numbers, for example K7MP-V4TX-9RDC. The dashes are optional." onChange={(e) => setCode(e.target.value)} disabled={submitting} />
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? "Checking…" : "Continue"}
        </Button>
        <Button type="button" onClick={() => void logout()} disabled={submitting}>
          Sign out
        </Button>
      </form>
      <p className="alv-form-field__hint">
        Using the code signs you out of every other browser and device. Recovery started in one browser must be finished there within 30 minutes; if it is
        not, ask your administrator for a new code.
      </p>
    </div>
  );
}
