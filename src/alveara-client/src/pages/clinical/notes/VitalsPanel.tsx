import { useId, useState } from "react";
import { Button } from "../../../components/Button";
import { SidePanel } from "../../../components/surface/SidePanel";
import { JustSavedLabel } from "../../../components/surface/JustSavedLabel";
import { justSavedRowId, useJustSaved } from "../../../components/surface/useJustSaved";
import { useJustSavedNew } from "../../../components/surface/useJustSavedNew";
import type { EncounterDetail, EncounterVitals } from "../../../services/clinicalApi";
import { voidVitals } from "../../../services/clinicalNotesApi";
import { requestCloseActive } from "../../../components/surface/useSurface";
import { VitalsForm } from "./VitalsForm";
import type { SaveResult } from "../SectionPanel";
import "../Clinical.css";
import { showInstant } from "../../../time/practiceTime";

const when = (iso: string) => showInstant(iso);

interface Props {
  encounter: EncounterDetail;
  editable: boolean;
  busy: boolean;
  /** Runs a change against the version on screen (the encounter view's own runner), so the status line and conflicts behave the same as for every other change. */
  run: (change: (rowVersion: string) => Promise<EncounterDetail>, savedText: string) => Promise<SaveResult>;
}

/** A reading as a clinician says it: "BP 120/80 mmHg, pulse 72 bpm, ...". Only what was measured is listed. */
function describeVitals(v: EncounterVitals): string {
  const parts = [
    v.systolicMmHg !== null && v.diastolicMmHg !== null && `BP ${v.systolicMmHg}/${v.diastolicMmHg} mmHg`,
    v.pulseBpm !== null && `Pulse ${v.pulseBpm} bpm`,
    v.respirationsPerMinute !== null && `Respirations ${v.respirationsPerMinute}/min`,
    v.temperatureC !== null && `Temperature ${v.temperatureC} °C`,
    v.oxygenSaturationPercent !== null && `SpO2 ${v.oxygenSaturationPercent}%`,
    v.weightKg !== null && `Weight ${v.weightKg} kg`,
    v.heightCm !== null && `Height ${v.heightCm} cm`,
  ].filter(Boolean);
  return parts.join(" · ");
}


/**
 * ALV-N027 S3-11 (A4 F2c, row 88): "Add vital signs" opens the record form (VitalsForm, moved out of this file unchanged) in a side panel; the void step stays here (row 89 is F5).
 *
 * ALV-005-C01: the encounter's vital signs. Each reading is attributed to the encounter, the time it was measured and who recorded it. A reading is never edited: a mistake
 * is voided (it stays listed, marked, with who voided it and why) and the right reading recorded again. The form keeps everything typed until the server accepts it, and one
 * idempotency key per reading is reused on every retry, so a dropped connection can never record the same reading twice.
 */
export function VitalsPanel({ encounter, editable, busy, run }: Props) {
  const [recording, setRecording] = useState(false);
  const saved = useJustSaved();
  const fresh = useJustSavedNew(encounter.vitals.map((v) => v.id), saved.mark);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const reasonId = useId();

  async function confirmVoid(vitalsId: string) {
    if (busy) return;
    if (reason.trim() === "") {
      setReasonError("Say why the reading is being voided.");
      return;
    }
    setReasonError(null);
    const refused = await run((v) => voidVitals(encounter.id, vitalsId, reason.trim(), v), "Reading voided.");
    if (refused === null) {
      setVoiding(null);
      setReason("");
    } else setReasonError(refused.reason ?? "Could not void the reading.");
  }

  if (!editable && encounter.vitals.length === 0) return null;

  return (
    <section className="alv-clinical__section" aria-labelledby="alv-clinical-vitals-title">
      <h3 id="alv-clinical-vitals-title" tabIndex={-1} className="alv-clinical__section-title">Vital signs</h3>

      {encounter.vitals.length === 0 ? (
        <p className="alv-clinical__meta">No vital signs recorded for this encounter.</p>
      ) : (
        <ul className="alv-clinical__entries">
          {encounter.vitals.map((v) => (
            <li key={v.id} id={justSavedRowId(v.id)} className={`alv-clinical__entry${v.isVoided ? " alv-clinical__entry--voided" : ""}`}>
              <div className="alv-clinical__entry-main">
                <p className="alv-clinical__entry-name">
                  Measured {when(v.measuredAtUtc)} {v.isVoided && <span className="alv-clinical__badge alv-clinical__badge--voided">Voided</span>}{saved.is(v.id) && <JustSavedLabel />}
                </p>
                <p className="alv-clinical__entry-details">{describeVitals(v)}{v.note ? ` · ${v.note}` : ""}</p>
                <p className="alv-clinical__meta">
                  Recorded by {v.recordedByName ?? "a staff member"}
                  {v.isVoided ? ` · Voided by ${v.voidedByName ?? "a staff member"}${v.voidedAtUtc ? ` on ${when(v.voidedAtUtc)}` : ""}: ${v.voidReason ?? ""}` : ""}
                </p>
                {voiding === v.id && (
                  <div className="alv-clinical__entry-form">
                    <div className="alv-form-field">
                      <label htmlFor={reasonId} className="alv-form-field__label">Why is this reading being voided?</label>
                      <textarea id={reasonId} className="alv-form-field__input alv-clinical__details" rows={2} maxLength={500} value={reason} aria-invalid={reasonError ? true : undefined} onChange={(e) => setReason(e.target.value)} />
                      {reasonError && <p className="alv-form-field__error" role="alert">{reasonError}</p>}
                    </div>
                    <div className="alv-clinical__row-actions">
                      <Button type="button" variant="primary" disabled={busy} onClick={() => void confirmVoid(v.id)}>Void reading</Button>
                      <Button type="button" disabled={busy} onClick={() => { setVoiding(null); setReason(""); setReasonError(null); }}>Cancel</Button>
                    </div>
                  </div>
                )}
              </div>
              {editable && !v.isVoided && voiding !== v.id && (
                <div className="alv-clinical__row-actions">
                  <Button type="button" disabled={busy} onClick={() => { setVoiding(v.id); setReason(""); setReasonError(null); }} aria-label={`Void the reading measured ${when(v.measuredAtUtc)}`}>Void</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <div className="alv-clinical__section-actions">
          <Button type="button" disabled={busy} onClick={() => setRecording(true)}>Add vital signs</Button>
        </div>
      )}
      <SidePanel open={editable && recording} title="Record vital signs" busy={busy} onClose={() => setRecording(false)} returnFocusTo="alv-clinical-vitals-title">
        {editable && recording && (
          <VitalsForm encounterId={encounter.id} busy={busy} run={run} onSending={fresh.arm} onNotSaved={fresh.disarm}
            onSaved={() => setRecording(false)} onCancel={() => requestCloseActive(() => setRecording(false))} />
        )}
      </SidePanel>
    </section>
  );
}
