import { briefName } from "../../services/patientMergesApi";
import type { MergePreview } from "../../services/patientMergesApi";
import { formatDateOnly } from "../../components/dateOnly";

/**
 * ALV-N027 slice 6 Part D (U-027; owner 2026-12-03, decision D3 option (a)): the rows of the merge review's one table, built only from what the review response already carries.
 * - "fixed": name and date of birth. Never a merge choice (owner decision MRG-1); the surviving record's values are kept, and "Keep the other record instead" swaps which record survives.
 * - "choice": a field the two records fill in differently. It needs an explicit answer; nothing is chosen by default (decision D4; the server refuses a missing answer with choice_required).
 * - "filled": the kept record has nothing, so the retired record's value is filled in.
 * - "same": shown for comparison only.
 * Limit (recorded, D3 (a)): a field that is the same in both records and is not one of the brief's (middle name, sex, address lines, postal code, country) is not in the response, so it has no row.
 */
export type ReviewRowKind = "fixed" | "choice" | "filled" | "same";
export interface ReviewRow { key: string; label: string; kind: ReviewRowKind; field?: string; source: string; survivor: string }

const FIELD_LABELS: Record<string, string> = {
  MiddleName: "Middle name", Sex: "Sex", Phone: "Phone", Email: "Email", AddressLine1: "Address line 1", AddressLine2: "Address line 2", City: "City", State: "State", PostalCode: "Postal code", Country: "Country",
};
/** The server's field order (PatientMergeFields.All); a field it adds later still gets a row, after these, under its own name. */
const FIELD_ORDER = ["MiddleName", "Sex", "Phone", "Email", "AddressLine1", "AddressLine2", "City", "State", "PostalCode", "Country"];

export const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;
const shown = (value: string | null | undefined) => (value === null || value === undefined || value === "" ? "None" : value);

export function reviewRows(preview: MergePreview): ReviewRow[] {
  const { source, survivor } = preview;
  const conflicts = new Map(preview.conflicts.map((c) => [c.field, c]));
  const fills = new Map(preview.autoFills.map((f) => [f.field, f]));
  const done = new Set<string>();

  const row = (field: string, sourceValue: string | null, survivorValue: string | null): ReviewRow => {
    done.add(field);
    const conflict = conflicts.get(field);
    if (conflict) return { key: field, label: fieldLabel(field), kind: "choice", field, source: shown(conflict.sourceValue), survivor: shown(conflict.survivorValue) };
    const fill = fills.get(field);
    if (fill) return { key: field, label: fieldLabel(field), kind: "filled", field, source: shown(fill.sourceValue), survivor: "None" };
    return { key: field, label: fieldLabel(field), kind: "same", field, source: shown(sourceValue), survivor: shown(survivorValue) };
  };

  const rows: ReviewRow[] = [
    { key: "Name", label: "Name", kind: "fixed", source: briefName(source), survivor: briefName(survivor) },
    { key: "DateOfBirth", label: "Date of birth", kind: "fixed", source: formatDateOnly(source.dateOfBirth), survivor: formatDateOnly(survivor.dateOfBirth) },   // ALV-N027 slice 8 step 3c: display values
    row("Phone", source.phone, survivor.phone),
    row("Email", source.email, survivor.email),
  ];
  const placeTouched = ["City", "State"].some((f) => conflicts.has(f) || fills.has(f));
  if (placeTouched) rows.push(row("City", source.city, survivor.city), row("State", source.state, survivor.state));
  else rows.push({ key: "City", label: "City", kind: "same", source: `${source.city}, ${source.state}`, survivor: `${survivor.city}, ${survivor.state}` });
  rows.push({ key: "Status", label: "Status", kind: "same", source: source.isActive ? "Active" : "Inactive", survivor: survivor.isActive ? "Active" : "Inactive" });

  const rest = [...new Set([...conflicts.keys(), ...fills.keys()])].filter((f) => !done.has(f) && f !== "City" && f !== "State");
  rest.sort((a, b) => (FIELD_ORDER.indexOf(a) + 1 || 99) - (FIELD_ORDER.indexOf(b) + 1 || 99));
  for (const field of rest) rows.push(row(field, null, null));
  return rows;
}
