import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { formatMoney, getGuarantorSummary, isGuarantorSummary } from "../../services/billingApi";
import type { GuarantorSummary } from "../../services/billingApi";

interface Props {
  /** The patient whose Billing tab is open. */
  patientId: string;
  /** Whose summary to show: the responsible party for a dependent, the patient for a guarantor (billingSections.guarantorVisibility). */
  summaryFor: string;
  role: "dependent" | "guarantor";
}

type Load = { for: string; summary: GuarantorSummary } | { for: string; failed: true } | null;

/**
 * ALV-N027 slice 4 (N27-S4-03, D-10; Addendum 01, review R01): the read-only Guarantor account sub-tab - the responsible party, the currency, the total owed and
 * every account they answer for, the open patient's own row included (a dependent sees the guarantor's whole summary, never one filtered to themselves).
 * Each row shows the name, the patient number (MRN, as text only) and the balance; the name links to that patient's own Billing tab by its internal id. No
 * internal id is shown as text, nothing here can change anything, and nothing outside Billing is linked. This sub-tab only reads the summary: whether it is
 * offered is decided by the shell, so a summary that fails to load shows an error here and never hides the sub-tab. A failed, refused or unreadable answer
 * shows no figures; an answer for an earlier request is dropped (the previous summary is cleared before each new request).
 */
export function BillingGuarantorSection({ patientId, summaryFor, role }: Props) {
  const [load, setLoad] = useState<Load>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoad(null);                                                                     // nothing from an earlier request stays on screen
    getGuarantorSummary(summaryFor, controller.signal)
      .then((s) => { if (!controller.signal.aborted) setLoad(isGuarantorSummary(s) ? { for: summaryFor, summary: s } : { for: summaryFor, failed: true }); })
      .catch(() => { if (!controller.signal.aborted) setLoad({ for: summaryFor, failed: true }); });
    return () => controller.abort();
  }, [summaryFor]);

  const heading = <h3 id="alv-bill-guarantor-title" tabIndex={-1}>Guarantor account</h3>;
  if (load === null || load.for !== summaryFor) return <section aria-labelledby="alv-bill-guarantor-title">{heading}<LoadingState label="Loading the guarantor account…" /></section>;
  if ("failed" in load) {
    return (
      <section aria-labelledby="alv-bill-guarantor-title">
        {heading}
        <ErrorState title="Could not load the guarantor account" description="No totals are shown rather than ones that may be wrong. Check your connection and reload the page." />
      </section>
    );
  }

  const { summary } = load;
  const marker = (rowPatientId: string, isGuarantor: boolean) =>
    rowPatientId === patientId ? (isGuarantor ? " (this patient, the guarantor)" : " (this patient)") : (isGuarantor ? " (guarantor)" : "");
  return (
    <section aria-labelledby="alv-bill-guarantor-title">
      {heading}
      <p className="alv-clinical__meta">
        {role === "dependent"
          ? <>{summary.guarantorName} is responsible for this patient's account. These are all the accounts {summary.guarantorName} answers for.</>
          : <>This patient is responsible for the accounts below.</>}
        {" "}Amounts are in {summary.currency}. This is a summary to read: payments and changes are made on each patient's own Billing tab.
      </p>
      <p><strong>Responsible party: {summary.guarantorName}</strong></p>
      <table className="alv-bill__table" aria-label="Accounts this guarantor is responsible for">
        <thead><tr><th scope="col">Patient</th><th scope="col">Patient number (MRN)</th><th scope="col" className="alv-bill__num">Balance owed</th></tr></thead>
        <tbody>
          {summary.accounts.map((a) => (
            <tr key={a.patientId}>
              <td><Link to={`/patients/${a.patientId}/billing`}>{a.patientName}</Link>{marker(a.patientId, a.isGuarantor)}</td>
              <td>{a.mrn}</td>
              <td className="alv-bill__num">{formatMoney(a.balanceOwed)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><th scope="row" colSpan={2}>Total owed</th><td className="alv-bill__num">{formatMoney(summary.totalOwed)}</td></tr></tfoot>
      </table>
    </section>
  );
}
