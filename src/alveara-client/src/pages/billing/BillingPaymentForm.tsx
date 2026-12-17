import { useEffect, useId, useRef, useState } from "react";
import { useDateFormat } from "../../time/dateFormat";
import { MONEY_FORMAT_MESSAGE, parseMoney } from "./moneyInput";
import { newKey } from "../../services/clinicalApi";
import { PAYMENT_METHODS, formatMoney, recordPayment } from "../../services/billingApi";
import type { BillingAccount } from "../../services/billingApi";
import { AllocationChooser } from "./AllocationChooser";
import { allocationErrorsByCharge, invalidAllocationBoxes, namedAllocations, openChargesOf } from "./billingLedgerView";
import { NOT_RECORDED_FIX_FIELDS, clearFieldError, describeBillingFailure } from "./billingFailure";

/** ALV-N024 (PD-18): a person who may be recorded as having paid, with how they are related. */
export interface PayerOption { id: string; name: string; relationship?: string }

interface Props {
  account: BillingAccount;
  /** The names of the payment methods that can be chosen. Without them (the list could not be read) the four built-in ones are offered. */
  methods?: string[];
  /** ALV-N024 (PD-18): everyone who may be recorded as having paid, the patient first (from the server's payer read). */
  payers?: PayerOption[];
  /** ALV-N024 (F-205): who is chosen until the person picks someone else: the party responsible for the account now. */
  defaultPayer?: string;
  onDone: (account: BillingAccount, text: string) => void;
  onConflict: () => void;

  /** ALV-N027 S3-11 (A4 F2i): told when a save starts and ends, so the side panel around the form can block closing while it is pending (D-12). */
  onBusyChange?: (busy: boolean) => void;
  /** ALV-N027 S3-11 (A4 F2i): present when the form is in a side panel; draws a Cancel button. */
  onCancel?: () => void;
}

/**
 * STORY-007 and ALV-007-C01: take a payment. It goes to this patient's account, which the screen shows above it; the amount must be more than zero and no more than the balance owed (the server checks, and says what
 * is owed). It is applied to the oldest open charges first unless the person chooses the charges it pays; whatever is not applied stays visible and can be applied later. It is recorded under one of the practice's
 * payment methods and, optionally, as paid by the person responsible for the account. A save carries a key that is kept while the entry is unchanged, so a double click or a retry cannot record the payment twice.
 * A refusal is shown beside its field with what was typed kept.
 */
export function BillingPaymentForm({ account, methods, payers = [], defaultPayer, onDone, onConflict, onBusyChange, onCancel }: Props) {
  useDateFormat();   // ALV-N032: the open charges can include a no-show fee labelled with its appointment's date
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const payer = picked ?? defaultPayer ?? account.patientId;                          // until someone is picked, the responsible party
  const [choose, setChoose] = useState(false);
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [chargeErrors, setChargeErrors] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  const attempt = useRef<{ key: string; signature: string } | null>(null);
  const id = useId();
  const charges = openChargesOf(account);
  const names = methods && methods.length > 0 ? methods : [...PAYMENT_METHODS];

  async function submit() {
    const gaps: Record<string, string> = {};
    const parsed = parseMoney(amount);                                                    // ALV-N027 (U-014): refuse on save
    const value = parsed === "invalid" ? null : parsed;
    if (parsed === "invalid") gaps.amount = MONEY_FORMAT_MESSAGE;
    else if (value === null) gaps.amount = "Enter the payment amount.";
    if (method === "") gaps.method = "Choose how the payment was received.";
    const named = choose ? namedAllocations(charges, typed) : { allocations: [], order: [] as number[] };
    if (choose && named.allocations.length === 0) gaps.allocations = "Name at least one charge, or choose to apply the payment to the oldest charges first.";
    const badCharges = choose ? invalidAllocationBoxes(charges, typed) : {};                     // ALV-N027 (U-014): beside each charge, before anything is sent
    if (Object.keys(gaps).length > 0 || Object.keys(badCharges).length > 0) {
      setFields(gaps); setChargeErrors(badCharges); setMessage(NOT_RECORDED_FIX_FIELDS); return;
    }

    const signature = JSON.stringify([account.rowVersion, value, method, note.trim(), payer, choose ? named.allocations : null]);
    if (attempt.current?.signature !== signature) attempt.current = { key: newKey(), signature };
    setBusy(true);
    setMessage(null);
    setFields({});
    setChargeErrors({});
    try {
      const updated = await recordPayment(account, attempt.current.key, {
        amount: value, method, note: note.trim() === "" ? null : note.trim(),
        ...(choose ? { allocations: named.allocations } : {}), ...(payer !== account.patientId ? { paidByPatientId: payer } : {}),
      });
      setAmount(""); setMethod(""); setNote(""); setPicked(null); setChoose(false); setTyped({}); attempt.current = null;
      onDone(updated, `Payment of ${formatMoney(value!)} recorded. Balance owed is now ${formatMoney(updated.balanceOwed)}.`);
    } catch (err) {
      const failure = describeBillingFailure(err);
      setMessage(failure.message);
      setFields(failure.fields);
      setChargeErrors(allocationErrorsByCharge(failure.fields, named.order));
      if (failure.conflict) onConflict();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="alv-dx__form" aria-label="Record a payment" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h3>Record a payment</h3>
      <p className="alv-clinical__meta">A payment is applied to this account's balance owed ({formatMoney(account.balanceOwed)}) and cannot be more than it.</p>
      {message && <p className="alv-dx__message" role="alert">{message}</p>}
      <label htmlFor={`${id}-amount`}>Amount (US dollars)
        <input id={`${id}-amount`} className="alv-money" type="text" inputMode="decimal" value={amount} aria-invalid={fields.amount ? true : undefined} aria-describedby={fields.amount ? `${id}-amount-e` : undefined} onChange={(e) => { setAmount(e.target.value); setFields(clearFieldError("amount")); }} />
      </label>
      {fields.amount && <p id={`${id}-amount-e`} className="alv-bill__error">{fields.amount}</p>}
      <label htmlFor={`${id}-method`}>How it was received
        <select id={`${id}-method`} value={method} aria-invalid={fields.method ? true : undefined} aria-describedby={fields.method ? `${id}-method-e` : undefined} onChange={(e) => { setMethod(e.target.value); setFields(clearFieldError("method")); }}>
          <option value="">Choose a method</option>
          {names.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </label>
      {fields.method && <p id={`${id}-method-e`} className="alv-bill__error">{fields.method}</p>}
      {payers.length > 1 && (
        <label htmlFor={`${id}-payer`}>Who paid
          <select id={`${id}-payer`} value={payer} aria-invalid={fields.paidBy ? true : undefined} aria-describedby={fields.paidBy ? `${id}-payer-e` : undefined} onChange={(e) => { setPicked(e.target.value); setFields(clearFieldError("paidBy")); }}>
            {payers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.relationship ? ` (${p.relationship})` : ""}</option>)}
          </select>
        </label>
      )}
      {fields.paidBy && <p id={`${id}-payer-e`} className="alv-bill__error">{fields.paidBy}</p>}
      <label htmlFor={`${id}-note`}>Note (optional)
        <input id={`${id}-note`} type="text" maxLength={500} value={note} aria-invalid={fields.note ? true : undefined} aria-describedby={fields.note ? `${id}-note-e` : undefined} onChange={(e) => { setNote(e.target.value); setFields(clearFieldError("note")); }} />
      </label>
      {fields.note && <p id={`${id}-note-e`} className="alv-bill__error">{fields.note}</p>}
      {charges.length > 0 && (
        <label className="alv-bill__choose"><input type="checkbox" checked={choose} onChange={(e) => { setChoose(e.target.checked); setFields(clearFieldError("allocations")); }} /> <span>Choose which charges this pays (otherwise the oldest are paid first)</span></label>
      )}
      {choose && <AllocationChooser charges={charges} typed={typed} onTyped={(n, v) => setTyped((t) => ({ ...t, [n]: v }))} errors={chargeErrors} summaryError={fields.allocations} />}
      <div className="alv-clinical__row-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>Record payment</button>
        {onCancel && <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
