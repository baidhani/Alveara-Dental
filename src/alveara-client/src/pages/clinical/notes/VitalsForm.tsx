import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../../components/Button";
import { FormField } from "../../../components/FormField";
import { useUnsavedChangesWarning } from "../../../hooks/useUnsavedChangesWarning";
import { ApiError } from "../../../services/authApi";
import { isNetworkFailure, newKey } from "../../../services/clinicalApi";
import type { EncounterDetail } from "../../../services/clinicalApi";
import { emptyVitals, recordVitals } from "../../../services/clinicalNotesApi";
import type { VitalsInput } from "../../../services/clinicalNotesApi";
import type { SaveResult } from "../SectionPanel";
import "../Clinical.css";

const FIELDS: { key: keyof VitalsInput; label: string; hint?: string }[] = [
  { key: "systolicMmHg", label: "Systolic (mmHg)" },
  { key: "diastolicMmHg", label: "Diastolic (mmHg)" },
  { key: "pulseBpm", label: "Pulse (beats per minute)" },
  { key: "respirationsPerMinute", label: "Respirations (per minute)" },
  { key: "temperatureC", label: "Temperature (°C)", hint: "One decimal place at most." },
  { key: "oxygenSaturationPercent", label: "Oxygen saturation (%)" },
  { key: "weightKg", label: "Weight (kg)", hint: "One decimal place at most." },
  { key: "heightCm", label: "Height (cm)", hint: "One decimal place at most." },
];

interface Props {
  encounterId: string;
  busy: boolean;
  run: (change: (rowVersion: string) => Promise<EncounterDetail>, savedText: string) => Promise<SaveResult>;
  /** Called just before the reading is sent (lets the panel note which readings existed). */
  onSending?: () => void;
  /** The server accepted the reading. */
  onSaved: () => void;
  /** The server refused it or the connection dropped; the form stays as typed. */
  onNotSaved?: () => void;
  onCancel: () => void;
}

/**
 * ALV-005-C01, moved out of VitalsPanel by ALV-N027 S3-11 (A4 F2c, row 88) unchanged: the record-vital-signs form. It keeps everything typed until the server accepts it,
 * and one idempotency key per reading is reused on every retry, so a dropped connection can never record the same reading twice. Shown in a side panel now; the
 * fields, checks, messages, key handling and request are the ones the panel used before. Cancel is new (the panel's way out, through the discard question).
 */
export function VitalsForm({ encounterId, busy, run, onSending, onSaved, onNotSaved, onCancel }: Props) {
  const [values, setValues] = useState<VitalsInput>(emptyVitals());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const key = useRef<string | null>(null);
  const noteId = useId();
  const atId = useId();
  const dirty = (Object.keys(values) as (keyof VitalsInput)[]).some((k) => values[k] !== "");
  useUnsavedChangesWarning(dirty);
  const set = (patch: Partial<VitalsInput>) => setValues((v) => ({ ...v, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrors({});
    setNotice(null);
    key.current ??= newKey(); // one key for this reading, reused by every retry of it
    const sent = key.current;
    let failure: unknown = null;
    onSending?.();
    const refused = await run(async (rowVersion) => {
      try {
        return await recordVitals(encounterId, values, rowVersion, sent);
      } catch (err) {
        failure = err;
        throw err;
      }
    }, "Vital signs saved.");
    if (refused === null) {
      key.current = null;
      setValues(emptyVitals());
      onSaved();
      return;
    }
    onNotSaved?.();
    // ALV-N021 A3: the server names the measured time under measuredAtLocal (and, for its own rules, the legacy measuredAtUtc); one message under the field
    setErrors(refused.measuredAtLocal !== undefined && refused.measuredAtUtc === undefined ? { ...refused, measuredAtUtc: refused.measuredAtLocal } : refused);
    if (failure instanceof ApiError) key.current = null; // a definite refusal: the next attempt is a new reading
    else if (isNetworkFailure(failure)) setNotice("The connection dropped, so it is not certain the reading was saved. What you typed is still here: send it again - it cannot be recorded twice.");
  }

  return (
    <form className="alv-clinical__entry-form" onSubmit={submit} noValidate aria-label="Record vital signs">
      {errors.vitals && <p className="alv-form-field__error" role="alert">{errors.vitals}</p>}
      {FIELDS.map((f) => (
        <FormField key={f.key} label={f.label} type="text" inputMode="decimal" value={values[f.key]} error={errors[f.key]} hint={f.hint} onChange={(e) => set({ [f.key]: e.target.value })} />
      ))}
      <div className="alv-form-field">
        <label htmlFor={atId} className="alv-form-field__label">Measured at</label>
        <input id={atId} type="datetime-local" className="alv-form-field__input" value={values.measuredAt} aria-invalid={errors.measuredAtUtc ? true : undefined} onChange={(e) => set({ measuredAt: e.target.value })} />
        <p className="alv-form-field__hint">Leave blank for now.</p>
        {errors.measuredAtUtc && <p className="alv-form-field__error" role="alert">{errors.measuredAtUtc}</p>}
      </div>
      <div className="alv-form-field">
        <label htmlFor={noteId} className="alv-form-field__label">Note</label>
        <input id={noteId} className="alv-form-field__input" maxLength={200} value={values.note} aria-invalid={errors.note ? true : undefined} onChange={(e) => set({ note: e.target.value })} />
        {errors.note && <p className="alv-form-field__error" role="alert">{errors.note}</p>}
      </div>
      {notice && <p className="alv-clinical__note" role="alert">{notice}</p>}
      <div className="alv-clinical__row-actions">
        <Button type="submit" variant="primary" disabled={busy || !dirty}>Record vital signs</Button>
        <Button type="button" onClick={onCancel} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}
