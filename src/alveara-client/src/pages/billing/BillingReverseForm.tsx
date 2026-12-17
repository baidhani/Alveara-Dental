import { useId, useRef, useState } from "react";
import { newKey } from "../../services/clinicalApi";
import { entryKindLabel, formatMoney, reverseEntry } from "../../services/billingApi";
import type { BillingAccount, BillingEntry } from "../../services/billingApi";
import { NOT_RECORDED_FIX_FIELDS, describeBillingFailure } from "./billingFailure";

interface Props {
  account: BillingAccount;
  entry: BillingEntry;
  onDone: (account: BillingAccount, text: string) => void;
  onConflict: () => void;
  onCancel: () => void;
  /** ALV-N028 U-139: the account is being read again after a conflict ("loading") or that read failed ("failed"): either way the reversal is blocked. */
  reload?: "idle" | "loading" | "failed";
  onRetryReload?: () => void;
}

/**
 * ALV-007-C01: undo one earlier entry. Nothing is edited or removed: a new entry is added that is exactly the opposite and says why. Reversing a payment releases what it was applied to; a charge that payments are
 * still applied to cannot be reversed until they are, and a reversal can never be reversed (the server refuses each and says so). The reason is required.
 */
/** ALV-N027 S3-11 (A4 F5, row 138): the dialog's title - what is reversed (it was the form's heading). */
export const reverseTitle = (entry: { kind: string; entryNumber: number; amount: number }) => `Reverse ${entryKindLabel(entry.kind).toLowerCase()} ${entry.entryNumber} (${formatMoney(entry.amount)})`;

export function BillingReverseForm({ account, entry, onDone, onConflict, onCancel, onBusyChange, reload = "idle", onRetryReload }: Props & { onBusyChange?: (busy: boolean) => void }) {
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ key: string; signature: string } | null>(null);
  const id = useId();

  async function submit() {
    if (busy || reload !== "idle") return;                                       // U-139: never sent with the old version while it is re-read
    if (reason.trim() === "") { setFieldError("A reversal needs a reason, so the history explains it."); setMessage(NOT_RECORDED_FIX_FIELDS); return; }
    const signature = JSON.stringify([account.rowVersion, entry.entryNumber, reason.trim()]);
    if (attempt.current?.signature !== signature) attempt.current = { key: newKey(), signature };
    setBusy(true);
    onBusyChange?.(true);
    setMessage(null);
    setFieldError(null);
    try {
      const updated = await reverseEntry(account, attempt.current.key, entry.entryNumber, reason.trim());
      onDone(updated, `${entryKindLabel(entry.kind)} ${entry.entryNumber} reversed. Balance owed is now ${formatMoney(updated.balanceOwed)}.`);
    } catch (err) {
      const failure = describeBillingFailure(err);
      setMessage(failure.message);
      setFieldError(failure.fields.reason ?? failure.fields.entryNumber ?? null);
      if (failure.conflict) onConflict();
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form className="alv-dx__form" aria-label={`Reverse entry ${entry.entryNumber}`} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {/* ALV-N027 F5 (row 138): "Reverse <kind> <n> (<amount>)" is the dialog's title */}
      <p className="alv-clinical__meta">This adds an entry that undoes it. The original stays in the history exactly as it was.</p>
      {message && <p className="alv-dx__message" role="alert">{message}</p>}
      <label htmlFor={`${id}-reason`}>Why is it being reversed?
        <input id={`${id}-reason`} type="text" maxLength={500} value={reason} aria-invalid={fieldError ? true : undefined} aria-describedby={fieldError ? `${id}-reason-e` : undefined} onChange={(e) => { setReason(e.target.value); setFieldError(null); }} readOnly={busy} />
      </label>
      {fieldError && <p id={`${id}-reason-e`} className="alv-bill__error">{fieldError}</p>}
      <div className="alv-clinical__row-actions">
        <button type="submit" className="btn btn-primary" disabled={busy || reload !== "idle"}>Reverse entry</button>
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
      {busy && <p className="alv-clinical__meta">Saving…</p>}
      {reload === "loading" && <p className="alv-clinical__meta" role="status">Reloading…</p>}
      {reload === "failed" && (
        <div role="alert">
          <p className="alv-dx__message">Could not reload the account, so the reversal cannot be sent yet. Your reason is kept.</p>
          <button type="button" className="btn btn-outline-secondary" onClick={onRetryReload}>Reload again</button>
        </div>
      )}
    </form>
  );
}
