import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "../../components/Button";
import { ApiError } from "../../services/authApi";
import type { BookableTreatment } from "../../services/schedulingApi";
import { unlinkPlanItemAppointment } from "../../services/treatmentPlansApi";

interface Props {
  item: BookableTreatment;
  /** The drawer's busy flag: while the unlink is sent nothing else in the drawer may act. */
  busy: boolean;
  onBusy: (busy: boolean) => void;
  /** Told inside the change event whether a reason is typed (the drawer's discard decision; never from an effect). */
  onDirtyChange: (dirty: boolean) => void;
  onBack: () => void;
  /** The unlink was stored: the drawer returns to the details and says so (a failed refresh afterwards does not undo it). */
  onUnlinked: (message: string) => void;
  children?: ReactNode;
}

/**
 * ALV-N027 S3-11 (row 118b, U-078; owner 2026-12-01): unlinking one procedure from the appointment is a step of the Calendar drawer (A4 D-5), as Cancel, Undo
 * check-in and Keep are. The reason, its wording, its 500-character limit, the server call (unlinkPlanItemAppointment with the trimmed reason) and the
 * messages are unchanged from the former inline form. An empty reason is refused here and sends nothing. While the unlink is sent the step cannot be left
 * or sent again. A refusal is said once, inside, and the reason is kept for a retry. Unlinking never cancels the appointment.
 */
export function UnlinkTreatmentStep({ item, busy, onBusy, onDirtyChange, onBack, onUnlinked, children }: Props) {
  const id = useId();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const code = item.procedureCode;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (reason.trim() === "") { setMissing(true); document.getElementById(`${id}-why`)?.focus(); return; }
    setProblem(null);
    onBusy(true);
    try {
      await unlinkPlanItemAppointment(item.planId, item.itemId, reason.trim());
    } catch (err) {
      onBusy(false);
      setProblem(`Not unlinked: ${err instanceof ApiError ? err.message : "something went wrong."}`);
      return;
    }
    onBusy(false);
    onDirtyChange(false);
    onUnlinked(`${code} is no longer booked by this appointment.`);
  }

  return (
    <form className="alv-workspace__form" aria-label={`Unlink ${code} from this appointment`} onSubmit={(e) => void submit(e)} noValidate>
      {children}
      {problem && <p className="alv-form-field__error" role="alert">{problem}</p>}
      <div className="alv-form-field">
        <label className="alv-form-field__label" htmlFor={`${id}-why`}>Why is this appointment no longer booking {code}?</label>
        <input id={`${id}-why`} className="alv-form-field__input" type="text" maxLength={500} value={reason} disabled={busy} autoComplete="off"
          aria-invalid={missing || undefined} aria-describedby={missing ? `${id}-why-error` : undefined}
          onChange={(e) => { const v = e.target.value; onDirtyChange(v !== ""); setReason(v); if (missing) setMissing(false); setProblem(null); }} />
        {missing && <p id={`${id}-why-error`} className="alv-form-field__error" role="alert">Say why.</p>}
      </div>
      <div className="cal-panel__actions">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Unlinking…" : "Unlink"}</Button>
        <Button type="button" disabled={busy} onClick={onBack}>Back to appointment</Button>
      </div>
    </form>
  );
}
