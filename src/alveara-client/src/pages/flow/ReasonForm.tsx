import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "../../components/Button";

interface Props {
  /** The form's accessible name, e.g. "Undo check-in for Ann Lee". */
  title: string;
  /** What will happen, in one sentence. */
  explanation: string;
  submitLabel: string;
  busy: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
  /** ALV-N027 F5 part 13: the way back ("Back to appointment" in the Calendar drawer step, "Cancel" in the board dialog). Default "Back". */
  backLabel?: string;
  /** ALV-N027 F5 part 13: told, inside the change event itself, whether a reason has been entered, so the surrounding surface can ask before discarding it
   *  even when a key press follows at once (never from an effect, which runs too late). */
  onDirtyChange?: (dirty: boolean) => void;
  /** Messages about this step (a refusal, a conflict and its Reload), shown inside it. */
  children?: ReactNode;
}

/** The longest reason the server accepts (AppointmentFlowService / VisitAssignmentService). */
export const MAX_REASON = 400;

/**
 * ALV-N021 A2: a required reason for a change the server records with who and why (undo check-in, keep despite blocked time, provider change).
 * An empty or blank reason is not sent; the server refuses it too.
 */
export function ReasonForm({ title, explanation, submitLabel, busy, onSubmit, onCancel, backLabel = "Back", onDirtyChange, children }: Props) {
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const id = useId();
  const hintId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (reason.trim() === "") { setMissing(true); return; }
    onSubmit(reason.trim());
  };
  return (
    <form className="flow-assign" onSubmit={submit} aria-label={title} noValidate>
      {children}
      <p className="alv-workspace__note">{explanation}</p>
      <div className="alv-form-field">
        <label htmlFor={id} className="alv-form-field__label">Reason (required)</label>
        <textarea id={id} className="alv-form-field__input alv-form-inputs__textarea" rows={2} maxLength={MAX_REASON} value={reason} disabled={busy}
          aria-invalid={missing || undefined} aria-describedby={missing ? hintId : undefined}
          onChange={(e) => { const next = e.target.value; if ((next.trim() !== "") !== (reason.trim() !== "")) onDirtyChange?.(next.trim() !== ""); setReason(next); if (missing) setMissing(false); }} />
        {missing && <p id={hintId} className="alv-form-field__error" role="alert">Give a reason.</p>}
      </div>
      <div className="flow-actions">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button>
        <Button type="button" onClick={onCancel} disabled={busy}>{backLabel}</Button>
      </div>
    </form>
  );
}
