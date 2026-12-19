import { useEffect, useRef, useState } from "react";
import { Button } from "../components/Button";
import { ConcurrencyConflictBanner } from "../components/ConcurrencyConflictBanner";
import { ApiError, isConcurrencyConflict } from "../services/authApi";
import type { ConcurrencyConflictProblem } from "../services/authApi";
import { setPatientActive } from "../services/patientsApi";
import type { PatientDetail } from "../services/patientsApi";
import { PatientInactivateDialog } from "./PatientInactivateDialog";

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12; owner Q1 (a)): the "Patient status" section, moved unchanged from the old Details form onto the read-only Details view.
 * Shown only to someone who may edit the patient and only for a record that is not merged (the existing rule). Inactivating asks in PatientInactivateDialog
 * (F5 row 13); reactivating is immediate. The version sent is the patient's current row version; a conflict offers Reload.
 */
export function PatientStatusSection({ patient, onChanged, onNotice }: { patient: PatientDetail; onChanged: () => void; onNotice: (text: string | null) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [confirmingInactivate, setConfirmingInactivate] = useState(false);
  // ALV-N039 addendum R04: the action is disabled while reactivating, and a browser drops focus from a disabled button; when the action had focus,
  // it takes it back once the request has finished (success, refusal or conflict), so keyboard users stay on the status action
  // (review R05: only if focus is then on the page itself, never taking it from a control the user moved to).
  const actionRef = useRef<HTMLButtonElement>(null);
  const refocusAction = useRef(false);
  useEffect(() => {
    if (!saving && refocusAction.current) {
      refocusAction.current = false;
      // only when focus fell back to the page; if the user moved to another control meanwhile, it stays there
      const active = document.activeElement;
      if (active === null || active === document.body || active === document.documentElement) actionRef.current?.focus();
    }
  }, [saving]);

  async function toggleActive() {
    if (saving) return;
    const next = !patient.isActive;
    if (!next) { onNotice(null); setConfirmingInactivate(true); return; }
    setError(null);
    onNotice(null);
    refocusAction.current = document.activeElement === actionRef.current;
    setSaving(true);
    try {
      await setPatientActive(patient.id, next, patient.rowVersion);
      onNotice("Patient reactivated.");
      onChanged();
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else setError(err instanceof ApiError ? err.message : "Could not change the status. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="alv-workspace__status">
      {/* ALV-N039 addendum R04: inside the Personal details card (h3), so a level-4 heading; the badge follows it on the same row and reads the
          patient's current status, in words (colour is only a second cue) */}
      <div className="alv-workspace__status-head">
        <h4 className="alv-workspace__subtitle">Patient status</h4>
        <span className={`alv-status-badge alv-status-badge--${patient.isActive ? "active" : "inactive"}`} data-testid="patient-status-badge">
          {patient.isActive ? "Active" : "Inactive"}
        </span>
      </div>
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => { setConflict(null); onChanged(); }} />}
      {error && <div className="alv-workspace__banner" role="alert"><p>{error}</p></div>}
      <p className="alv-workspace__note">
        {patient.isActive
          ? "This patient is active. Deactivating hides them from search by default; nothing is deleted."
          : "This patient is inactive. Their record and history are kept; reactivate them to use them as a guarantor or household anchor."}
      </p>
      {/* the button stays mounted while the dialog is open, so focus returns to it, then labelled "Reactivate patient" */}
      <Button ref={actionRef} type="button" variant={patient.isActive ? "danger" : "primary"} onClick={() => void toggleActive()} disabled={saving}>
        {patient.isActive ? "Deactivate patient" : "Reactivate patient"}
      </Button>
      {confirmingInactivate && (
        <PatientInactivateDialog patient={patient} onClose={() => setConfirmingInactivate(false)} onReloaded={onChanged}
          onInactivated={() => { setConfirmingInactivate(false); onNotice("Patient deactivated."); onChanged(); }} />
      )}
    </div>
  );
}
