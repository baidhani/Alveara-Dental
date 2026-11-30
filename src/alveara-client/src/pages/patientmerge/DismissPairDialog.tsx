import { useState } from "react";
import { Button } from "../../components/Button";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { briefName, dismissPair, mergeErrorMessage, REASON_MAX } from "../../services/patientMergesApi";
import type { DuplicatePair } from "../../services/patientMergesApi";

interface Props {
  pair: DuplicatePair;
  /** Element id focused when the dialog closes and its opener is gone (a dismissed pair leaves the list). */
  returnFocusTo: string;
  onClose: () => void;
  /** Called after the server stored the dismissal; the page reloads the list and says so. */
  onDismissed: (pair: DuplicatePair) => void;
}

/**
 * ALV-N027 S3-11 (A4 F5, row 16): marking a suggested pair as not duplicates, in a modal dialog named after the pair. The reason is required, as before
 * (ALV-N025 F-148: a visible label and one line of instruction). A typed reason makes closing ask first; the required-reason refusal and a server failure
 * are said once, inside the dialog, and focused; while the call runs the dialog cannot be closed or sent again. The server call and its audit are unchanged.
 */
export function DismissPairDialog({ pair, returnFocusTo, onClose, onDismissed }: Props) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const names = `${briefName(pair.first)} and ${briefName(pair.second)}`;
  const key = `${pair.first.id}-${pair.second.id}`;

  async function confirm() {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed === "" || trimmed.length > REASON_MAX) { setError(`Write why these are different people (up to ${REASON_MAX} characters).`); return; }
    setBusy(true);
    setError(null);
    try {
      await dismissPair(pair.first.id, pair.second.id, trimmed);
    } catch (err) {
      setError(mergeErrorMessage(err));
      setBusy(false);
      return;
    }
    setBusy(false);
    onDismissed(pair);
  }

  return (
    <ModalDialog open title={`Mark ${names} as not duplicates?`} busy={busy} dirty={reason !== ""} onClose={onClose} returnFocusTo={returnFocusTo}>
      <FocusFirstError>
        <form onSubmit={(e) => { e.preventDefault(); void confirm(); }} noValidate>
          {error && <p role="alert" className="alv-fu-error">{error}</p>}
          <label className="alv-merge__reason-label" htmlFor={`why-${key}`}>Reason (required)</label>
          <span id={`why-help-${key}`} className="alv-merge__reason-help">Say how you know {briefName(pair.first)} and {briefName(pair.second)} are different people, for example “different parents, checked ID”.</span>
          <input id={`why-${key}`} className="alv-form-field__input" value={reason} maxLength={REASON_MAX} required aria-describedby={`why-help-${key}`} aria-invalid={error !== null && reason.trim() === "" ? true : undefined}
            onChange={(e) => setReason(e.target.value)} autoComplete="off" disabled={busy} />
          <div className="alv-fu-actions">
            <Button type="submit" variant="primary" busy={busy} aria-label={`Confirm: ${names} are not duplicates`}>Confirm</Button>
            <Button type="button" onClick={() => requestCloseActive(onClose)} disabled={busy}>Cancel</Button>
          </div>
        </form>
      </FocusFirstError>
    </ModalDialog>
  );
}
