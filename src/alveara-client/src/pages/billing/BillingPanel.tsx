import { useCallback, useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { SurfaceFeedbackProvider } from "../../components/surface/SurfaceFeedback";
import { DialogMessageScope, useDialogMessageScope } from "../../components/surface/dialogMessageRouting";
import { useJustSaved } from "../../components/surface/useJustSaved";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import {
  getBillingAccount, getGuarantorSummary, getPayerChoices, getResponsibility, isGuarantorSummary, isPayerChoices, isPaymentMethodList, isResponsibility, listBillableProcedures, listPaymentMethods,
} from "../../services/billingApi";
import type { BillableProcedure, BillingAccount, GuarantorSummary as Summary, PayerChoices, PaymentMethod, Responsibility } from "../../services/billingApi";
import type { PatientDetail } from "../../services/patientsApi";
import { BillableProcedures } from "./BillableProcedures";
import { BillingAccountSection } from "./BillingAccountSection";
import { BillingDocuments } from "./BillingDocuments";
import { BillingSectionNav } from "./BillingSectionNav";
import { BillingTimeline } from "./BillingTimelineAging";
import { billingSectionOf, billingSectionPath, guarantorVisibility } from "./billingSections";
import { BillingGuarantorSection } from "./BillingGuarantorSection";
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

/** Router state that asks the Statements & receipts sub-tab to open one payment's receipt (set by the account history's Receipt action). */
interface ReceiptRequest { receipt: number }
const isReceiptRequest = (x: unknown): x is ReceiptRequest => typeof x === "object" && x !== null && typeof (x as ReceiptRequest).receipt === "number";

/**
 * STORY-007 and ALV-007-C01: a patient's billing account. It shows the balance owed (always the server's figure) and the history of every charge, payment, adjustment and reversal, oldest first, with what each now
 * stands for (reversed, paid, open, applied, unapplied), who is responsible for the account and, for a guarantor, what they answer for. People who may change it bill a completed procedure at the fee its treatment
 * plan copied, record payments (applied to the oldest charges or to the ones chosen) under the practice's payment methods, apply what a payment still holds, correct mistakes with an adjustment or undo an entry with a
 * reversal that says why; everyone who can see billing reads the account exactly as recorded. Nothing recorded is ever edited or deleted. A failed load says it could not load rather than showing a zero balance; the
 * secondary panels (responsibility, guarantor summary, payment methods) are left out when they cannot be read, never drawn from a wrong answer.
 *
 * ALV-N027 slice 4 (N27-S4-01, D-09): the content is arranged in sub-tabs (billingSections.ts), each at its own address; this shell loads the account once for all of them
 * and keeps the status line and the conflict banner above the sub-tabs, so a change made on one sub-tab is reflected on the others.
 */
export function BillingPanel(props: Props) {
  // ALV-N027 slice 4 (N27-S4-03): everything read for one patient starts afresh for the next, so no decision or figure from the previous patient is ever shown
  return <BillingPanelForPatient key={props.patient.id} {...props} />;
}

function BillingPanelForPatient({ patient, canWrite = false, canCollect = false, canViewClinical = false }: Props) {
  const canPay = canWrite || canCollect;
  const section = billingSectionOf(useParams()["*"]);
  const location = useLocation();
  const navigate = useNavigate();
  const [account, setAccount] = useState<BillingAccount | null>(null);
  const [ready, setReady] = useState<BillableProcedure[] | null>(null);
  const [responsibility, setResponsibility] = useState<Responsibility | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);   // the patient's OWN summary: used only to decide whether the Guarantor account sub-tab is offered
  // N27-S4-03: whether each of the two reads behind that decision has answered (either way); until both have, the decision is pending
  const [responsibilitySettled, setResponsibilitySettled] = useState(false);
  const [summarySettled, setSummarySettled] = useState(false);
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [payerChoices, setPayerChoices] = useState<PayerChoices | null>(null);
  const [failed, setFailed] = useState(false);
  const [readyFailed, setReadyFailed] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 138): reversing an entry is a modal dialog; while it is open its conflict is held for it and drawn inside it with Reload,
  // the page stays quiet, and on close a conflict still held returns to the page (components/surface/dialogMessageRouting)
  const dialogs = useDialogMessageScope<true>(() => setConflict(true));
  // ALV-N028 U-139: the reversal dialog's Reload. While the account is being read again the reversal stays blocked (it would carry the old version); a failed
  // read says so and offers Reload again. Submission is allowed again only once the refreshed account, with its new version, has arrived.
  const [dialogReload, setDialogReload] = useState<"idle" | "loading" | "failed">("idle");
  const justSaved = useJustSaved();

  const loadSecondary = useCallback((signal?: AbortSignal) => {
    getResponsibility(patient.id, signal).then((r) => setResponsibility(isResponsibility(r) ? r : null)).catch(() => undefined).finally(() => { if (!signal?.aborted) setResponsibilitySettled(true); });
    getGuarantorSummary(patient.id, signal).then((s) => setSummary(isGuarantorSummary(s) ? s : null)).catch(() => undefined).finally(() => { if (!signal?.aborted) setSummarySettled(true); });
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

  // The Receipt action on the Account sub-tab opens Statements & receipts with that receipt; BillingDocuments opens it once its list of issued documents is known
  // (so an existing receipt is shown, PD-17), then the request is cleared from the history entry so Back or a refresh does not open it again.
  const receiptRequest = section === "statements" && isReceiptRequest(location.state) ? location.state.receipt : null;
  const receiptOpened = useCallback(
    () => navigate(location.pathname + location.search, { replace: true, state: null }),
    [navigate, location.pathname, location.search],
  );

  function changed(updated: BillingAccount, text: string) {
    const before = new Set((account?.entries ?? []).map((e) => e.entryNumber));
    const added = updated.entries.filter((e) => !before.has(e.entryNumber)).map((e) => e.entryNumber);
    if (added.length > 0) justSaved.mark(String(Math.max(...added)));   // A4 D-10: the newest entry this change recorded
    setAccount(updated);
    setConflict(false);
    dialogs.setDialogConflict(null);
    setStatus(text);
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

  // N27-S4-03: whether the Guarantor account sub-tab is offered - decided from the responsibility and the patient's own summary, never from the sub-tab's own load
  const guarantor = guarantorVisibility(patient.id,
    { settled: responsibilitySettled, responsiblePatientId: responsibility?.responsiblePatientId ?? null },
    { settled: summarySettled, hasOthers: !!summary && summary.accounts.some((a) => a.patientId !== patient.id) });

  if (section === null) return <Navigate to={`/patients/${patient.id}/billing`} replace />;   // an address under billing/ that names no sub-tab opens Account
  if (section === "guarantor" && guarantor.state === "hidden") return <Navigate to={`/patients/${patient.id}/billing`} replace />;   // only once it is known to be hidden
  if (failed && account === null) return <ErrorState title="Could not load the billing account" description="Do not assume nothing is owed. Check your connection and reload the page." />;
  if (account === null || ready === null) return <LoadingState label="Loading the billing account…" />;

  /** ALV-N024 (F-207): a new action starts with no older status line on the page. */
  const starting = () => setStatus(null);

  // ALV-N027 S3-11 (A4 P-4): the conflict banner is also drawn inside an open panel (the page behind a modal panel cannot be used)
  const conflictBanner = conflict
    ? <ConcurrencyConflictBanner problem={{ error: "concurrency_conflict", entityType: "billing account", entityId: patient.id }} onReload={() => { setConflict(false); setStatus("Reloaded."); load(); }} />
    : null;
  function reloadForDialog() {
    dialogs.setDialogConflict(null);
    setDialogReload("loading");
    getBillingAccount(patient.id)
      .then((a) => { setAccount(a); setFailed(false); setDialogReload("idle"); })
      .catch(() => setDialogReload("failed"));
    listBillableProcedures(patient.id).then((r) => { setReady(r); setReadyFailed(false); }).catch(() => setReadyFailed(true));
    loadSecondary();
  }
  const dialogBanner = dialogs.dialogConflict
    ? <ConcurrencyConflictBanner problem={{ error: "concurrency_conflict", entityType: "billing account", entityId: patient.id }} onReload={reloadForDialog} />
    : null;

  return (
    <DialogMessageScope scope={dialogs}>
    <SurfaceFeedbackProvider value={dialogs.dialogShown ? dialogBanner : conflictBanner}>
    <section className="alv-clinical alv-dx alv-bill" aria-labelledby="alv-bill-title">
      <h2 id="alv-bill-title" className="alv-workspace__section-title" tabIndex={-1}>Billing</h2>
      <p className="alv-clinical__meta">
        Charges, payments, adjustments and reversals for this patient. Nothing recorded is ever edited or deleted: a mistake is corrected with an adjustment or a reversal that says why. The balance owed is calculated from the history every time.
      </p>
      <BillingSectionNav patientId={patient.id} current={section} showGuarantor={guarantor.state === "shown"} />
      <p className="alv-clinical__status" role="status" aria-live="polite">{status ?? (canWrite ? "Nothing has been recorded in this visit." : canCollect ? "You can take and apply payments. Other billing changes need the billing role." : "You can read this but your role cannot change it.")}</p>
      {!dialogs.dialogShown && conflictBanner}
      {failed && <p className="alv-clinical__meta" role="alert">Could not refresh the account. What is shown may be out of date.</p>}
      {readyFailed && section === "procedures" && <p className="alv-clinical__meta" role="alert">Could not load the procedures ready to bill. The list shown may be out of date.</p>}

      {section === "account" && (
        <BillingAccountSection patient={patient} account={account} canWrite={canWrite} canPay={canPay} responsibility={responsibility} methods={methods} payerChoices={payerChoices}
          dialogs={dialogs} justSaved={justSaved.is} onChanged={changed} onResponsibilityChanged={responsibilityChanged}
          onConflict={() => setConflict(true)} onStart={starting} dialogReload={dialogReload} onDialogReload={reloadForDialog} onDialogClosed={() => setDialogReload("idle")}
          onReceipt={(n) => navigate(`/patients/${patient.id}/${billingSectionPath("statements")}`, { state: { receipt: n } satisfies ReceiptRequest })} />
      )}
      {section === "procedures" && <BillableProcedures patientId={patient.id} procedures={ready} canWrite={canWrite} onBilled={changed} />}
      {section === "statements" && <BillingDocuments patientId={patient.id} canWrite={canWrite} version={account.rowVersion} onAction={starting} openReceipt={receiptRequest} onReceiptOpened={receiptOpened} />}
      {section === "timeline" && <BillingTimeline patientId={patient.id} version={account.rowVersion} canViewClinical={canViewClinical} />}
      {section === "guarantor" && (guarantor.state === "shown"
        ? <BillingGuarantorSection key={guarantor.summaryFor} patientId={patient.id} summaryFor={guarantor.summaryFor} role={guarantor.role} />
        : <LoadingState label="Checking whether this patient has a guarantor account…" />)}
    </section>
    </SurfaceFeedbackProvider>
    </DialogMessageScope>
  );
}
