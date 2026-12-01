import { useState } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { ConfirmDialog } from "../../components/surface/ConfirmDialog";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { timeOf } from "../../services/schedulingApi";
import type { VisitCard } from "../../services/visitsApi";
import type { ReasonOutcome } from "./VisitReasonDialog";

interface Props {
  card: VisitCard;
  /** The card's heading, focused when the button that opened the dialog is gone as it closes. */
  returnFocusTo: string;
  onConfirm: () => Promise<ReasonOutcome>;
  /** Re-reads the visit after a conflict: "kept" while Complete is still offered and enabled, "gone" when it is not; throws when the re-read fails. */
  onReload: () => Promise<"kept" | "gone">;
  onClose: () => void;
}

type Problem = { kind: "refused"; text: string } | { kind: "conflict"; problem: ConcurrencyConflictProblem } | { kind: "reloadFailed" };

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 16, new row 28b, U-071 d; owner 2026-11-30): a Visit card's Complete visit asks in the shared modal confirmation, owned by
 * the board (not the card, so it survives the card moving). It is named with the patient AND the appointment's time, so two visits of one patient are told
 * apart. "Keep it open" has the first focus. While the completion is sent it cannot be closed or pressed again; a refusal or a conflict is said once, inside;
 * Reload: kept (Complete still offered: the dialog stays), gone (it closes and the board shows the visit as it is), failed (said inside). The dialog opens only
 * from the server's enabled Complete action, and the server decides again: it never makes completion available before treatment has ended and checkout is done.
 */
export function VisitCompleteDialog({ card, returnFocusTo, onConfirm, onReload, onClose }: Props) {
  const a = card.appointment;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const outcome = await onConfirm();
    setBusy(false);
    if (outcome.kind === "done") { onClose(); outcome.apply(); return; }
    setProblem(outcome.kind === "conflict" ? { kind: "conflict", problem: outcome.problem } : { kind: "refused", text: outcome.text });
  }

  async function reload() {
    let result: "kept" | "gone";
    try {
      result = await onReload();
    } catch (err) {
      console.warn("Reloading the visit failed", err);
      setProblem({ kind: "reloadFailed" });
      return;
    }
    if (result === "gone") { onClose(); return; }
    setProblem(null);
  }

  return (
    <ConfirmDialog title={`Complete the visit for ${a.patientName}, ${timeOf(a.startLocal)}–${timeOf(a.endLocal)}?`} message="This cannot be undone."
      confirmLabel="Yes, complete the visit" cancelLabel="Keep it open" busy={busy} returnFocusTo={returnFocusTo}
      onAnswer={(yes) => { if (yes) void confirm(); else if (!busy) onClose(); }}>
      {problem?.kind === "refused" && <p className="flow-card__error" role="alert">{problem.text}</p>}
      {problem?.kind === "conflict" && <ConcurrencyConflictBanner problem={problem.problem} onReload={() => void reload()} />}
      {problem?.kind === "reloadFailed" && (
        <div className="flow-card__error" role="alert">
          <p>Could not reload the visit. Check your connection and try again.</p>
          <Button type="button" onClick={() => void reload()}>Reload current version</Button>
        </div>
      )}
    </ConfirmDialog>
  );
}
