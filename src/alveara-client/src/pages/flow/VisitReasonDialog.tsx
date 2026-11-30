import { useState } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { timeOf } from "../../services/schedulingApi";
import type { VisitCard } from "../../services/visitsApi";
import { ReasonForm } from "./ReasonForm";

/** What the board answers when a reason action is sent: done (with the board update to apply as the dialog closes), refused, or a conflict. */
export type ReasonOutcome =
  | { kind: "done"; apply: () => void }
  | { kind: "refused"; text: string }
  | { kind: "conflict"; problem: ConcurrencyConflictProblem };

interface Props {
  kind: "undo" | "keep";
  card: VisitCard;
  /** The card heading, focused if the button that opened the dialog is gone when it closes. */
  returnFocusTo: string;
  onSubmit: (reason: string) => Promise<ReasonOutcome>;
  /** Re-reads the visit after a conflict: "kept" while the action is still offered, "gone" when it is not; throws when the re-read fails. */
  onReload: () => Promise<"kept" | "gone">;
  onClose: () => void;
}

type Problem = { kind: "refused"; text: string } | { kind: "conflict"; problem: ConcurrencyConflictProblem } | { kind: "reloadFailed" };

/**
 * ALV-N027 S3-11 (A4 R03 F5, row 28): undo check-in and keep despite blocked time from a Visit board card, in a modal dialog named with the patient and the
 * appointment's time (two visits of one patient on one day are told apart). The required reason is the existing ReasonForm. A typed reason makes closing
 * ask first; a refusal or a conflict is said once, inside, and the reason stays for a retry. Reload after a conflict: kept (the action is still offered:
 * the dialog stays and the next try uses the version just read), gone (the dialog closes and the board shows the visit as it is), failed (said inside,
 * Reload again). While the call runs the dialog cannot be closed or sent again. On success the card closes the dialog and applies the board update in
 * one render, and the board then focuses the visit's heading wherever the card now is.
 */
export function VisitReasonDialog({ kind, card, returnFocusTo, onSubmit, onReload, onClose }: Props) {
  const a = card.appointment;
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const when = `${timeOf(a.startLocal)}–${timeOf(a.endLocal)}`;
  const title = kind === "undo" ? `Undo check-in for ${a.patientName}, ${when}?` : `Keep the appointment for ${a.patientName}, ${when}?`;

  async function submit(reason: string) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const outcome = await onSubmit(reason);
    setBusy(false);
    if (outcome.kind === "done") { onClose(); outcome.apply(); return; }
    setProblem(outcome.kind === "conflict" ? { kind: "conflict", problem: outcome.problem } : { kind: "refused", text: outcome.text });
  }

  async function reload() {
    let result: "kept" | "gone";
    try {
      result = await onReload();
    } catch {
      setProblem({ kind: "reloadFailed" });
      return;
    }
    if (result === "gone") { onClose(); return; }
    setProblem(null);
  }

  return (
    <ModalDialog open title={title} busy={busy} dirty={dirty} onClose={onClose} returnFocusTo={returnFocusTo}>
      <FocusFirstError>
        <ReasonForm
          title={kind === "undo" ? `Undo check-in for ${a.patientName}` : `Keep the appointment for ${a.patientName}`}
          explanation={kind === "undo" ? "The patient goes back to the state before check-in. The check-in stays in the history." : "The appointment stays where it is despite the provider's blocked time, and can be checked in."}
          submitLabel={kind === "undo" ? "Undo check-in" : "Keep appointment"} busy={busy} backLabel="Cancel" onDirtyChange={setDirty}
          onSubmit={(r) => void submit(r)} onCancel={() => requestCloseActive(onClose)}>
          {problem?.kind === "refused" && <p className="flow-card__error" role="alert">{problem.text}</p>}
          {problem?.kind === "conflict" && <ConcurrencyConflictBanner problem={problem.problem} onReload={() => void reload()} />}
          {problem?.kind === "reloadFailed" && (
            <div className="flow-card__error" role="alert">
              <p>Could not reload the visit. Check your connection and try again.</p>
              <Button type="button" onClick={() => void reload()}>Reload current version</Button>
            </div>
          )}
        </ReasonForm>
      </FocusFirstError>
    </ModalDialog>
  );
}
