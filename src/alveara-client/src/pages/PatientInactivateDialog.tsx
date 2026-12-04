import { useState } from "react";
import { ConcurrencyConflictBanner } from "../components/ConcurrencyConflictBanner";
import { ConfirmDialog } from "../components/surface/ConfirmDialog";
import { ApiError, isConcurrencyConflict } from "../services/authApi";
import type { ConcurrencyConflictProblem } from "../services/authApi";
import { getPatient, setPatientActive } from "../services/patientsApi";
import type { PatientDetail } from "../services/patientsApi";

type Problem = { kind: "failed"; text: string } | { kind: "conflict"; problem: ConcurrencyConflictProblem } | { kind: "reloadFailed" };

interface Props {
  patient: PatientDetail;
  /** Keep active, Escape, or a Reload that found the patient no longer eligible (the page then shows the authoritative state). */
  onClose: () => void;
  onInactivated: () => void;
  /** The patient was re-read (after a conflict): the page refreshes to the same version. */
  onReloaded: () => void;
}

/**
 * ALV-N027 S3-11 (A4 F5, row 13): inactivating a patient, in the shared confirmation ("Keep active" first, Escape keeps active). The dialog stays open while the
 * one existing call runs (no close, no second press). A refusal (for example the patient is someone's guarantor) is said once, inside, and can be retried. A
 * conflict offers Reload inside: if the re-read patient is still active and eligible the dialog stays and uses that version; if they are already inactive or
 * merged it closes and the page shows the current state; if the re-read fails that is said inside and Reload can be pressed again. Reactivation is not here:
 * it stays immediate, as before.
 */
export function PatientInactivateDialog({ patient, onClose, onInactivated, onReloaded }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [version, setVersion] = useState(patient.rowVersion);

  async function inactivate() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await setPatientActive(patient.id, false, version);
    } catch (err) {
      if (isConcurrencyConflict(err)) setProblem({ kind: "conflict", problem: err.body });
      else setProblem({ kind: "failed", text: err instanceof ApiError ? err.message : "Could not change the status. Check your connection and try again." });
      setBusy(false);
      return;
    }
    setBusy(false);
    onInactivated();
  }

  async function reload() {
    let fresh: PatientDetail;
    try {
      fresh = await getPatient(patient.id);
    } catch {
      setProblem({ kind: "reloadFailed" });
      return;
    }
    onReloaded();
    if (!fresh.isActive || fresh.mergedAtUtc) { onClose(); return; }    // gone: nothing left to inactivate
    setVersion(fresh.rowVersion);                                        // kept: confirm against the version just read
    setProblem(null);
  }

  return (
    <ConfirmDialog title={`Deactivate ${patient.firstName} ${patient.lastName}?`} message="Their record, history and relationships are kept; they are hidden from search by default."
      confirmLabel="Deactivate patient" cancelLabel="Keep active" busy={busy} onAnswer={(ok) => { if (ok) void inactivate(); else if (!busy) onClose(); }}>
      {problem?.kind === "failed" && <p className="alv-workspace__banner" role="alert">{problem.text}</p>}
      {problem?.kind === "conflict" && <ConcurrencyConflictBanner problem={problem.problem} onReload={() => void reload()} />}
      {problem?.kind === "reloadFailed" && (
        <div className="alv-workspace__banner" role="alert">
          <p>Could not reload. Check your connection and try again.</p>
          <button type="button" className="btn btn-outline-secondary" onClick={() => void reload()}>Reload current version</button>
        </div>
      )}
    </ConfirmDialog>
  );
}
