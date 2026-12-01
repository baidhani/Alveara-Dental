import type { ReactNode } from "react";
import { Button } from "../../components/Button";

export const COMPLETE_KEEP_ID = "cal-complete-keep";

interface Props {
  patientName: string;
  busy: boolean;
  onConfirm: () => void;
  onBack: () => void;
  /** A refusal or a conflict, said once, inside the step. */
  children?: ReactNode;
}

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 16, row 25, U-071 c; owner 2026-11-30): Complete visit as a confirmation step of the appointment drawer (no dialog stacked
 * over the panel). The safe "Keep visit open" has the first focus (the drawer applies it after render). The step holds nothing editable, so the drawer turns
 * Escape into "back to the details" while this step shows; while the completion is sent, Escape, Back and a second press do nothing. The Complete visit button
 * that opens this step is the server's (enabled only when treatment has ended and the checkout is resolved), and the server decides again.
 */
export function CompleteStep({ patientName, busy, onConfirm, onBack, children }: Props) {
  return (
    <div className="cal-panel__actions" role="group" aria-label={`Confirm: Complete visit for ${patientName}`}>
      {children}
      <p>Complete the visit for {patientName}? This cannot be undone.</p>
      <Button variant="primary" disabled={busy} onClick={() => { if (!busy) onConfirm(); }}>{busy ? "Completing…" : "Yes, complete the visit"}</Button>
      <Button id={COMPLETE_KEEP_ID} disabled={busy} onClick={onBack}>Keep visit open</Button>
    </div>
  );
}
