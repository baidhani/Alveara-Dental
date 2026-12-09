import { useState } from "react";
import type { ClipboardEvent, FormEvent } from "react";
import { Button } from "../components/Button";
import { FormField } from "../components/FormField";
import { FocusFirstError } from "../components/surface/FocusFirstError";
import { ModalDialog } from "../components/surface/ModalDialog";
import { requestCloseActive } from "../components/surface/useSurface";
import {
  MFA_RESET_REASONS,
  MFA_VERIFICATION_METHODS,
  mfaActionErrorMessage,
  reissueMfaRecoveryCode,
  resetAccountMfa,
} from "../services/mfaRecoveryApi";
import { showInstant } from "../time/practiceTime";
import { useDateFormat } from "../time/dateFormat";
import "./MfaRecoveryDialog.css";

export type MfaRecoveryMode = "reset" | "reissue";

/** The one-time code's instruction (brief 7, exact wording). */
export const HANDOFF_INSTRUCTION = "Give this code to the employee in person. Do not send it by email, text or phone.";

const TEXT: Record<MfaRecoveryMode, { title: string; consequences: string[]; submit: string; busy: string }> = {
  reset: {
    title: "Reset MFA",
    consequences: [
      "Their authenticator app and all their MFA recovery codes stop working at once.",
      "They are signed out everywhere.",
      "You get a one-time recovery code to give them in person. With it and their password they set up a new authenticator app.",
      "Their password, role and whether the account is enabled do not change.",
    ],
    submit: "Reset MFA",
    busy: "Resetting…",
  },
  reissue: {
    title: "Issue new recovery code",
    consequences: [
      "The recovery code given earlier stops working at once, and any recovery they have started ends.",
      "They are signed out everywhere, and any authenticator setup they started is discarded.",
      "You get a new one-time recovery code to give them in person.",
    ],
    submit: "Issue new code",
    busy: "Issuing…",
  },
};

interface Issued {
  recoveryCode: string;
  expiresAtUtc: string;
}

/**
 * ALV-N033 (U-051, brief 5 and 7): the administrator's Reset MFA and Issue new recovery code dialogs (one component, two modes). The consequences are stated
 * first; then the reason, how the employee was verified in person, and the administrator's own password and authenticator code (fresh step-up). On success
 * the same dialog turns into the one-time code display: it cannot be dismissed, copied or printed, and it closes only after the administrator confirms the
 * code was handed over. The code, the password and the authenticator code live only in this component's state: never stored in the browser, logged or put
 * in a URL, and gone when the dialog unmounts. A refused request clears the password and the authenticator code. The server is the control for every rule.
 *
 * `onClosed(changed)`: the dialog has closed; `changed` is true when the server may have changed the account (the list should be re-read).
 */
export function MfaRecoveryDialog({ mode, accountName, userId, onClosed, onNotice, returnFocusTo }: {
  mode: MfaRecoveryMode;
  accountName: string;
  userId: string;
  onClosed: (changed: boolean) => void;
  /** a message for the page after the dialog closes (for example "already in recovery") */
  onNotice: (message: string) => void;
  /** where focus goes on close when the opener is gone (the list is re-read, so the row's button may have changed) */
  returnFocusTo?: string;
}) {
  useDateFormat();
  const text = TEXT[mode];
  const [reasonCode, setReasonCode] = useState("");
  const [verificationMethod, setVerificationMethod] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [handedOver, setHandedOver] = useState(false);
  const dirty = reasonCode !== "" || verificationMethod !== "" || password !== "" || code !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (reasonCode === "" || verificationMethod === "") return setError("Choose a reason and how you verified the employee in person.");
    if (password === "") return setError("Enter your password.");
    if (code.trim() === "") return setError("Enter the current code from your authenticator app.");
    setBusy(true);
    setAttempted(true);
    const input = { currentPassword: password, mfaCode: code.trim(), reasonCode, verificationMethod };
    try {
      if (mode === "reset") {
        const result = await resetAccountMfa(userId, input);
        if (!result.changed) {
          onNotice(`${accountName} is already in MFA recovery. This request made no change. The code given earlier may have expired, been voided or been used; if a replacement is needed, use Issue new recovery code.`);
          onClosed(true);
          return;
        }
        setIssued({ recoveryCode: result.recoveryCode, expiresAtUtc: result.expiresAtUtc });
      } else {
        const result = await reissueMfaRecoveryCode(userId, input);
        setIssued({ recoveryCode: result.recoveryCode, expiresAtUtc: result.expiresAtUtc });
      }
      setPassword("");
      setCode("");
    } catch (err) {
      setError(mfaActionErrorMessage(err));
      setPassword("");
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  const blockCopy = (e: ClipboardEvent) => e.preventDefault();

  if (issued) {
    return (
      <ModalDialog open title="One-time recovery code" dismissible={false} returnFocusTo={returnFocusTo} onClose={() => onClosed(true)}>
        <section className="alv-mfa-recovery-code" aria-label="One-time recovery code" onCopy={blockCopy} onCut={blockCopy}>
          <p>Recovery code for <strong>{accountName}</strong>:</p>
          <p className="alv-mfa-recovery-code__value" data-testid="mfa-recovery-code">{issued.recoveryCode}</p>
          <p className="alv-login__banner alv-login__banner--warning">{HANDOFF_INSTRUCTION}</p>
          <p data-testid="mfa-recovery-code-expiry">It stops working on {showInstant(issued.expiresAtUtc)}, after it is used once, or after five wrong attempts.</p>
          <p className="alv-form-field__hint">It is shown only now and cannot be viewed again. It cannot be copied or printed. If it is lost, issue a new recovery code.</p>
          <div className="alv-form-field alv-form-field--checkbox">
            <label className="alv-form-field__label">
              <input type="checkbox" checked={handedOver} onChange={(e) => setHandedOver(e.target.checked)} />{" "}
              I have given this code to the employee in person, or noted it to give in person.
            </label>
          </div>
          <div className="alv-config-panel__form-actions">
            <Button variant="primary" disabled={!handedOver} onClick={() => onClosed(true)}>Done, hide the code</Button>
          </div>
        </section>
      </ModalDialog>
    );
  }

  return (
    <ModalDialog open title={text.title} dirty={dirty} busy={busy} returnFocusTo={returnFocusTo} onClose={() => onClosed(attempted)}>
      <FocusFirstError>
        <form onSubmit={submit} noValidate aria-label={text.title}>
          <p>For <strong>{accountName}</strong>:</p>
          <ul className="alv-mfa-recovery__consequences">
            {text.consequences.map((c) => <li key={c}>{c}</li>)}
          </ul>
          {error && <div className="alv-login__banner alv-login__banner--danger" role="alert">{error}</div>}
          <div className="alv-form-field">
            <label className="alv-form-field__label" htmlFor="mfa-recovery-reason">Reason</label>
            <select id="mfa-recovery-reason" className="alv-form-field__input" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} disabled={busy}>
              <option value="">Select…</option>
              {MFA_RESET_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div className="alv-form-field">
            <label className="alv-form-field__label" htmlFor="mfa-recovery-method">How you verified the employee</label>
            <select id="mfa-recovery-method" className="alv-form-field__input" value={verificationMethod} onChange={(e) => setVerificationMethod(e.target.value)} disabled={busy}>
              <option value="">Select…</option>
              {MFA_VERIFICATION_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <p className="alv-form-field__hint">Only reset MFA for someone you have confirmed in person.</p>
          </div>
          <FormField label="Your password" name="currentPassword" type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} disabled={busy} />
          <FormField label="Authenticator code" name="mfaCode" autoComplete="one-time-code" required value={code}
            onChange={(e) => setCode(e.target.value)} disabled={busy} hint="The current code from your authenticator app. Recovery codes are not accepted here." />
          <div className="alv-config-panel__form-actions">
            <Button type="submit" variant="danger" disabled={busy}>{busy ? text.busy : text.submit}</Button>
            <Button type="button" onClick={() => requestCloseActive(() => onClosed(attempted))} disabled={busy}>Cancel</Button>
          </div>
        </form>
      </FocusFirstError>
    </ModalDialog>
  );
}
