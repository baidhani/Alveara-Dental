import { useState } from "react";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { useRoutedDialog } from "../../components/surface/dialogMessageRouting";
import { requestCloseActive } from "../../components/surface/useSurface";
import { focusAfterSave } from "./TreatmentPlanActions";
import type { PlanItem, TreatmentPlan } from "../../services/treatmentPlansApi";
import type { ChangeProps } from "./TreatmentPlanActions";
import { TreatmentPlanDecisionForm } from "./TreatmentPlanDecisionForm";
import { TreatmentPlanScheduleForm } from "./TreatmentPlanScheduleForm";
import { TreatmentPlanAppointmentLink } from "./TreatmentPlanAppointmentLink";

type Mode = "accept" | "decline" | "schedule" | "book" | null;

/**
 * ALV-015-C01: what a person who may change plans can do with one procedure of a Proposed plan: record that the patient accepted or declined it and mark it scheduled (completing is done on the plan, with Review and complete). Only what makes sense
 * for where the procedure stands is offered (an unanswered procedure cannot be scheduled; a completed one is final and offers nothing). The server checks every call again.
 */
export function TreatmentPlanStateControls({ plan, item, onChanged, onConflict }: ChangeProps & { plan: TreatmentPlan; item: PlanItem }) {
  const [mode, setMode] = useState<Mode>(null);
  const [saving, setSaving] = useState(false);
  // ALV-N027 S3-11 (Amendment A4 R03, F5, rows 115, 117, 118): accept, decline, the target date and the appointment link are modal dialogs titled with the procedure;
  // the row's buttons stay visible; the panel routes a dialog's messages into it (components/surface/dialogMessageRouting)
  useRoutedDialog(mode !== null);
  if (item.completion === "Completed" || plan.locked) return null;                            // ALV-N023: a locked plan offers no item changes
  const heading = `alv-tp-plan-${plan.id}`;
  const done = (p: TreatmentPlan, text: string) => { setMode(null); onChanged(p, text); };
  // an answer removes the button that opened it: focus goes to the plan heading; the target date and the link keep their (still fitting) opener
  const answered = (p: TreatmentPlan, text: string) => { done(p, text); focusAfterSave(heading); };
  const cancel = () => setMode(null);
  const ask = () => requestCloseActive(cancel);
  const linked = !!item.appointment?.live;
  const title = mode === "accept" ? `Accept ${item.procedureCode}` : mode === "decline" ? `Decline ${item.procedureCode}` : mode === "schedule" ? `Target date of ${item.procedureCode}`
    : linked ? `Unlink the appointment of ${item.procedureCode}` : `Link an appointment to ${item.procedureCode}`;
  const accepted = item.acceptance === "Accepted";
  const button = (m: Exclude<Mode, null>, label: string) => <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setMode(m)}>{label}</button>;

  return (
    <div className="alv-tp__controls">
      {(
        <div className="alv-clinical__row-actions">
          {!accepted && button("accept", `Accept ${item.procedureCode}`)}
          {item.acceptance !== "Declined" && button("decline", `Decline ${item.procedureCode}`)}
          {accepted && button("schedule", `${item.scheduling === "Scheduled" ? "Change target date of" : "Set target date of"} ${item.procedureCode}`)}
          {accepted && button("book", `${item.appointment?.live ? "Unlink appointment of" : "Link appointment to"} ${item.procedureCode}`)}
        </div>
      )}
      <ModalDialog open={mode !== null} title={title} busy={saving} onClose={cancel} returnFocusTo={heading}>
        <FocusFirstError>
          {mode === "accept" && <TreatmentPlanDecisionForm plan={plan} item={item} decision="Accepted" onDone={answered} onConflict={onConflict} onCancel={ask} onBusyChange={setSaving} />}
          {mode === "decline" && <TreatmentPlanDecisionForm plan={plan} item={item} decision="Declined" onDone={answered} onConflict={onConflict} onCancel={ask} onBusyChange={setSaving} />}
          {mode === "schedule" && <TreatmentPlanScheduleForm plan={plan} item={item} onDone={done} onCancel={ask} onBusyChange={setSaving} />}
          {mode === "book" && <TreatmentPlanAppointmentLink plan={plan} item={item} onDone={done} onCancel={ask} onBusyChange={setSaving} />}
        </FocusFirstError>
      </ModalDialog>
    </div>
  );
}
