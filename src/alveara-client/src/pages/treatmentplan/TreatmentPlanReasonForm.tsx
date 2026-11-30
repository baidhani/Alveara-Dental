import { useId, useState } from "react";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import { isNetworkFailure } from "../../services/clinicalApi";
import { planFieldErrorsOf } from "../../services/treatmentPlansApi";
import type { TreatmentPlan } from "../../services/treatmentPlansApi";

interface Props {
  /** The accessible name of the form, e.g. "Withdraw this treatment plan". */
  title: string;
  hint: string;
  question: string;
  button: string;
  /** What went unchanged, for the failure message: "withdrawn". */
  past: string;
  /** Makes the change; resolves with the plan as the server now holds it. */
  act: (reason: string) => Promise<TreatmentPlan>;
  onDone: (plan: TreatmentPlan) => void;
  onConflict: () => void;
  onCancel: () => void;
  /** ALV-N027 F5: the hosting dialog blocks closing while this is saving. */
  onBusyChange?: (busy: boolean) => void;
}

/**
 * STORY-015: a change to a plan that is made for a reason and nothing else (withdrawing a procedure or the whole plan). The button stays off until a reason is given; a refusal, a stale change or a dropped
 * connection says so, says the plan was not changed, and keeps the reason that was typed.
 */
export function TreatmentPlanReasonForm({ title, hint, question, button, past, act, onDone, onConflict, onCancel, onBusyChange }: Props) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function submit() {
    if (busy) return;
    if (reason.trim() === "") return setNote("Say why.");   // ALV-N023 (F-186): explained, not a greyed-out button
    setBusy(true);
    onBusyChange?.(true);
    setNote(null);
    try {
      onDone(await act(reason.trim()));
    } catch (err) {
      const fields = Object.values(planFieldErrorsOf(err));
      if (isConcurrencyConflict(err)) { setNote(`Not ${past}: someone else changed this treatment plan. Reload and try again.`); onConflict(); }
      else if (fields.length > 0) setNote(`Not ${past}: ${fields.join(" ")}`);
      else if (isNetworkFailure(err)) setNote(`Not ${past}: the connection dropped. Try again.`);
      else setNote(`Not ${past}: ${err instanceof ApiError ? err.message : "something went wrong."}`);
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form className="alv-dx__form" aria-label={title} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <p className="alv-clinical__meta">{hint}</p>
      {note && <p className="alv-dx__message" role="alert">{note}</p>}
      <label htmlFor={id}>{question}
        <input id={id} type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} readOnly={busy} />
      </label>
      <div className="alv-clinical__row-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>{button}</button>
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
      {busy && <p className="alv-clinical__meta">Saving…</p>}
    </form>
  );
}
