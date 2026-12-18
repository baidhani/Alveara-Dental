import { useCallback, useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { FormField } from "../../components/FormField";
import { SidePanel } from "../../components/surface/SidePanel";
import { SurfaceFeedbackProvider } from "../../components/surface/SurfaceFeedback";
import { useJustSaved } from "../../components/surface/useJustSaved";
import { useJustSavedNew } from "../../components/surface/useJustSavedNew";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { useAuth } from "../../contexts/AuthContext";
import { useUnsavedChangesWarning } from "../../hooks/useUnsavedChangesWarning";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { clinicalFieldErrorsOf, isNetworkFailure } from "../../services/clinicalApi";
import type { PatientDetail } from "../../services/patientsApi";
import { CLEARANCE_KINDS, announceSafetyChanged, createAlert, getSafety, requestClearance } from "../../services/safetyApi";
import type { SafetyContext } from "../../services/safetyApi";
import { ClearanceCard } from "./ClearanceCard";
import { PlanSectionTabs } from "../treatmentplan/PlanSectionTabs";
import { DialogMessageScope, useDialogMessageScope } from "../../components/surface/dialogMessageRouting";
import { AlertForm } from "./SafetyForms";
import type { SaveResult } from "./SafetyForms";
import { SafetyEntryRow } from "./SafetyEntryRow";
import { when } from "./safetyText";
import "./Safety.css";
import { useDateFormat } from "../../time/dateFormat";

type Saving = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; text: string } | { kind: "failed"; text: string };

function ClearanceRequestForm({ busy, onSubmit, onCancel }: { busy: boolean; onSubmit: (kind: string, reason: string, from: string) => Promise<SaveResult>; onCancel: () => void }) {
  const [kind, setKind] = useState("Medical");
  const [reason, setReason] = useState("");
  const [from, setFrom] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const kindId = useId();
  const reasonId = useId();
  useUnsavedChangesWarning(reason.trim() !== "" || from.trim() !== "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (reason.trim() === "") {
      setErrors({ reason: "Say why the clearance is needed." });
      return;
    }
    setErrors({});
    const refused = await onSubmit(kind, reason, from);
    if (refused) setErrors(refused);
  }

  return (
    <form className="alv-safety__form" onSubmit={submit} noValidate aria-label="Request a clearance">
      <div className="alv-form-field">
        <label htmlFor={kindId} className="alv-form-field__label">Kind of clearance</label>
        <select id={kindId} className="alv-form-field__input" value={kind} onChange={(e) => setKind(e.target.value)}>
          {CLEARANCE_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        {errors.kind && <p className="alv-form-field__error" role="alert">{errors.kind}</p>}
      </div>
      <div className="alv-form-field">
        <label htmlFor={reasonId} className="alv-form-field__label">Why is it needed?</label>
        <textarea id={reasonId} className="alv-form-field__input alv-clinical__details" rows={2} maxLength={500} value={reason} aria-invalid={errors.reason ? true : undefined} onChange={(e) => setReason(e.target.value)} />
        {errors.reason && <p className="alv-form-field__error" role="alert">{errors.reason}</p>}
      </div>
      <FormField label="Requested from (optional)" value={from} error={errors.requestedFrom} maxLength={200} onChange={(e) => setFrom(e.target.value)} />
      <div className="alv-clinical__row-actions">
        <Button type="submit" variant="primary" disabled={busy}>Request clearance</Button>
        <Button type="button" onClick={onCancel} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

/**
 * ALV-N011: the patient's safety picture before diagnosis, planning, treatment and prescribing - what is on file and, just as important, what is NOT established.
 * It shows: the gaps (a record section never reviewed, unknown, or changed since it was confirmed - each says "nothing listed here does not mean none"); the active entries, most
 * urgent first (allergies and current medications READ from the clinical record, and the alerts a clinician stated, each with source, status and last update); the clearances and
 * their workflow; and the resolved alerts, kept with who resolved them and why.
 *
 * Acknowledging records that the signed-in person saw an alert and never resolves it. Every change is sent as it is made and the picture is replaced by what the server returns;
 * the status line says in words whether the last change was saved, is saving or failed. A stale edit shows the shared conflict banner and a reload that refreshes in place, so
 * open forms keep what was typed. Permissions only decide which controls are drawn; they never decide when data is loaded.
 *
 * ALV-N037 (U-009): the heading, intro, status line, conflict banner and "Not established" stay above two tabs (manual activation, the ALV-N038 tab component): Alerts
 * (default: the active alerts and safety information, Add an alert, then the collapsed resolved alerts) and Clearances (every clearance and Request a clearance). The tab
 * labels count with the patient safety strip's own definitions (summary.activeAlertCount, summary.openClearanceCount). The open tab is in the address (?tab=clearances,
 * replace; no parameter for Alerts), so a link or a refresh keeps it and Back leaves the page. Both panels stay mounted: switching makes no request and keeps what was opened.
 */
type SafetyTab = "alerts" | "clearances";
const BOTH_TABS: ReadonlySet<string> = new Set<SafetyTab>(["alerts", "clearances"]);

export function SafetyPanel({ patient }: { patient: PatientDetail }) {
  useDateFormat();
  const [params, setParams] = useSearchParams();
  const tab: SafetyTab = params.get("tab") === "clearances" ? "clearances" : "alerts";
  const selectTab = (id: string) => { if (id !== tab) setParams(id === "clearances" ? { tab: "clearances" } : {}, { replace: true }); };
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("ManageClinicalNotes");
  const canAcknowledge = hasPermission("ViewClinicalDocumentation");
  const [context, setContext] = useState<SafetyContext | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState<Saving>({ kind: "idle" });
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [addingAlert, setAddingAlert] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const saved = useJustSaved();
  const freshAlert = useJustSavedNew((context?.entries ?? []).map((e) => `${e.origin}-${e.id}`), saved.mark);
  const freshClearance = useJustSavedNew((context?.clearances ?? []).map((c) => c.id), saved.mark);

  // ALV-N027 S3-11 (A4 F5, rows 104, 106): while a reason dialog is open its failure is said inside it only and its conflict (with Reload) is drawn inside it;
  // on close a conflict still held returns to the page (components/surface/dialogMessageRouting)
  const dialogs = useDialogMessageScope<ConcurrencyConflictProblem>(setConflict);
  const { setDialogConflict } = dialogs;
  const adopt = useCallback((next: SafetyContext) => {
    setContext(next);
    setConflict(null);
    setDialogConflict(null);
  }, [setDialogConflict]);

  useEffect(() => {
    const controller = new AbortController();
    getSafety(patient.id, controller.signal).then(adopt).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [patient.id, adopt]);

  const busy = saving.kind === "saving";
  const dialogShown = dialogs.dialogShown;

  async function run(change: () => Promise<SafetyContext>, savedText: string): Promise<SaveResult> {
    setSaving({ kind: "saving" });
    try {
      adopt(await change());
      setSaving({ kind: "saved", text: savedText });
      announceSafetyChanged(patient.id);
      return null;
    } catch (err) {
      let text: string;
      if (isConcurrencyConflict(err)) {
        if (dialogs.inDialog()) dialogs.setDialogConflict(err.body); else setConflict(err.body);
        text = "Not saved: someone else changed this.";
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
      adopt(await getSafety(patient.id));
      setSaving({ kind: "idle" });
      announceSafetyChanged(patient.id);
    } catch {
      setSaving({ kind: "failed", text: "Could not reload. Check your connection and try again." });
    }
  }

  if (failed) return <ErrorState title="Could not load the patient's safety information" description="Do not assume there is none. Check your connection and reload the page." />;
  if (context === null) return <LoadingState label="Loading patient safety information…" />;

  // ALV-N027 S3-11 (A4 P-4, F2f): a failed save is reported on the page; while a modal panel is open the same report (and the conflict banner's Reload) is drawn inside it
  const dialogBanner = dialogs.dialogConflict ? <ConcurrencyConflictBanner problem={dialogs.dialogConflict} onReload={() => void reload()} /> : null;
  const feedback = dialogShown ? dialogBanner : saving.kind === "failed" || conflict
    ? <>{saving.kind === "failed" && <p className="alv-form-field__error" role="alert">{saving.text}</p>}{conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reload()} />}</>
    : null;

  return (
    <DialogMessageScope scope={dialogs}>
    <SurfaceFeedbackProvider value={feedback}>
    <section className="alv-clinical alv-safety" aria-labelledby="alv-safety-title">
      <h2 id="alv-safety-title" className="alv-workspace__section-title">Patient safety details</h2>
      <p className="alv-clinical__meta">
        What to know before diagnosis, planning, treatment and prescribing, as of {when(context.asOfUtc)}. Allergies and current medications are read from the clinical record; alerts are what a
        clinician stated, with their source. Acknowledging an alert records that you saw it - it does not resolve it.
      </p>
      <p className="alv-clinical__status" role="status" aria-live="polite">
        {saving.kind === "saving" ? "Saving…" : saving.kind === "idle" ? (canWrite ? "Every change is saved as you make it." : "You can read this but your role cannot change it.") : saving.text}
      </p>
      {conflict && !dialogShown && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reload()} />}

      {context.gaps.length > 0 && (
        <section className="alv-safety__gaps" aria-labelledby="alv-safety-gaps">
          <h3 id="alv-safety-gaps" className="alv-clinical__section-title">Not established</h3>
          <ul>
            {context.gaps.map((g) => <li key={g.section}>{g.message}</li>)}
          </ul>
        </section>
      )}

      <PlanSectionTabs idBase="alv-safety" label="Patient safety sections" selected={tab} onSelect={selectTab} mounted={BOTH_TABS} sections={[
        { id: "alerts", label: `Alerts (${context.summary.activeAlertCount} active)`, content: (
          <>
            <section className="alv-clinical__section" aria-labelledby="alv-safety-active">
              <h3 id="alv-safety-active" className="alv-clinical__section-title" tabIndex={-1}>Active alerts and safety information</h3>
              {context.entries.length === 0 ? (
                <p className="alv-clinical__meta">No alerts, active allergies or current medications are recorded. This is not a statement that there are none.</p>
              ) : (
                <ul className="alv-clinical__entries">
                  {context.entries.map((e) => (
                    <SafetyEntryRow key={`${e.origin}-${e.id}`} entry={e} patientId={patient.id} canWrite={canWrite} canAcknowledge={canAcknowledge} busy={busy} run={run} justSaved={saved.is(`${e.origin}-${e.id}`)} onSaved={saved.mark} />
                  ))}
                </ul>
              )}
              {canWrite && <div className="alv-clinical__section-actions"><Button type="button" onClick={() => setAddingAlert(true)} disabled={busy}>Add an alert</Button></div>}
              <SidePanel open={canWrite && addingAlert} title="Add an alert" busy={busy} onClose={() => setAddingAlert(false)} returnFocusTo="alv-safety-active">
                {canWrite && addingAlert && (
                  <AlertForm
                    submitLabel="Add alert"
                    busy={busy}
                    onCancel={() => requestCloseActive(() => setAddingAlert(false))}
                    onSubmit={async (input) => {
                      freshAlert.arm();
                      const refused = await run(() => createAlert(patient.id, input), `${input.title.trim()} added.`);
                      if (!refused) setAddingAlert(false); else freshAlert.disarm();
                      return refused;
                    }}
                  />
                )}
              </SidePanel>
            </section>
            {context.resolved.length > 0 && (
              <details className="alv-clinical__history alv-safety__resolved">
                <summary>Resolved alerts ({context.resolved.length})</summary>
                <ul className="alv-clinical__entries">
                  {context.resolved.map((e) => (
                    <SafetyEntryRow key={`${e.origin}-${e.id}`} entry={e} patientId={patient.id} canWrite={canWrite} canAcknowledge={false} busy={busy} run={run} />
                  ))}
                </ul>
              </details>
            )}
          </>
        ) },
        { id: "clearances", label: `Clearances (${context.summary.openClearanceCount} open)`, content: (
          <>
            <section className="alv-clinical__section" aria-labelledby="alv-safety-clearances">
              <h3 id="alv-safety-clearances" className="alv-clinical__section-title" tabIndex={-1}>Clearances</h3>
              {context.clearances.length === 0 ? (
                <p className="alv-clinical__meta">No clearances have been requested.</p>
              ) : (
                <ul className="alv-clinical__entries">
                  {context.clearances.map((c) => <ClearanceCard key={c.id} patientId={patient.id} clearance={c} canWrite={canWrite} busy={busy} run={run} justSaved={saved.is(c.id)} />)}
                </ul>
              )}
              {canWrite && <div className="alv-clinical__section-actions"><Button type="button" onClick={() => setRequesting(true)} disabled={busy}>Request a clearance</Button></div>}
              <SidePanel open={canWrite && requesting} title="Request a clearance" busy={busy} onClose={() => setRequesting(false)} returnFocusTo="alv-safety-clearances">
                {canWrite && requesting && (
                  <ClearanceRequestForm
                    busy={busy}
                    onCancel={() => requestCloseActive(() => setRequesting(false))}
                    onSubmit={async (kind, reason, from) => {
                      freshClearance.arm();
                      const refused = await run(() => requestClearance(patient.id, kind, reason, from), `${kind} clearance requested.`);
                      if (!refused) setRequesting(false); else freshClearance.disarm();
                      return refused;
                    }}
                  />
                )}
              </SidePanel>
            </section>
          </>
        ) },
      ]} />
    </section>
    </SurfaceFeedbackProvider>
    </DialogMessageScope>
  );
}
