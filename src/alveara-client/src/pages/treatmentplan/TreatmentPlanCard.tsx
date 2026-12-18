import { useEffect, useRef, useState } from "react";
import { JustSavedLabel } from "../../components/surface/JustSavedLabel";
import { justSavedRowId } from "../../components/surface/useJustSaved";
import type { Diagnosis } from "../../services/diagnosisApi";
import type { PlanningProcedure, TreatmentPlan } from "../../services/treatmentPlansApi";
import { TreatmentPlanActions, WithdrawItemControl } from "./TreatmentPlanActions";
import type { ChangeProps } from "./TreatmentPlanActions";
import { TreatmentPlanEstimate } from "./TreatmentPlanEstimate";
import { TreatmentPlanPatientCopy } from "./TreatmentPlanPatientCopy";
import { TreatmentPlanPhaseGroups } from "./TreatmentPlanPhaseGroups";
import { TreatmentPlanRevisions } from "./TreatmentPlanRevisions";
import { TreatmentPlanStateControls } from "./TreatmentPlanStateControls";
import { TreatmentPlanActivity } from "./TreatmentPlanActivity";
import { PlanSectionTabs } from "./PlanSectionTabs";
import { answerWords, formatFee, planStateWords, when } from "./treatmentPlanRules";
import { useDateFormat } from "../../time/dateFormat";

interface Props extends Partial<ChangeProps> {
  plan: TreatmentPlan;
  /** Whether the person may change plans. It only decides which controls are drawn (the server checks every call). */
  canWrite?: boolean;
  diagnoses?: Diagnosis[];
  procedures?: PlanningProcedure[];
  /** The patient's name for the patient copy, when the record has one. */
  patientName?: string;
  /** ALV-N027 S3-11 (A4 D-10): this plan was just saved; it shows the "Just saved" label. */
  justSaved?: boolean;
}

export type PlanSectionId = "procedures" | "details" | "activity" | "versions";
/** ALV-N038 OD-2: the sections of a plan, in this order; Procedures is selected first. Procedures and Plan details need no request, so they are mounted from the start. */
const SECTION_LABELS: Record<PlanSectionId, string> = { procedures: "Procedures", details: "Plan details", activity: "Activity", versions: "Versions" };

/**
 * One treatment plan (ALV-N038, U-012): a header that is always visible - the title and state, the revision, reference code and patient's answer, the labelled practice-fee
 * estimate, the lock or withdrawal note, the Patient copy (for every reader of a plan that is not withdrawn) and, for people who may change the plan, every plan action - and
 * below it the plan's sections as tabs: Procedures (selected first), Plan details, Activity and Versions. Each card keeps its own selected tab and what was opened in it;
 * cards are keyed by plan id, so that survives the reload after a save. A withdrawn plan is shown as Withdrawn with who withdrew it and why; nothing is ever deleted.
 */
export function TreatmentPlanCard({ plan, canWrite = false, diagnoses = [], procedures = [], patientName, onChanged, onConflict, justSaved = false }: Props) {
  useDateFormat();
  const [copy, setCopy] = useState(false);
  const [section, setSection] = useState<PlanSectionId>("procedures");
  const [mounted, setMounted] = useState<ReadonlySet<string>>(() => new Set(["procedures", "details"]));
  const copyButton = useRef<HTMLButtonElement>(null);
  const copyWasOpen = useRef(false);
  const withdrawn = plan.status === "Withdrawn";
  const change = canWrite && !withdrawn && onChanged && onConflict ? { onChanged, onConflict } : null;
  const idBase = `alv-tp-${plan.id}`;
  const copyId = `${idBase}-copy`;

  // OD-3: opening the preview moves focus into it; closing it returns focus to the Patient copy button (the tabs come back as they were)
  useEffect(() => {
    if (copy) document.getElementById(`${copyId}-title`)?.focus();
    else if (copyWasOpen.current) copyButton.current?.focus();
    copyWasOpen.current = copy;
  }, [copy, copyId]);

  function select(id: string) {
    setSection(id as PlanSectionId);
    setMounted((m) => (m.has(id) ? m : new Set([...m, id])));
  }

  const procedurePanel = <TreatmentPlanPhaseGroups plan={plan} control={change && !plan.locked ? (i) => (i.isWithdrawn ? null : <><TreatmentPlanStateControls plan={plan} item={i} {...change} />{i.completion === "Completed" ? null : <WithdrawItemControl plan={plan} item={i} {...change} />}</>) : undefined} />;
  const detailsPanel = (
    <>
      <p className="alv-clinical__meta">
        Created{plan.createdByName ? ` by ${plan.createdByName}` : ""} on {when(plan.createdAtUtc)}
        {plan.updatedAtUtc ? ` · last changed${plan.updatedByName ? ` by ${plan.updatedByName}` : ""} on ${when(plan.updatedAtUtc)}` : ""}
      </p>
      {plan.clinicalRationale && <p className="alv-tp__words"><strong>Clinical rationale:</strong> {plan.clinicalRationale}</p>}
      {plan.patientExplanation && <p className="alv-tp__words"><strong>For the patient:</strong> {plan.patientExplanation}</p>}
      <TreatmentPlanEstimate plan={plan} />
    </>
  );

  return (
    <li className={`alv-dx__item alv-tp__card${withdrawn ? " alv-dx__item--withdrawn" : ""}`} id={justSavedRowId(plan.id)}>
      <div className="alv-tp__header">
        <h3 className="alv-dx__label" id={`alv-tp-plan-${plan.id}`} tabIndex={-1}>{plan.title} <span className="alv-dx__badge" data-testid="plan-state">{planStateWords(plan)}</span>{justSaved && <JustSavedLabel />}</h3>
        {plan.locked && <p className="alv-clinical__meta">This plan contains completed care and is finished, so it can no longer be changed. A correction is made with Revise anyway.</p>}
        {withdrawn && <p className="alv-clinical__meta">Withdrawn{plan.withdrawnByName ? ` by ${plan.withdrawnByName}` : ""}{plan.withdrawnAtUtc ? ` on ${when(plan.withdrawnAtUtc)}` : ""}: {plan.withdrawnReason}</p>}
        <p className="alv-clinical__meta">Revision {plan.currentRevision}{plan.referenceCode ? ` · Reference code ${plan.referenceCode}` : ""}</p>
        {!withdrawn && (plan.unansweredCount ?? 1) > 0 && <p className="alv-clinical__meta">Patient&apos;s answer: {answerWords(plan.acceptanceStatus)}</p>}
        <p className="alv-tp__header-estimate" data-testid="plan-header-estimate">
          <strong>Estimated total</strong> (practice fees, not an insurance estimate): <strong>{formatFee(plan.estimateTotal)}</strong> for {plan.activeItemCount} {plan.activeItemCount === 1 ? "procedure" : "procedures"}
          {plan.activeItemCount > 0 ? ` · accepted so far ${formatFee(plan.acceptedEstimateTotal)}` : ""}
        </p>
        {!withdrawn && (
          <div className="alv-tp__action-group alv-tp__view-group" role="group" aria-label="View">
            <button ref={copyButton} type="button" className="btn btn-outline-secondary btn-sm" aria-expanded={copy} aria-controls={copyId} onClick={() => setCopy(!copy)}>Patient copy</button>
          </div>
        )}
        {change && <TreatmentPlanActions plan={plan} diagnoses={diagnoses} procedures={procedures} {...change} />}
      </div>
      {!withdrawn && copy && (
        <div id={copyId}>
          <TreatmentPlanPatientCopy plan={plan} patientName={patientName} titleId={`${copyId}-title`} onClose={() => setCopy(false)} />
        </div>
      )}
      <PlanSectionTabs idBase={idBase} label={`Sections of ${plan.title}`} selected={section} onSelect={select} mounted={mounted} hidden={!withdrawn && copy}
        sections={[
          { id: "procedures", label: SECTION_LABELS.procedures, content: procedurePanel },
          { id: "details", label: SECTION_LABELS.details, content: detailsPanel },
          { id: "activity", label: SECTION_LABELS.activity, content: <TreatmentPlanActivity plan={plan} selected={section === "activity"} /> },
          { id: "versions", label: SECTION_LABELS.versions, content: <TreatmentPlanRevisions plan={plan} selected={section === "versions"} /> },
        ]} />
    </li>
  );
}
