/**
 * ALV-N027 slice 4 (N27-S4-01, D-09): the sub-tabs of a patient's Billing tab. Each has its own address under
 * /patients/:patientId/billing/..., so links, bookmarks and a refresh land on the same sub-tab; the plain address opens Account.
 * The sub-tabs only arrange the existing billing components: no permission changes here (the server checks every call).
 * N27-S4-03 (D-10): "Guarantor account" is shown only when the patient has a guarantor or is one (guarantorVisibility below).
 */
export type BillingSection = "account" | "procedures" | "statements" | "timeline" | "guarantor";

export interface BillingSectionDef {
  id: BillingSection;
  label: string;
  /** Path under .../billing ("" = the plain billing address). */
  path: string;
}

export const BILLING_SECTIONS: readonly BillingSectionDef[] = [
  { id: "account", label: "Account", path: "" },
  { id: "procedures", label: "Procedures to bill", path: "procedures" },
  { id: "statements", label: "Statements & receipts", path: "statements" },
  { id: "timeline", label: "Timeline", path: "timeline" },
  { id: "guarantor", label: "Guarantor account", path: "guarantor" },
];

/** The sub-tab an address names, from the part after "billing/"; null when it names none (the caller sends the person to Account). */
export function billingSectionOf(rest: string | undefined): BillingSection | null {
  const path = (rest ?? "").replace(/^\/+|\/+$/g, "");
  return BILLING_SECTIONS.find((s) => s.path === path)?.id ?? null;
}

/** The address of a sub-tab, relative to the patient's workspace (e.g. "billing/statements"). */
export function billingSectionPath(section: BillingSection): string {
  const path = BILLING_SECTIONS.find((s) => s.id === section)?.path ?? "";
  return path ? `billing/${path}` : "billing";
}

/**
 * ALV-N027 S4 Addendum 01 section 4 (owner rule 2026-12-01): whether the Guarantor account sub-tab is shown, decided from what the shell has read about
 * this patient - never from whether the summary shown in the sub-tab loads.
 * - "pending" until both reads have answered (either way): the sub-tab's address shows neither content nor the fallback yet.
 * - Dependent: the patient's responsible party is someone else; the sub-tab shows that person's summary.
 * - Guarantor: the patient's own summary lists at least one account that is not theirs; the sub-tab shows the patient's summary.
 * - Otherwise hidden. A read that failed counts as saying nothing: an unreadable responsibility never makes a patient a dependent.
 */
export type GuarantorVisibility = { state: "pending" } | { state: "hidden" } | { state: "shown"; summaryFor: string; role: "dependent" | "guarantor" };

export function guarantorVisibility(patientId: string, responsibility: { settled: boolean; responsiblePatientId: string | null }, ownSummary: { settled: boolean; hasOthers: boolean }): GuarantorVisibility {
  if (!responsibility.settled || !ownSummary.settled) return { state: "pending" };
  if (responsibility.responsiblePatientId && responsibility.responsiblePatientId !== patientId) return { state: "shown", summaryFor: responsibility.responsiblePatientId, role: "dependent" };
  if (ownSummary.hasOthers) return { state: "shown", summaryFor: patientId, role: "guarantor" };
  return { state: "hidden" };
}
