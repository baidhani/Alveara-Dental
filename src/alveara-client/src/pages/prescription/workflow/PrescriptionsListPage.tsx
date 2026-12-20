import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ErrorState, LoadingState } from "../../../components/StatePatterns";
import { ApiError } from "../../../services/authApi";
import { newKey } from "../../../services/clinicalApi";
import type { PatientDetail } from "../../../services/patientsApi";
import {
  amendPrescription, cancelPrescription, discontinuePrescription, getWorkflowOptions, issuePrescription, listDrafts, listRecords, prescriptionIssuePdfUrl,
} from "../../../services/prescriptionWorkflowApi";
import type { DraftView, IssueKind, PrescriptionRecord, WorkflowOptions } from "../../../services/prescriptionWorkflowApi";
import { openPdf } from "../../../services/pdfApi";
import { getSafety } from "../../../services/safetyApi";
import type { SafetyContext } from "../../../services/safetyApi";
import { when } from "../../treatmentplan/treatmentPlanRules";
import { useDateFormat } from "../../../time/dateFormat";
import { PrescriptionSafetyPanel } from "../PrescriptionSafetyPanel";
import { PrescriptionRecordList } from "./PrescriptionRecordList";
import { composerUrls } from "./prescriptionRoutes";
import type { ComposerEntryState, ListReturnState } from "./prescriptionRoutes";
import { useWorkspaceCountRefresh } from "../../../app/workspaceCounts";
import "../Prescription.css";
import "./PrescriptionWorkflow.css";

interface Props {
  patient: PatientDetail;
  /** Whether the signed-in person may prescribe (effective ManagePrescriptions). It only decides which controls are drawn and whether drafts are asked for (the server checks every call). */
  canPrescribe?: boolean;
}

/**
 * ALV-N042: the patient's one prescriptions page. Everyone who may read sees the "Not configured" banner, the read-only patient-safety panel and every prescription on record (quick entries saved before the
 * workflow included) with its status, details, history, amendment notes, print and record-copy actions. People who may prescribe also get "New prescription", their open drafts ("Continue draft {medication}")
 * and Amend / Cancel / Discontinue. Writing happens on the composer routes (`prescriptions/new`, `prescriptions/drafts/:draftId`). A failed load says it could not load rather than showing an empty list.
 * After a finalize the composer returns here (replace) with the new record's id and message: the record is focused and the message announced in the status line.
 */
export function PrescriptionsListPage({ patient, canPrescribe = false }: Props) {
  useDateFormat();
  const navigate = useNavigate();
  const refreshCount = useWorkspaceCountRefresh();
  const location = useLocation();
  const urls = composerUrls(patient.id);
  const [returned] = useState<ListReturnState | null>(() => (location.state as ListReturnState | null) ?? null);
  const [options, setOptions] = useState<WorkflowOptions | null>(null);
  const [drafts, setDrafts] = useState<DraftView[] | null>(canPrescribe ? null : []);          // a role that cannot prescribe has no drafts to load
  const [records, setRecords] = useState<PrescriptionRecord[] | null>(null);
  const [safety, setSafety] = useState<SafetyContext | null | "failed">(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<string | null>(returned?.status ?? null);

  // ALV-N042 R02: which patient's list is on screen now. A late Amend answer opens its draft only while the list it was started from is still showing; once the user has left
  // (another patient, another tab) the answer is dropped, their page and focus stay as they are, and the draft the server made stays in that patient's Drafts list.
  const activePatient = useRef<string | null>(null);
  useEffect(() => { activePatient.current = patient.id; return () => { activePatient.current = null; }; }, [patient.id]);

  // the message and focus target are kept in this page's state; the history entry is cleared so a refresh does not announce them again
  useEffect(() => { if (returned) navigate(".", { replace: true, state: null }); }, []);                         // eslint-disable-line react-hooks/exhaustive-deps

  const loadDrafts = useCallback((signal?: AbortSignal) => {
    if (!canPrescribe) return;
    listDrafts(patient.id, signal).then((r) => { setDrafts(r.drafts); setFailed(false); }).catch(() => { if (!signal?.aborted) setFailed(true); });
  }, [patient.id, canPrescribe]);
  const loadRecords = useCallback((signal?: AbortSignal) => {
    listRecords(patient.id, signal).then((r) => { setRecords(r.prescriptions); setFailed(false); }).catch(() => { if (!signal?.aborted) setFailed(true); });
  }, [patient.id]);

  useEffect(() => {
    const controller = new AbortController();
    getWorkflowOptions(controller.signal).then(setOptions).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    loadDrafts(controller.signal);
    loadRecords(controller.signal);
    getSafety(patient.id, controller.signal).then(setSafety).catch(() => { if (!controller.signal.aborted) setSafety("failed"); });
    return () => controller.abort();
  }, [patient.id, loadDrafts, loadRecords]);

  if (failed && (options === null || drafts === null || records === null)) return <ErrorState title="Could not load the prescriptions" description="Do not assume none are recorded. Check your connection and reload the page." />;
  if (options === null || drafts === null || records === null) return <LoadingState label="Loading the prescriptions…" />;

  const fromList: ComposerEntryState = { fromList: true };

  async function amend(id: string) {
    const startedFor = patient.id;
    const stillHere = () => activePatient.current === startedFor;
    try {
      const started = await amendPrescription(id, newKey());
      if (!stillHere()) return;
      refreshCount("prescriptions");   // ALV-N039 Phase B: an amendment opens a draft
      const notice = started.replayed ? "An amendment of this prescription is already open as a draft." : "An amendment was started as a draft. The original stays active until you finalize it.";
      navigate(urls.draft(started.draft.id), { state: { ...fromList, notice } satisfies ComposerEntryState });
    } catch (err) {
      if (!stillHere()) return;
      setStatus(`The amendment could not be started: ${err instanceof ApiError ? err.message : "the connection dropped. Try again."}`);
    }
  }

  /** ALV-N026 S6: issues the prescription on the server (once per click: one key) and opens the PDF it makes; a refusal is shown and nothing is printed. */
  async function print(id: string, kind: IssueKind) {
    const key = newKey();
    try {
      await openPdf(async () => prescriptionIssuePdfUrl((await issuePrescription(id, kind, key)).id));
      setStatus(kind === "Print" ? "The prescription was issued and opened as a PDF." : "A record copy dated today was issued and opened as a PDF.");
    } catch (err) {
      setStatus(`Nothing was printed. ${err instanceof ApiError ? err.message : "The connection dropped. Try again."}`);
    }
  }

  async function end(kind: "cancel" | "discontinue", id: string, reason: string): Promise<string | null> {
    try {
      const done = await (kind === "cancel" ? cancelPrescription : discontinuePrescription)(id, reason);
      setStatus(done.replayed ? `This prescription was already ${done.record.status.toLowerCase()}; nothing new was recorded.` : `${done.record.medication} ${done.record.status.toLowerCase()} and logged.`);
      loadRecords();
      return null;
    } catch (err) {
      const listed = err instanceof ApiError && Array.isArray(err.body.problems) ? (err.body.problems as { message: string }[]).map((p) => p.message).join(" ") : "";
      return `Nothing was recorded. ${listed || (err instanceof ApiError ? err.message : "The connection dropped. Try again.")}`;
    }
  }

  return (
    <section className="alv-clinical alv-rx" aria-labelledby="alv-rx-title">
      <h2 id="alv-rx-title" className="alv-workspace__section-title">Prescriptions</h2>
      <p className="alv-rx__banner" role="note"><strong>Not configured:</strong> {options.decisionSupportMessage}</p>
      <p className="alv-clinical__status" role="status" aria-live="polite">{status ?? (canPrescribe ? "Nothing is final until you finalize a draft." : "You can read and print these but your role cannot prescribe.")}</p>
      {failed && <p className="alv-clinical__meta" role="alert">Could not refresh the prescriptions. What is shown may be out of date.</p>}

      {canPrescribe && (
        <>
          <button type="button" className="btn btn-primary" onClick={() => navigate(urls.new, { state: fromList })}>New prescription</button>
          <h3>Drafts</h3>
          {drafts.length === 0 ? <p className="alv-clinical__meta">No draft is open for this patient.</p> : (
            <ul className="alv-rx__list" aria-label="Open drafts">
              {drafts.map((d) => (
                <li key={d.id} className="alv-rx__item">
                  <h4 className="alv-rx__medication">{d.medication}{d.supersedesPrescriptionId ? " (amendment)" : ""}</h4>
                  <p className="alv-clinical__meta">Last changed by {d.updatedByName ?? "an unnamed user"} on {when(d.updatedAtUtc)}.</p>
                  <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => navigate(urls.draft(d.id), { state: fromList })}>Continue draft {d.medication}</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <PrescriptionSafetyPanel safety={safety} assessment={null} doseLimitation={options.doseLimitation} allergyLimitation={options.allergyLimitation} />

      <h3>Prescriptions on record</h3>
      <PrescriptionRecordList records={records} canPrescribe={canPrescribe} focusId={returned?.finalizedId ?? null}
        onPrint={(id, kind) => void print(id, kind)} onAmend={(id) => void amend(id)} onEnd={end} />
    </section>
  );
}
