import { useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "../../components/Button";
import type { SchedulingSnapshot } from "../../services/configApi";
import { dateOf, timeOf } from "../../services/schedulingApi";
import type { Appointment, ReplaceInput } from "../../services/schedulingApi";
import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";
import { PlacementFields } from "./PlacementFields";
import type { Placement } from "./PlacementFields";

/** The longest reason the server accepts (AppointmentReplacementService.ReasonMaxLength). */
export const REPLACE_REASON_MAX = 400;

interface Props {
  snapshot: SchedulingSnapshot;
  appointment: Appointment;
  /** Whether the original's start has passed (owner decision Q-7): then the date and time start empty and must be chosen. */
  startPassed: boolean;
  busy: boolean;
  onSubmit: (input: ReplaceInput, idempotencyKey: string) => void;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** Refusals, a conflict and Reload, said once, inside the step. */
  children?: ReactNode;
}

const newKey = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/**
 * ALV-N036 (OD-33; brief rev3 section 7): Replace appointment as a step of the appointment drawer (the drawer's one-step-at-a-time rule, as Reschedule). The type, length, provider, room and
 * time start as the original's (the date and time are empty when its start has passed, Q-7); a reason is required; a line says what will happen. One Idempotency-Key per opened step, so a
 * repeated click or a retry after a dropped connection returns the first result instead of replacing twice. Any refusal leaves the original unchanged and is said inside the step.
 */
export function ReplaceStep({ snapshot, appointment: a, startPassed, busy, onSubmit, onBack, onDirtyChange, children }: Props) {
  useDateFormat();   // U-113 (ALV-N028 preflight G4): re-render when the practice date format changes
  const ids = { type: useId(), reason: useId() };
  const key = useRef(newKey());
  const start: Placement = { providerId: a.providerId, operatoryId: a.operatoryId, date: startPassed ? "" : dateOf(a.startLocal), time: startPassed ? "" : timeOf(a.startLocal), duration: "" };
  const [typeId, setTypeId] = useState(a.appointmentTypeId);
  const [place, setPlace] = useState<Placement>(start);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const type = snapshot.appointmentTypes.find((t) => t.id === typeId);
  const minutes = place.duration.trim() !== "" ? Number(place.duration) : type?.defaultDurationMinutes ?? a.durationMinutes;
  const dirtyOf = (t: string, p: Placement, r: string) =>
    t !== a.appointmentTypeId || r.trim() !== "" || p.providerId !== start.providerId || p.operatoryId !== start.operatoryId || p.date !== start.date || p.time !== start.time || p.duration.trim() !== "";
  const changeType = (t: string) => { setTypeId(t); onDirtyChange(dirtyOf(t, place, reason)); };
  const changePlace = (p: Placement) => { setPlace(p); onDirtyChange(dirtyOf(typeId, p, reason)); };
  const changeReason = (r: string) => { setReason(r); onDirtyChange(dirtyOf(typeId, place, r)); };

  const providerName = snapshot.providers.find((p) => p.providerId === place.providerId)?.displayName ?? a.providerName;
  const roomName = snapshot.operatories.find((o) => o.id === place.operatoryId)?.name ?? a.operatoryName;
  const when = place.date && place.time ? `${formatDateOnly(place.date)} ${place.time}` : "the date and time you choose";
  const summary = `This cancels the appointment as Replaced and books ${type?.name ?? a.appointmentTypeName} (${minutes} min) on ${when} with ${providerName} in ${roomName}.`;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!place.providerId || !place.operatoryId || !place.date || !place.time) { setProblem("Choose the provider, operatory, date and start time."); return; }
    if (reason.trim() === "") { setProblem("Give a reason for replacing the appointment."); return; }
    if (typeId === a.appointmentTypeId && minutes === a.durationMinutes && place.providerId === a.providerId) {
      setProblem("Nothing would change. Change the type, the length or the provider, or use Reschedule to move the appointment.");
      return;
    }
    setProblem(null);
    const startLocal = `${place.date}T${place.time}`;
    onSubmit({
      appointmentTypeId: typeId, providerId: place.providerId,
      durationMinutes: place.duration.trim() === "" ? null : Number(place.duration),
      operatoryId: place.operatoryId === a.operatoryId ? null : place.operatoryId,
      startLocal: !startPassed && startLocal === a.startLocal ? null : startLocal,   // unchanged: the server keeps the original's start
      reason: reason.trim(),
    }, key.current);
  };

  return (
    <form className="alv-workspace__form" onSubmit={submit} noValidate aria-label="Replace appointment">
      {children}
      {problem && <div className="alv-schedule__refusal" role="alert"><p>{problem}</p></div>}
      {startPassed && <p className="alv-workspace__note">This appointment's time has passed. Choose a new date and time for the replacement.</p>}
      <div className="alv-form-field">
        <label htmlFor={ids.type} className="alv-form-field__label">Appointment type *</label>
        <select id={ids.type} className="alv-form-field__input" value={typeId} onChange={(e) => changeType(e.target.value)} disabled={busy}>
          {snapshot.appointmentTypes.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.defaultDurationMinutes} min)</option>)}
        </select>
      </div>
      <PlacementFields snapshot={snapshot} values={place} onChange={changePlace} disabled={busy}
        durationHint={`Leave blank for the type's length (${type?.defaultDurationMinutes ?? a.durationMinutes} minutes).`} />
      <div className="alv-form-field">
        <label htmlFor={ids.reason} className="alv-form-field__label">Reason *</label>
        <textarea id={ids.reason} className="alv-form-field__input alv-form-inputs__textarea" rows={2} maxLength={REPLACE_REASON_MAX} value={reason}
          onChange={(e) => changeReason(e.target.value)} disabled={busy} />
      </div>
      <p className="alv-workspace__note" data-testid="replace-summary">{summary}</p>
      <div className="cal-panel__actions">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Replace appointment"}</Button>
        <Button type="button" onClick={onBack} disabled={busy}>Back to appointment</Button>
      </div>
    </form>
  );
}
