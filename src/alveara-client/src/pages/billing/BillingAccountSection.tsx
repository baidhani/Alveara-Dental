import { useState } from "react";
import { SidePanel } from "../../components/surface/SidePanel";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { useRoutedDialog } from "../../components/surface/dialogMessageRouting";
import type { useDialogMessageScope } from "../../components/surface/dialogMessageRouting";
import { requestCloseActive } from "../../components/surface/useSurface";
import { formatMoney } from "../../services/billingApi";
import type { BillingAccount, BillingEntry, GuarantorSummary as Summary, PayerChoices, PaymentMethod, Responsibility } from "../../services/billingApi";
import type { PatientDetail } from "../../services/patientsApi";
import { BillingAdjustmentForm } from "./BillingAdjustmentForm";
import { BillingApplyForm } from "./BillingApplyForm";
import { BillingCorrectForm } from "./BillingCorrectForm";
import { BillingMoveForm } from "./BillingMoveForm";
import { BillingRefundForm } from "./BillingRefundForm";
import { BillingAging } from "./BillingTimelineAging";
import { BillingLedger } from "./BillingLedger";
import { BillingPaymentForm } from "./BillingPaymentForm";
import { BillingResponsibilityPanel } from "./BillingResponsibilityPanel";
import { BillingReverseForm, reverseTitle } from "./BillingReverseForm";
import { GuarantorSummary } from "./GuarantorSummary";
import { PaymentMethodsSettings } from "./PaymentMethodsSettings";

interface Props {
  patient: PatientDetail;
  account: BillingAccount;
  canWrite: boolean;
  canPay: boolean;
  responsibility: Responsibility | null;
  summary: Summary | null;
  methods: PaymentMethod[] | null;
  payerChoices: PayerChoices | null;
  dialogs: ReturnType<typeof useDialogMessageScope<true>>;
  justSaved: (key: string) => boolean;
  /** The shell's answer to a recorded change: it holds the account and the status line. */
  onChanged: (updated: BillingAccount, text: string) => void;
  onResponsibilityChanged: (updated: Responsibility, text: string) => void;
  onMethodsChanged: (methods: PaymentMethod[], text: string) => void;
  onConflict: () => void;
  /** Clears an older status line when a new action starts (ALV-N024 F-207). */
  onStart: () => void;
  /** A payment's receipt is shown on the Statements & receipts sub-tab. */
  onReceipt: (paymentEntryNumber: number) => void;
}

/**
 * ALV-N027 slice 4 (N27-S4-01, D-09): the Account sub-tab - the balance, who is responsible (and, for a guarantor, what they answer for), aging, the payment and
 * adjustment forms, and the account history with its correction forms. Moved unchanged from BillingPanel: the same components, the same permission checks
 * (canWrite = ManageBilling, canPay = ManageBilling or CollectPayments), the same side panels and reversal dialog (A4).
 */
export function BillingAccountSection(props: Props) {
  const { patient, account, canWrite, canPay, responsibility, summary, methods, payerChoices, dialogs, onConflict, onStart } = props;
  const [reversing, setReversing] = useState<number | null>(null);
  const [reverseSaving, setReverseSaving] = useState(false);
  const [applying, setApplying] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState<{ kind: "refund" | "move" | "correct"; entry: number } | null>(null);
  const [paying, setPaying] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [saving, setSaving] = useState(false);

  function changed(updated: BillingAccount, text: string) {
    const wasReversing = reversing !== null;
    setPaying(false);
    setAdjusting(false);
    setReversing(null);
    setApplying(null);
    setCorrecting(null);
    props.onChanged(updated, text);
    if (wasReversing) window.setTimeout(() => document.getElementById("alv-bill-history-title")?.focus(), 0);   // F5: the reversal action no longer exists
  }

  const reversingEntry: BillingEntry | undefined = account.entries.find((e) => e.entryNumber === reversing);
  const correctingEntry: BillingEntry | undefined = correcting ? account.entries.find((e) => e.entryNumber === correcting.entry) : undefined;
  const recipient = correctingEntry?.paidByName ?? `${patient.firstName} ${patient.lastName}`;
  const activeMethods = methods?.filter((m) => m.isActive).map((m) => m.name);
  const payers = payerChoices?.payers.map((p) => ({ id: p.patientId, name: p.name, relationship: p.relationship })) ?? [];
  const closeRow = () => { setApplying(null); setCorrecting(null); };
  const ask = (close: () => void) => () => requestCloseActive(close);

  return (
    <>
      <ReverseDialogPresence open={canWrite && !!reversingEntry} />
      <p className="alv-bill__balance"><strong>Balance owed: {formatMoney(account.balanceOwed)}</strong></p>
      {account.openChargeTotal !== undefined && account.entries.length > 0 && (
        <p className="alv-clinical__meta">Still to pay on charges: {formatMoney(account.openChargeTotal)}. Payments not yet applied to a charge: {formatMoney(account.unappliedTotal ?? 0)}.
          {(account.adjustmentTotal ?? 0) !== 0 && <> Adjustments not applied to a charge: {formatMoney(account.adjustmentTotal ?? 0)} (in the balance owed, but in no age group below).</>}</p>
      )}

      {responsibility && <BillingResponsibilityPanel patient={patient} responsibility={responsibility} accountVersion={account.rowVersion} canWrite={canWrite} accountExists={account.hasAccount} onChanged={props.onResponsibilityChanged} onConflict={onConflict} />}
      {summary && <GuarantorSummary summary={summary} />}

      <BillingAging patientId={patient.id} version={account.rowVersion} />

      {(canPay && account.hasAccount && account.balanceOwed > 0) || (canWrite && account.hasAccount) ? (
        <div className="alv-clinical__row-actions">
          {canPay && account.hasAccount && account.balanceOwed > 0 && <button type="button" className="btn btn-primary" onClick={() => { onStart(); setPaying(true); }}>Record a payment</button>}
          {canWrite && account.hasAccount && <button type="button" className="btn btn-outline-primary" onClick={() => { onStart(); setAdjusting(true); }}>Record an adjustment</button>}
        </div>
      ) : null}

      <h3 id="alv-bill-history-title" tabIndex={-1}>Account history</h3>
      <p className="alv-clinical__meta">Every entry on this account in the order it was recorded, with the balance after it and what each can still do. The Timeline sub-tab tells the same history as dated events, with where each charge came from.</p>
      {account.entries.length === 0
        ? <p className="alv-clinical__meta">Nothing has been billed to this patient yet. That means nothing is recorded here, not that nothing is owed elsewhere.</p>
        : <BillingLedger account={account} justSaved={props.justSaved} onReverse={canWrite ? (e) => { onStart(); setApplying(null); setCorrecting(null); setReversing(e.entryNumber); } : undefined} onApply={canPay ? (e) => { onStart(); setReversing(null); setCorrecting(null); setApplying(e.entryNumber); } : undefined}
          onRefund={canWrite ? (e) => { onStart(); setReversing(null); setApplying(null); setCorrecting({ kind: "refund", entry: e.entryNumber }); } : undefined}
          onMove={canWrite ? (e) => { onStart(); setReversing(null); setApplying(null); setCorrecting({ kind: "move", entry: e.entryNumber }); } : undefined}
          onCorrect={canWrite ? (e) => { onStart(); setReversing(null); setApplying(null); setCorrecting({ kind: "correct", entry: e.entryNumber }); } : undefined}
          onReceipt={(e) => props.onReceipt(e.entryNumber)} />}

      <ModalDialog open={canWrite && !!reversingEntry} title={reversingEntry ? reverseTitle(reversingEntry) : "Reverse an entry"} busy={reverseSaving} onClose={() => setReversing(null)} returnFocusTo="alv-bill-history-title">
        <FocusFirstError>
          {canWrite && reversingEntry && <BillingReverseForm account={account} entry={reversingEntry} onDone={changed}
            onConflict={() => { if (dialogs.inDialog()) dialogs.setDialogConflict(true); else onConflict(); }} onCancel={ask(() => setReversing(null))} onBusyChange={setReverseSaving} />}
        </FocusFirstError>
      </ModalDialog>
      <SidePanel open={canWrite && !!correctingEntry && correcting?.kind === "refund"} title={`Refund payment ${correcting?.entry ?? ""}`} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canWrite && correctingEntry && correcting?.kind === "refund" && <BillingRefundForm account={account} entry={correctingEntry} recipient={recipient} methods={activeMethods} onDone={changed} onConflict={onConflict} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canWrite && !!correctingEntry && correcting?.kind === "move"} title={`Move what payment ${correcting?.entry ?? ""} pays`} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canWrite && correctingEntry && correcting?.kind === "move" && <BillingMoveForm account={account} entry={correctingEntry} onDone={changed} onConflict={onConflict} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canWrite && !!correctingEntry && correcting?.kind === "correct"} title={correctingEntry ? `Correct ${correctingEntry.kind.toLowerCase()} ${correctingEntry.entryNumber}` : "Correct an entry"} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canWrite && correctingEntry && correcting?.kind === "correct" && <BillingCorrectForm account={account} entry={correctingEntry} methods={activeMethods} onDone={changed} onConflict={onConflict} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canPay && applying !== null} title={`Apply payment ${applying ?? ""}`} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canPay && applying !== null && <BillingApplyForm account={account} paymentEntryNumber={applying} onDone={changed} onConflict={onConflict} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canPay && account.hasAccount && account.balanceOwed > 0 && paying} title="Record a payment" busy={saving} onClose={() => setPaying(false)} returnFocusTo="alv-bill-history-title">
        {canPay && account.hasAccount && account.balanceOwed > 0 && paying && <BillingPaymentForm account={account} methods={activeMethods} payers={payers} defaultPayer={payerChoices?.defaultPayerId} onDone={changed} onConflict={onConflict} onCancel={ask(() => setPaying(false))} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canWrite && account.hasAccount && adjusting} title="Record an adjustment" busy={saving} onClose={() => setAdjusting(false)} returnFocusTo="alv-bill-history-title">
        {canWrite && account.hasAccount && adjusting && <BillingAdjustmentForm account={account} onDone={changed} onConflict={onConflict} onCancel={ask(() => setAdjusting(false))} onBusyChange={setSaving} />}
      </SidePanel>
      {canWrite && methods && <PaymentMethodsSettings methods={methods} onChanged={props.onMethodsChanged} />}
    </>
  );
}

/** ALV-N027 F5 (row 138): declares the reversal dialog open to the panel's message scope (a hook must sit inside the scope's provider). */
function ReverseDialogPresence({ open }: { open: boolean }) {
  useRoutedDialog(open);
  return null;
}
