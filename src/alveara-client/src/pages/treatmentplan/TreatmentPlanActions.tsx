import { useId, useState } from "react";
import { SidePanel } from "../../components/surface/SidePanel";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import { isNetworkFailure } from "../../services/clinicalApi";
import type { Diagnosis } from "../../services/diagnosisApi";
import { planFieldErrorsOf, renameTreatmentPlan, withdrawPlanItem, withdrawTreatmentPlan } from "../../services/treatmentPlansApi";
import type { PlanItem, PlanningProcedure, TreatmentPlan } from "../../services/treatmentPlansApi";
import { TreatmentPlanAddItemForm } from "./TreatmentPlanAddItemForm";
import { TreatmentPlanAdoptCompletion } from "./TreatmentPlanAdoptCompletion";
import { TreatmentPlanReviewComplete } from "./TreatmentPlanReviewComplete";
import { TreatmentPlanDecisionForm } from "./TreatmentPlanDecisionForm";
import { TreatmentPlanReasonForm } from "./TreatmentPlanReasonForm";
import { TreatmentPlanReferenceCodeForm } from "./TreatmentPlanReferenceCodeForm";
import { TreatmentPlanReviseForm } from "./TreatmentPlanReviseForm";
import { acceptedOpenItems, titleGap } from "./treatmentPlanRules";

export interface ChangeProps {
  /** Called with the plan as the server now holds it, after a change. */
  onChanged: (plan: TreatmentPlan, text: string) => void;
  /** A stale change: the panel shows the conflict banner and reloads. */
  onConflict: () => void;
}

/** The control on one active procedure: withdraw it, with a reason (a procedure is never edited or deleted). */
export function WithdrawItemControl({ plan, item, onChanged, onConflict }: ChangeProps & { plan: TreatmentPlan; item: PlanItem }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setOpen(true)}>Withdraw {item.procedureCode}</button>;
  return (
    <TreatmentPlanReasonForm title={`Withdraw ${item.procedureCode} from this plan`} hint="The procedure stays on the plan, marked Withdrawn with your reason, and its fee leaves the estimate total." question="Why is this procedure being withdrawn?"
      button="Withdraw procedure" past="withdrawn" act={(reason) => withdrawPlanItem(plan, item.id, reason)} onDone={(p) => { setOpen(false); onChanged(p, `${item.procedureCode} withdrawn from the plan.`); }} onConflict={onConflict} onCancel={() => setOpen(false)} />
  );
}

function RenameForm({ plan, onChanged, onConflict, onCancel }: ChangeProps & { plan: TreatmentPlan; onCancel: () => void }) {
  const [title, setTitle] = useState(plan.title);
  const [reason, setReason] = useState("");   // ALV-N023 (DR-5)
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function save() {
    const gap = titleGap(title);
    if (gap) return setNote(`Not renamed: ${gap}`);
    if (title.trim() !== plan.title && reason.trim() === "") return setNote("Not renamed: say why the plan is being renamed.");
    setBusy(true);
    setNote(null);
    try {
      onChanged(await renameTreatmentPlan(plan, title.trim(), reason.trim()), "Treatment plan renamed.");
    } catch (err) {
      const fields = Object.values(planFieldErrorsOf(err));
      if (isConcurrencyConflict(err)) { setNote("Not renamed: someone else changed this treatment plan. Reload and try again."); onConflict(); }
      else if (fields.length > 0) setNote(`Not renamed: ${fields.join(" ")}`);
      else if (isNetworkFailure(err)) setNote("Not renamed: the connection dropped. Try again.");
      else setNote(`Not renamed: ${err instanceof ApiError ? err.message : "something went wrong."}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="alv-dx__form" aria-label="Rename this treatment plan" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {note && <p className="alv-dx__message" role="alert">{note}</p>}
      <label htmlFor={id}>New title
        <input id={id} type="text" maxLength={250} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label htmlFor={`${id}-why`}>Why is it being renamed?
        <input id={`${id}-why`} type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="alv-clinical__row-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>Save title</button>
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

type Mode = "add" | "rename" | "revise" | "code" | "accept" | "decline" | "adopt" | "review" | "withdraw" | null;

interface Props extends ChangeProps { plan: TreatmentPlan; diagnoses: Diagnosis[]; procedures: PlanningProcedure[] }

/**
 * What a person who may change plans can do with one that is still Proposed: add a procedure, revise its content (phases, rationale, explanation), rename it, give it a reference code, or withdraw it with a reason. One form is open at a time.
 *
 * ALV-N027 S3-11 (Amendment A4 R03, F2g, rows 111, 113, 119, 120): Add procedure, Revise, Review and complete (wide) and Adopt open their forms (unchanged) in side panels; the other forms stay inline for now (F5).
 */
export function TreatmentPlanActions({ plan, diagnoses, procedures, onChanged, onConflict }: Props) {
  const [mode, setMode] = useState<Mode>(null);
  const [saving, setSaving] = useState(false);
  const [reviewSaved, setReviewSaved] = useState(false);   // the completion is saved: nothing in the review panel is unsaved any more
  const done = (p: TreatmentPlan, text: string) => { setMode(null); onChanged(p, text); };
  const cancel = () => setMode(null);
  // ALV-N027 S3-11 (A4): a form's own Cancel asks the discard question like Escape. Adopt and Review close themselves through the same callback after a
  // successful save (and from the result screen), so they get the plain close; Escape and the close button still ask there.
  const ask = () => requestCloseActive(cancel);
  const heading = `alv-tp-plan-${plan.id}`;      // focus goes back here when the opener has gone (D-4)

  return (
    <div className="alv-tp__actions">
      {/* ALV-N023 (PD-14, addendum 01): a locked plan (finished, with completed care) offers only the warned Revise anyway, and (addendum 01 amendment 01) the
          reconciliation action Adopt earlier completions while the server reports a legacy completion to adopt; adopting does not unlock the plan */}
      {mode === null && plan.locked && (
        <div className="alv-tp__action-group" role="group" aria-label="Plan actions">
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setMode("revise")}>Revise anyway…</button>
          {plan.hasAdoptable && <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode("adopt")}>Adopt earlier completions…</button>}
        </div>
      )}
      {/* D-03: the plan's answers, its content changes and Withdraw are grouped apart; only buttons that can act are shown (F-178, F-180, F-187, F-189, F-222) */}
      {mode === null && !plan.locked && (
        <>
          {((plan.unansweredCount ?? 0) > 0 || acceptedOpenItems(plan).length > 0 || plan.hasAdoptable) && (
            <div className="alv-tp__action-group" role="group" aria-label="Answers and completion">
              {(plan.unansweredCount ?? 0) > 0 && <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode("accept")}>Accept all unanswered</button>}
              {(plan.unansweredCount ?? 0) > 0 && <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode("decline")}>Decline all unanswered</button>}
              {acceptedOpenItems(plan).length > 0 && <button type="button" className="btn btn-primary btn-sm" onClick={() => setMode("review")}>Review and complete…</button>}
              {plan.hasAdoptable && <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode("adopt")}>Adopt earlier completions…</button>}
            </div>
          )}
          <div className="alv-tp__action-group" role="group" aria-label="Plan changes">
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode("add")}>Add procedure</button>
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode("revise")}>Revise plan</button>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setMode("rename")}>Rename plan</button>
            {plan.referenceCode === null && <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setMode("code")}>Set reference code</button>}
          </div>
          <div className="alv-tp__action-group alv-tp__action-group--quiet" role="group" aria-label="Withdraw">
            <button type="button" className="btn btn-link btn-sm" onClick={() => setMode("withdraw")}>Withdraw plan</button>
          </div>
        </>
      )}
      <SidePanel open={mode === "add"} title={`Add a procedure to ${plan.title}`} busy={saving} onClose={cancel} returnFocusTo={heading}>
        {mode === "add" && <TreatmentPlanAddItemForm plan={plan} diagnoses={diagnoses} procedures={procedures} onDone={(p) => done(p, "Procedure added to the plan.")} onConflict={onConflict} onCancel={ask} onBusyChange={setSaving} />}
      </SidePanel>
      {mode === "accept" && <TreatmentPlanDecisionForm plan={plan} decision="Accepted" onDone={done} onConflict={onConflict} onCancel={cancel} />}
      {mode === "decline" && <TreatmentPlanDecisionForm plan={plan} decision="Declined" onDone={done} onConflict={onConflict} onCancel={cancel} />}
      <SidePanel open={mode === "adopt"} title={`Adopt an earlier completion into ${plan.title}`} busy={saving} onClose={cancel} returnFocusTo={heading}>
        {mode === "adopt" && <TreatmentPlanAdoptCompletion plan={plan} onChanged={onChanged} onConflict={onConflict} onClose={cancel} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={mode === "review"} title={`Review and complete procedures of ${plan.title}`} width="wide" busy={saving} dirty={reviewSaved ? false : undefined} onClose={() => { setReviewSaved(false); cancel(); }} returnFocusTo={heading}>
        {mode === "review" && <TreatmentPlanReviewComplete plan={plan} onChanged={onChanged} onConflict={onConflict} onClose={() => { setReviewSaved(false); cancel(); }} onBusyChange={setSaving} onSaved={() => setReviewSaved(true)} />}
      </SidePanel>
      <SidePanel open={mode === "revise"} title={plan.locked ? `Revise ${plan.title} anyway` : `Revise ${plan.title}`} busy={saving} onClose={cancel} returnFocusTo={heading}>
        {mode === "revise" && <TreatmentPlanReviseForm plan={plan} reviseAnyway={plan.locked === true} onDone={done} onConflict={onConflict} onCancel={ask} onBusyChange={setSaving} />}
      </SidePanel>
      {mode === "code" && <TreatmentPlanReferenceCodeForm plan={plan} onDone={done} onConflict={onConflict} onCancel={cancel} />}
      {mode === "rename" && <RenameForm plan={plan} onChanged={done} onConflict={onConflict} onCancel={cancel} />}
      {mode === "withdraw" && (
        <TreatmentPlanReasonForm title="Withdraw this treatment plan" hint="The plan is kept, marked Withdrawn with your reason, and can no longer be changed." question="Why is this plan being withdrawn?"
          button="Withdraw plan" past="withdrawn" act={(reason) => withdrawTreatmentPlan(plan, reason)} onDone={(p) => done(p, "Treatment plan withdrawn.")} onConflict={onConflict} onCancel={cancel} />
      )}
    </div>
  );
}
