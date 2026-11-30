import { DialogMessageScope, useDialogMessageScope } from "../../../components/surface/dialogMessageRouting";
import { useCallback, useEffect, useState } from "react";
import { ConcurrencyConflictBanner } from "../../../components/ConcurrencyConflictBanner";
import { SurfaceFeedbackProvider } from "../../../components/surface/SurfaceFeedback";
import { ErrorState, LoadingState } from "../../../components/StatePatterns";
import { useAuth } from "../../../contexts/AuthContext";
import { ApiError, isConcurrencyConflict } from "../../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../../services/authApi";
import { clinicalFieldErrorsOf, isNetworkFailure } from "../../../services/clinicalApi";
import { getRecord } from "../../../services/clinicalRecordApi";
import type { ClinicalRecord } from "../../../services/clinicalRecordApi";
import type { PatientDetail } from "../../../services/patientsApi";
import type { SaveResult } from "../SectionPanel";
import { RecordSectionCard } from "./RecordSectionCard";
import "../Clinical.css";

type Saving = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; text: string } | { kind: "failed"; text: string };

/**
 * ALV-005-C01: the patient's clinical record as it stands now, across encounters - medical history, dental history, allergies and medications, each item with a status,
 * who reviewed each section and when, and the full history of every item. This is the history summary beside the encounter notes.
 *
 * Every change is sent as it is made and the record is replaced by what the server returns; the status line says in words whether the last change was saved, is saving or
 * failed. A stale edit shows the shared conflict banner and a reload that refreshes IN PLACE (open forms and typed text stay mounted). Permissions only decide which controls
 * are drawn; they never decide when data is loaded.
 */
export function ClinicalRecordPanel({ patient }: { patient: PatientDetail }) {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("ManageClinicalNotes");
  const [record, setRecord] = useState<ClinicalRecord | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState<Saving>({ kind: "idle" });
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);

  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 85a): while a record dialog is open its failure is said inside it (as the form's message), its conflict and Reload
  // are drawn inside it, and a failed Reload is said there too; the page stays quiet; on close a conflict still held returns to the page
  const dialogs = useDialogMessageScope<{ problem: ConcurrencyConflictProblem | null; reloadFailed: boolean }>((m) => { if (m.problem) setConflict(m.problem); });
  const { setDialogConflict } = dialogs;
  const adopt = useCallback((next: ClinicalRecord) => {
    setRecord(next);
    setConflict(null);
    setDialogConflict(null);
  }, [setDialogConflict]);

  useEffect(() => {
    const controller = new AbortController();
    getRecord(patient.id, controller.signal)
      .then(adopt)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [patient.id, adopt]);

  const busy = saving.kind === "saving";

  /** Runs one change; null means it was saved, an object means it was not (with the server's per-field messages, if it gave any). */
  async function run(change: () => Promise<ClinicalRecord>, savedText: string): Promise<SaveResult> {
    setSaving({ kind: "saving" });
    try {
      adopt(await change());
      setSaving({ kind: "saved", text: savedText });
      return null;
    } catch (err) {
      let text: string;
      if (isConcurrencyConflict(err)) {
        if (dialogs.inDialog()) dialogs.setDialogConflict({ problem: err.body, reloadFailed: false }); else setConflict(err.body);
        text = "Not saved: someone else changed this record.";
      } else if (isNetworkFailure(err)) {
        text = "Not saved: the connection dropped. What you typed is still here; try again.";
      } else {
        text = `Not saved: ${err instanceof ApiError ? err.message : "something went wrong."}`;
      }
      const fields = clinicalFieldErrorsOf(err);
      if (dialogs.inDialog()) {                                                   // F5: said once, inside the open dialog
        setSaving({ kind: "idle" });
        return Object.keys(fields).length > 0 ? fields : { note: text };
      }
      setSaving({ kind: "failed", text });
      return fields;
    }
  }

  async function reload() {
    try {
      adopt(await getRecord(patient.id));
      setSaving({ kind: "idle" });
    } catch {
      setSaving({ kind: "failed", text: "Could not reload. Check your connection and try again." });
    }
  }

  /** F5: Reload from inside a dialog - in place; the action is re-checked on the refreshed record (the item must still be on it); a failure is said in the dialog. */
  async function reloadInDialog() {
    const held = dialogs.dialogConflict;
    let next: ClinicalRecord;
    try {
      next = await getRecord(patient.id);
    } catch (err) {
      console.warn("Reloading the clinical record failed", err);
      dialogs.setDialogConflict({ problem: held?.problem ?? null, reloadFailed: true });
      return;
    }
    const subject = dialogs.dialogSubject();
    adopt(next);
    const still = subject === null || next.sections.some((s) => s.items.some((i) => i.id === subject));
    setSaving(still ? { kind: "idle" } : { kind: "failed", text: "This can no longer be done: it was changed by someone else in the meantime. What is shown is the current record." });
  }

  if (failed) return <ErrorState title="Could not load the clinical record" description="Check your connection and reload the page." />;
  if (record === null) return <LoadingState label="Loading the clinical record…" />;

  // ALV-N027 S3-11 (A4 P-4): a failed save is also shown inside an open side panel, where the page behind it cannot be reached
  const inDialogMessage = dialogs.dialogConflict ? (
    <>
      {dialogs.dialogConflict.reloadFailed && <p className="alv-clinical__note" role="alert">Could not reload. Check your connection and try again.</p>}
      {dialogs.dialogConflict.problem && <ConcurrencyConflictBanner problem={dialogs.dialogConflict.problem} onReload={() => void reloadInDialog()} />}
    </>
  ) : null;
  const feedback = dialogs.dialogShown ? inDialogMessage : saving.kind === "failed" || conflict ? (
    <>
      {saving.kind === "failed" && <p className="alv-clinical__note" role="alert">{saving.text}</p>}
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reload()} />}
    </>
  ) : null;

  return (
    <DialogMessageScope scope={dialogs}>
    <SurfaceFeedbackProvider value={feedback}>
    <section className="alv-clinical alv-clinical__record" aria-labelledby="alv-record-title">
      <h3 id="alv-record-title" className="alv-clinical__section-title" tabIndex={-1}>Clinical record</h3>
      <p className="alv-clinical__meta">What is on this patient's chart now, across encounters. A change keeps what it replaced, with who changed it and when.</p>
      <p className="alv-clinical__status" role="status" aria-live="polite">
        {saving.kind === "saving" && !dialogs.dialogShown ? "Saving…" : saving.kind === "idle" || saving.kind === "saving" ? (canWrite ? "Every change is saved as you make it." : "You can read the record but your role cannot change it.") : saving.text}
      </p>
      {conflict && !dialogs.dialogShown && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reload()} />}
      {record.sections.map((section) => (
        <RecordSectionCard key={section.kind} patientId={patient.id} section={section} canWrite={canWrite} busy={busy} run={run} />
      ))}
    </section>
    </SurfaceFeedbackProvider>
    </DialogMessageScope>
  );
}
