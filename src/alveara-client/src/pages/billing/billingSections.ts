/**
 * ALV-N027 slice 4 (N27-S4-01, D-09): the sub-tabs of a patient's Billing tab. Each has its own address under
 * /patients/:patientId/billing/..., so links, bookmarks and a refresh land on the same sub-tab; the plain address opens Account.
 * The sub-tabs only arrange the existing billing components: no permission changes here (the server checks every call).
 */
export type BillingSection = "account" | "procedures" | "statements" | "timeline";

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
