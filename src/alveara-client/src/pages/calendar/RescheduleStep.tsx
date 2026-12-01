import type { FormEvent, ReactNode } from "react";
import { Button } from "../../components/Button";
import type { SchedulingSnapshot } from "../../services/configApi";
import { PlacementFields } from "./PlacementFields";
import type { Placement } from "./PlacementFields";

interface Props {
  snapshot: SchedulingSnapshot;
  /** The new placement being entered; the drawer owns it (and reports whether it differs from the appointment, in the same change event). */
  values: Placement;
  onChange: (next: Placement) => void;
  durationMinutes: number;
  busy: boolean;
  onSubmit: (event: FormEvent) => void;
  onBack: () => void;
  /** Refusals, a conflict and Reload, said once, inside the step. */
  children?: ReactNode;
}

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 16, row 25, U-071 a; owner 2026-11-30): Reschedule as an editable step of the appointment drawer. The form keeps its name
 * ("Reschedule appointment") and its "Save new time"; the way back is "Back to appointment". The refusal wording (explainRefusal) is unchanged and shown here.
 */
export function RescheduleStep({ snapshot, values, onChange, durationMinutes, busy, onSubmit, onBack, children }: Props) {
  return (
    <form className="alv-workspace__form" onSubmit={onSubmit} noValidate aria-label="Reschedule appointment">
      {children}
      <h4 className="alv-workspace__subtitle">Move to</h4>
      <PlacementFields snapshot={snapshot} values={values} onChange={onChange} disabled={busy} durationHint={`Leave blank to keep ${durationMinutes} minutes.`} />
      <div className="cal-panel__actions">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save new time"}</Button>
        <Button type="button" onClick={onBack} disabled={busy}>Back to appointment</Button>
      </div>
    </form>
  );
}
