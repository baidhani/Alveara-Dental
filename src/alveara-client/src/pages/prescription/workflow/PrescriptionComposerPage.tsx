import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ErrorState, LoadingState } from "../../../components/StatePatterns";
import { useUnsavedChangesRegistry } from "../../../contexts/unsavedChangesStore";
import { ApiError } from "../../../services/authApi";
import { getDraft, getWorkflowOptions } from "../../../services/prescriptionWorkflowApi";
import type { DraftView, WorkflowOptions } from "../../../services/prescriptionWorkflowApi";
import { getSafety } from "../../../services/safetyApi";
import type { SafetyContext } from "../../../services/safetyApi";
import { useWorkspaceCountRefresh } from "../../../app/workspaceCounts";
import { DraftComposer } from "./DraftComposer";
import { composerUrls, REFUSAL_TEXT } from "./prescriptionRoutes";
import type { ComposerEntryState, DraftLinkRefusal, ListReturnState } from "./prescriptionRoutes";
import "../Prescription.css";
import "./PrescriptionWorkflow.css";

interface Props { patientId: string }

/**
 * ALV-N042: the composer routes `prescriptions/new` and `prescriptions/drafts/:draftId` (mounted only for people holding ViewPrescriptions and ManagePrescriptions; see App.tsx).
 *
 * Instance rule: one composer instance per (patient, draft) - moving to another draft URL or another patient mounts a fresh instance, so an earlier draft can never show under a later URL and every late
 * response of the earlier instance is dropped (its requests are aborted on unmount). The one exception is the composer's own first save: `/new` is replaced with `/drafts/{id}` of the draft THIS instance
 * created, and that instance stays mounted with everything typed.
 */
export function PrescriptionComposerPage({ patientId }: Props) {
  const { draftId } = useParams();
  const [instance, setInstance] = useState({ patientId, draftId, created: null as string | null, generation: 0 });
  let current = instance;
  if (instance.patientId !== patientId || instance.draftId !== draftId) {                                      // the URL moved: decided while rendering, before anything of the old instance is drawn again
    const ownFirstSave = instance.patientId === patientId && instance.draftId === undefined && draftId !== undefined && draftId === instance.created;
    current = { patientId, draftId, created: ownFirstSave ? instance.created : null, generation: ownFirstSave ? instance.generation : instance.generation + 1 };
    setInstance(current);
  }
  return <ComposerInstance key={`${patientId}:${current.generation}`} patientId={patientId} draftId={draftId} onCreated={(id) => setInstance((i) => ({ ...i, created: id }))} />;
}

type Loaded = { kind: "loading" } | { kind: "ready"; draft: DraftView | null } | { kind: "refused"; reason: DraftLinkRefusal };

interface InstanceProps { patientId: string; draftId: string | undefined; onCreated: (draftId: string) => void }

function ComposerInstance({ patientId, draftId, onCreated }: InstanceProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const refreshCount = useWorkspaceCountRefresh();   // ALV-N039 Phase B: the Prescriptions tab count follows a draft created, finalized or discarded here
  const urls = composerUrls(patientId);
  const [entry] = useState<ComposerEntryState>(() => (location.state as ComposerEntryState | null) ?? {});
  const [initialDraftId] = useState(draftId);                                                              // a later replace to this instance's own draft does not reload it
  const [loaded, setLoaded] = useState<Loaded>(initialDraftId === undefined ? { kind: "ready", draft: null } : { kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [options, setOptions] = useState<WorkflowOptions | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [safety, setSafety] = useState<SafetyContext | null | "failed">(null);
  const [leaving, setLeaving] = useState<{ to: string; state?: ListReturnState } | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const anyDirty = useUnsavedChangesRegistry()?.anyDirty ?? false;
  const heading = useRef<HTMLHeadingElement>(null);
  const replaced = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    getWorkflowOptions(controller.signal).then(setOptions).catch(() => { if (!controller.signal.aborted) setOptionsFailed(true); });
    getSafety(patientId, controller.signal).then(setSafety).catch(() => { if (!controller.signal.aborted) setSafety("failed"); });
    return () => controller.abort();
  }, [patientId]);

  // the ownership check: nothing of the draft is drawn, and no composer (so no write) exists, until the draft is known to be this patient's and still open
  useEffect(() => {
    if (initialDraftId === undefined) return;
    const controller = new AbortController();
    getDraft(initialDraftId, controller.signal).then((d) => {
      if (controller.signal.aborted) return;
      if (d.draft.patientId !== patientId) setLoaded({ kind: "refused", reason: "wrong-patient" });
      else if (d.draft.status !== "Draft") setLoaded({ kind: "refused", reason: "closed" });
      else setLoaded({ kind: "ready", draft: d.draft });
    }).catch((err: unknown) => {
      if (controller.signal.aborted) return;
      setLoaded({ kind: "refused", reason: err instanceof ApiError && err.status === 404 ? "not-found" : "failed" });
    });
    return () => controller.abort();
  }, [initialDraftId, patientId, attempt]);

  useEffect(() => { if (loaded.kind === "ready" && options) heading.current?.focus(); }, [loaded.kind, options]);

  // navigations that follow a save wait until the composer has reported that nothing is unsaved, so the leave question is not asked about work that was just saved
  useEffect(() => {
    if (created && !anyDirty && !replaced.current) { replaced.current = true; navigate(urls.draft(created), { replace: true, state: location.state }); }
  }, [created, anyDirty]);                                                                                     // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (leaving && !anyDirty) navigate(leaving.to, { replace: true, state: leaving.state });
  }, [leaving, anyDirty, navigate]);

  const listLink = <Link to={urls.list}>Prescriptions</Link>;

  if (loaded.kind === "refused") {
    return (
      <section className="alv-clinical alv-rx" aria-labelledby="alv-rxc-title">
        <h2 id="alv-rxc-title" className="alv-workspace__section-title">Prescription draft</h2>
        <p role="alert">{REFUSAL_TEXT[loaded.reason]}</p>
        <div className="alv-clinical__row-actions">
          {loaded.reason === "failed" && <button type="button" className="btn btn-outline-primary" onClick={() => { setLoaded({ kind: "loading" }); setAttempt((n) => n + 1); }}>Try again</button>}
          {listLink}
        </div>
      </section>
    );
  }
  if (optionsFailed) return <ErrorState title="Could not load the prescription composer" description="Nothing was changed. Check your connection and reload the page." />;
  if (loaded.kind === "loading" || options === null) return <LoadingState label="Loading the draft…" />;

  /** Close: a composer the list opened goes Back (so the next Back does not reopen it); one opened directly is replaced by the list. Both ask first about unsaved edits (NavigationGuard). */
  const close = () => { if (entry.fromList) navigate(-1); else navigate(urls.list, { replace: true }); };

  return (
    <section className="alv-clinical alv-rx" aria-labelledby="alv-rxc-title">
      <h2 id="alv-rxc-title" ref={heading} tabIndex={-1} className="alv-workspace__section-title">Prescription composer</h2>
      <p className="alv-rx__banner" role="note"><strong>Not configured:</strong> {options.decisionSupportMessage}</p>
      <p className="alv-clinical__status" role="status" aria-live="polite">{entry.notice ?? "Nothing is final until you finalize a draft."}</p>
      <p>{listLink}</p>
      <DraftComposer patientId={patientId} options={options} draft={loaded.draft} safety={safety}
        onChanged={(d) => { if (initialDraftId === undefined && created === null && d.id !== draftId) { onCreated(d.id); setCreated(d.id); refreshCount("prescriptions"); } }}
        onClosed={close}
        onFinalized={(record, text) => { refreshCount("prescriptions"); setLeaving({ to: urls.list, state: { status: text, finalizedId: record.id } }); }}
        onDiscarded={(text) => { refreshCount("prescriptions"); setLeaving({ to: urls.list, state: { status: text } }); }} />
    </section>
  );
}
