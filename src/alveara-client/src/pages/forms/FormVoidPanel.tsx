import { ModalDialog } from "../../components/surface/ModalDialog";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { requestCloseActive } from "../../components/surface/useSurface";
import { focusHeadingIfLost } from "../../components/surface/focusTrap";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { formFieldErrorsOf, voidPatientForm } from "../../services/formsApi";
import type { PatientFormDetail } from "../../services/formsApi";

/**
 * ALV-N010: discard a draft or void a signed form. A reason is required. Voiding never alters the signed copy - the form simply stops
 * being current and the history records who, when and why.
 */
export function FormVoidPanel({ form, signed, onVoided, onReload }: { form: PatientFormDetail; signed: boolean; onVoided: (f: PatientFormDetail) => void; onReload: () => Promise<"kept" | "gone" | "failed"> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const id = useId();
  const verb = signed ? "Void this signed form" : "Discard this draft";


  // ALV-N027 S3-11 (A4 F5, row 130; owner-approved correction): Reload refreshes the form in place; on "kept" the reason stays and the stale conflict and errors go,
  // on "failed" the conflict (with its Reload, the retry) stays and the failure is said here; on "gone" the page shows the current state and this step is removed
  async function reloadInPlace() {
    const outcome = await onReload();
    if (outcome === "gone") focusHeadingIfLost("alv-form-title");                       // the step went with the form's state
    if (outcome === "kept") { setConflict(null); setError(null); }
    else if (outcome === "failed") setError("Could not reload. Check your connection and try again.");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onVoided(await voidPatientForm(form.summary.id, reason, form.rowVersion));
      focusHeadingIfLost("alv-form-title");                                                  // F5: the void / discard action no longer exists
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else setError(formFieldErrorsOf(err).reason ?? (err instanceof ApiError ? err.message : "Could not save. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  const close = () => { setOpen(false); setReason(""); setError(null); setConflict(null); };
  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 130): the reason step (unchanged) is a modal dialog titled with what it does; its conflict banner and errors stay
  // inside it; the one busy label is the existing "Working…" on Confirm
  return (
    <>
    <Button variant="danger" onClick={() => setOpen(true)}>{verb}</Button>
    <ModalDialog open={open} title={verb} busy={busy} onClose={close} returnFocusTo="alv-form-title">
    <FocusFirstError>
    {open && (
    <form className="alv-workspace__form" onSubmit={submit} noValidate aria-label={verb}>
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reloadInPlace()} />}
      <p className="alv-workspace__note">
        {signed
          ? "The signed copy is kept exactly as signed. Voiding marks this form as no longer current; to correct it, complete a new form afterwards."
          : "The draft is kept in the history as void."}
      </p>
      <div className="alv-form-field">
        <label htmlFor={id} className="alv-form-field__label">Reason (required)</label>
        <textarea id={id} className="alv-form-field__input alv-form-inputs__textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={error ? true : undefined} readOnly={busy} />
      </div>
      {error && <p className="alv-form-field__error" role="alert">{error}</p>}
      <div className="alv-forms__actions">
        <Button type="submit" variant="danger" disabled={busy}>{busy ? "Working…" : "Confirm"}</Button>
        <Button type="button" onClick={() => requestCloseActive(close)} disabled={busy}>Cancel</Button>
      </div>
    </form>
    )}
    </FocusFirstError>
    </ModalDialog>
    </>
  );
}
