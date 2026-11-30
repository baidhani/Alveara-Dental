import { useCallback, useEffect, useRef, useState } from "react";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { SidePanel } from "../../components/surface/SidePanel";
import { SurfaceFeedbackProvider } from "../../components/surface/SurfaceFeedback";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { DialogMessageScope, useDialogMessageScope, useRoutedDialog } from "../../components/surface/dialogMessageRouting";
import { useJustSaved } from "../../components/surface/useJustSaved";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import {
  formatMoney, getBillingAccount, getGuarantorSummary, getPayerChoices, getResponsibility, isGuarantorSummary, isPayerChoices, isPaymentMethodList, isResponsibility, listBillableProcedures, listPaymentMethods,
} from "../../services/billingApi";
import type { BillableProcedure, BillingAccount, BillingEntry, GuarantorSummary as Summary, PayerChoices, PaymentMethod, Responsibility } from "../../services/billingApi";
import type { PatientDetail } from "../../services/patientsApi";
import { BillableProcedures } from "./BillableProcedures";
import { BillingAdjustmentForm } from "./BillingAdjustmentForm";
import { BillingApplyForm } from "./BillingApplyForm";
import { BillingCorrectForm } from "./BillingCorrectForm";
import { BillingDocuments } from "./BillingDocuments";
import type { BillingDocumentsControl } from "./BillingDocuments";
import { BillingMoveForm } from "./BillingMoveForm";
import { BillingRefundForm } from "./BillingRefundForm";
import { BillingAging, BillingTimeline } from "./BillingTimelineAging";
import { BillingLedger } from "./BillingLedger";
import { BillingPaymentForm } from "./BillingPaymentForm";
import { BillingResponsibilityPanel } from "./BillingResponsibilityPanel";
import { BillingReverseForm, reverseTitle } from "./BillingReverseForm";
import { GuarantorSummary } from "./GuarantorSummary";
import { PaymentMethodsSettings } from "./PaymentMethodsSettings";
import "../diagnosis/Diagnosis.css";
import "./Billing.css";

interface Props {
  patient: PatientDetail;
  /** Whether the signed-in person may bill, take payments, adjust, reverse and configure. It only decides which controls are drawn (the server checks every call). */
  canWrite?: boolean;
  /** ALV-N021 A2 (OD-27): whether the signed-in person may take a payment and apply what it still holds (front desk at checkout) without the wider billing powers. Implied by canWrite. */
  canCollect?: boolean;
  /** Whether the signed-in person may also read the clinical record: only then does the timeline offer the direct link to the clinical history (the billing source of a charge is shown to everyone who can read billing). */
  canViewClinical?: boolean;
}

/**
 * STORY-007 and ALV-007-C01: a patient's billing account. It shows the balance owed (always the server's figure) and the history of every charge, payment, adjustment and reversal, oldest first, with what each now
 * stands for (reversed, paid, open, applied, unapplied), who is responsible for the account and, for a guarantor, what they answer for. People who may change it bill a completed procedure at the fee its treatment
 * plan copied, record payments (applied to the oldest charges or to the ones chosen) under the practice's payment methods, apply what a payment still holds, correct mistakes with an adjustment or undo an entry with a
 * reversal that says why; everyone who can see billing reads the account exactly as recorded. Nothing recorded is ever edited or deleted. A failed load says it could not load rather than showing a zero balance; the
 * secondary panels (responsibility, guarantor summary, payment methods) are left out when they cannot be read, never drawn from a wrong answer.
 */
export function BillingPanel({ patient, canWrite = false, canCollect = false, canViewClinical = false }: Props) {
  const canPay = canWrite || canCollect;
  const [account, setAccount] = useState<BillingAccount | null>(null);
  const [ready, setReady] = useState<BillableProcedure[] | null>(null);
  const [responsibility, setResponsibility] = useState<Responsibility | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [payerChoices, setPayerChoices] = useState<PayerChoices | null>(null);
  const [failed, setFailed] = useState(false);
  const [readyFailed, setReadyFailed] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [reversing, setReversing] = useState<number | null>(null);
  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 138): reversing an entry is a modal dialog; while it is open its conflict is held for it and drawn inside it with Reload,
  // the page stays quiet, and on close a conflict still held returns to the page (components/surface/dialogMessageRouting)
  const dialogs = useDialogMessageScope<true>(() => setConflict(true));
  const [reverseSaving, setReverseSaving] = useState(false);
  const [applying, setApplying] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState<{ kind: "refund" | "move" | "correct"; entry: number } | null>(null);
  const documents = useRef<BillingDocumentsControl>(null);
  // ALV-N027 S3-11 (A4 F2i, rows 131-137): the payment, adjustment, apply, refund, correct and move forms are in side panels
  const [paying, setPaying] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [saving, setSaving] = useState(false);
  const justSaved = useJustSaved();

  const loadSecondary = useCallback((signal?: AbortSignal) => {
    getResponsibility(patient.id, signal).then((r) => setResponsibility(isResponsibility(r) ? r : null)).catch(() => undefined);
    getGuarantorSummary(patient.id, signal).then((s) => setSummary(isGuarantorSummary(s) ? s : null)).catch(() => undefined);
    if (canPay) listPaymentMethods(true, signal).then((m) => setMethods(isPaymentMethodList(m) ? m : null)).catch(() => undefined);
    if (canPay) getPayerChoices(patient.id, signal).then((p) => setPayerChoices(isPayerChoices(p) ? p : null)).catch(() => undefined);   // ALV-N024 (PD-18)
  }, [patient.id, canPay]);

  const load = useCallback((signal?: AbortSignal) => {
    getBillingAccount(patient.id, signal).then((a) => { setAccount(a); setFailed(false); }).catch(() => { if (!signal?.aborted) setFailed(true); });
    listBillableProcedures(patient.id, signal).then((r) => { setReady(r); setReadyFailed(false); }).catch(() => { if (!signal?.aborted) { setReadyFailed(true); setReady((cur) => cur ?? []); } });
    loadSecondary(signal);
  }, [patient.id, loadSecondary]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function changed(updated: BillingAccount, text: string) {
    const before = new Set((account?.entries ?? []).map((e) => e.entryNumber));
    const added = updated.entries.filter((e) => !before.has(e.entryNumber)).map((e) => e.entryNumber);
    if (added.length > 0) justSaved.mark(String(Math.max(...added)));   // A4 D-10: the newest entry this change recorded
    setPaying(false);
    setAdjusting(false);
    setAccount(updated);
    setConflict(false);
    dialogs.setDialogConflict(null);
    setStatus(text);
    if (reversing !== null) window.setTimeout(() => document.getElementById("alv-bill-history-title")?.focus(), 0);   // F5: the reversal action no longer exists
    setReversing(null);
    setApplying(null);
    setCorrecting(null);
    listBillableProcedures(patient.id).then((r) => { setReady(r); setReadyFailed(false); }).catch(() => setReadyFailed(true));
    loadSecondary();
  }

  function responsibilityChanged(updated: Responsibility, text: string) {
    setResponsibility(updated);
    setConflict(false);
    setStatus(text);
    getBillingAccount(patient.id).then(setAccount).catch(() => setFailed(true));        // recording who is responsible is a change to the account, so its version moved
    loadSecondary();
  }

  if (failed && account === null) return <ErrorState title="Could not load the billing account" description="Do not assume nothing is owed. Check your connection and reload the page." />;
  if (account === null || ready === null) return <LoadingState label="Loading the billing account…" />;

  const reversingEntry: BillingEntry | undefined = account.entries.find((e) => e.entryNumber === reversing);
  const correctingEntry: BillingEntry | undefined = correcting ? account.entries.find((e) => e.entryNumber === correcting.entry) : undefined;
  const recipient = correctingEntry?.paidByName ?? `${patient.firstName} ${patient.lastName}`;
  const activeMethods = methods?.filter((m) => m.isActive).map((m) => m.name);
  const payers = payerChoices?.payers.map((p) => ({ id: p.patientId, name: p.name, relationship: p.relationship })) ?? [];
  /** ALV-N024 (F-207): a new action starts with no older status line on the page. */
  const starting = () => setStatus(null);

  // ALV-N027 S3-11 (A4 P-4): the conflict banner is also drawn inside an open panel (the page behind a modal panel cannot be used)
  const conflictBanner = conflict
    ? <ConcurrencyConflictBanner problem={{ error: "concurrency_conflict", entityType: "billing account", entityId: patient.id }} onReload={() => { setConflict(false); setStatus("Reloaded."); load(); }} />
    : null;
  const dialogBanner = dialogs.dialogConflict
    ? <ConcurrencyConflictBanner problem={{ error: "concurrency_conflict", entityType: "billing account", entityId: patient.id }} onReload={() => { dialogs.setDialogConflict(null); load(); }} />
    : null;
  const closeRow = () => { setApplying(null); setCorrecting(null); };
  const ask = (close: () => void) => () => requestCloseActive(close);

  return (
    <DialogMessageScope scope={dialogs}>
    <ReverseDialogPresence open={canWrite && !!reversingEntry} />
    <SurfaceFeedbackProvider value={dialogs.dialogShown ? dialogBanner : conflictBanner}>
    <section className="alv-clinical alv-dx alv-bill" aria-labelledby="alv-bill-title">
      <h2 id="alv-bill-title" className="alv-workspace__section-title" tabIndex={-1}>Billing</h2>
      <p className="alv-clinical__meta">
        Charges, payments, adjustments and reversals for this patient. Nothing recorded is ever edited or deleted: a mistake is corrected with an adjustment or a reversal that says why. The balance owed is calculated from the history every time.
      </p>
      <p className="alv-clinical__status" role="status" aria-live="polite">{status ?? (canWrite ? "Nothing has been recorded in this visit." : canCollect ? "You can take and apply payments. Other billing changes need the billing role." : "You can read this but your role cannot change it.")}</p>
      {!dialogs.dialogShown && conflictBanner}
      {failed && <p className="alv-clinical__meta" role="alert">Could not refresh the account. What is shown may be out of date.</p>}
      {readyFailed && <p className="alv-clinical__meta" role="alert">Could not load the procedures ready to bill. The list shown may be out of date.</p>}

      <p className="alv-bill__balance"><strong>Balance owed: {formatMoney(account.balanceOwed)}</strong></p>
      {account.openChargeTotal !== undefined && account.entries.length > 0 && (
        <p className="alv-clinical__meta">Still to pay on charges: {formatMoney(account.openChargeTotal)}. Payments not yet applied to a charge: {formatMoney(account.unappliedTotal ?? 0)}.
          {(account.adjustmentTotal ?? 0) !== 0 && <> Adjustments not applied to a charge: {formatMoney(account.adjustmentTotal ?? 0)} (in the balance owed, but in no age group below).</>}</p>
      )}

      {responsibility && <BillingResponsibilityPanel patient={patient} responsibility={responsibility} accountVersion={account.rowVersion} canWrite={canWrite} accountExists={account.hasAccount} onChanged={responsibilityChanged} onConflict={() => setConflict(true)} />}
      {summary && <GuarantorSummary summary={summary} />}

      <BillableProcedures patientId={patient.id} procedures={ready} canWrite={canWrite} onBilled={changed} />

      <BillingAging patientId={patient.id} version={account.rowVersion} />

      {(canPay && account.hasAccount && account.balanceOwed > 0) || (canWrite && account.hasAccount) ? (
        <div className="alv-clinical__row-actions">
          {canPay && account.hasAccount && account.balanceOwed > 0 && <button type="button" className="btn btn-primary" onClick={() => { starting(); setPaying(true); }}>Record a payment</button>}
          {canWrite && account.hasAccount && <button type="button" className="btn btn-outline-primary" onClick={() => { starting(); setAdjusting(true); }}>Record an adjustment</button>}
        </div>
      ) : null}

      <h3 id="alv-bill-history-title" tabIndex={-1}>Account history</h3>
      <p className="alv-clinical__meta">Every entry on this account in the order it was recorded, with the balance after it and what each can still do. The timeline further down tells the same history as dated events, with where each charge came from.</p>
      {account.entries.length === 0
        ? <p className="alv-clinical__meta">Nothing has been billed to this patient yet. That means nothing is recorded here, not that nothing is owed elsewhere.</p>
        : <BillingLedger account={account} justSaved={justSaved.is} onReverse={canWrite ? (e) => { starting(); setApplying(null); setCorrecting(null); setReversing(e.entryNumber); } : undefined} onApply={canPay ? (e) => { starting(); setReversing(null); setCorrecting(null); setApplying(e.entryNumber); } : undefined}
          onRefund={canWrite ? (e) => { starting(); setReversing(null); setApplying(null); setCorrecting({ kind: "refund", entry: e.entryNumber }); } : undefined}
          onMove={canWrite ? (e) => { starting(); setReversing(null); setApplying(null); setCorrecting({ kind: "move", entry: e.entryNumber }); } : undefined}
          onCorrect={canWrite ? (e) => { starting(); setReversing(null); setApplying(null); setCorrecting({ kind: "correct", entry: e.entryNumber }); } : undefined}
          onReceipt={(e) => documents.current?.previewReceipt(e.entryNumber)} />}

      <ModalDialog open={canWrite && !!reversingEntry} title={reversingEntry ? reverseTitle(reversingEntry) : "Reverse an entry"} busy={reverseSaving} onClose={() => setReversing(null)} returnFocusTo="alv-bill-history-title">
        <FocusFirstError>
          {canWrite && reversingEntry && <BillingReverseForm account={account} entry={reversingEntry} onDone={changed}
            onConflict={() => { if (dialogs.inDialog()) dialogs.setDialogConflict(true); else setConflict(true); }} onCancel={ask(() => setReversing(null))} onBusyChange={setReverseSaving} />}
        </FocusFirstError>
      </ModalDialog>
      <SidePanel open={canWrite && !!correctingEntry && correcting?.kind === "refund"} title={`Refund payment ${correcting?.entry ?? ""}`} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canWrite && correctingEntry && correcting?.kind === "refund" && <BillingRefundForm account={account} entry={correctingEntry} recipient={recipient} methods={activeMethods} onDone={changed} onConflict={() => setConflict(true)} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canWrite && !!correctingEntry && correcting?.kind === "move"} title={`Move what payment ${correcting?.entry ?? ""} pays`} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canWrite && correctingEntry && correcting?.kind === "move" && <BillingMoveForm account={account} entry={correctingEntry} onDone={changed} onConflict={() => setConflict(true)} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canWrite && !!correctingEntry && correcting?.kind === "correct"} title={correctingEntry ? `Correct ${correctingEntry.kind.toLowerCase()} ${correctingEntry.entryNumber}` : "Correct an entry"} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canWrite && correctingEntry && correcting?.kind === "correct" && <BillingCorrectForm account={account} entry={correctingEntry} methods={activeMethods} onDone={changed} onConflict={() => setConflict(true)} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canPay && applying !== null} title={`Apply payment ${applying ?? ""}`} busy={saving} onClose={closeRow} returnFocusTo="alv-bill-history-title">
        {canPay && applying !== null && <BillingApplyForm account={account} paymentEntryNumber={applying} onDone={changed} onConflict={() => setConflict(true)} onCancel={ask(closeRow)} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canPay && account.hasAccount && account.balanceOwed > 0 && paying} title="Record a payment" busy={saving} onClose={() => setPaying(false)} returnFocusTo="alv-bill-history-title">
        {canPay && account.hasAccount && account.balanceOwed > 0 && paying && <BillingPaymentForm account={account} methods={activeMethods} payers={payers} defaultPayer={payerChoices?.defaultPayerId} onDone={changed} onConflict={() => setConflict(true)} onCancel={ask(() => setPaying(false))} onBusyChange={setSaving} />}
      </SidePanel>
      <SidePanel open={canWrite && account.hasAccount && adjusting} title="Record an adjustment" busy={saving} onClose={() => setAdjusting(false)} returnFocusTo="alv-bill-history-title">
        {canWrite && account.hasAccount && adjusting && <BillingAdjustmentForm account={account} onDone={changed} onConflict={() => setConflict(true)} onCancel={ask(() => setAdjusting(false))} onBusyChange={setSaving} />}
      </SidePanel>
      <BillingDocuments patientId={patient.id} canWrite={canWrite} controlRef={documents} version={account.rowVersion} onAction={starting} />
      <BillingTimeline patientId={patient.id} version={account.rowVersion} canViewClinical={canViewClinical} />
      {canWrite && methods && <PaymentMethodsSettings methods={methods} onChanged={(m, text) => { setMethods(m); setStatus(text); }} />}
    </section>
    </SurfaceFeedbackProvider>
    </DialogMessageScope>
  );
}

/** ALV-N027 F5 (row 138): declares the reversal dialog open to the panel's message scope (a hook must sit inside the scope's provider). */
function ReverseDialogPresence({ open }: { open: boolean }) {
  useRoutedDialog(open);
  return null;
}
