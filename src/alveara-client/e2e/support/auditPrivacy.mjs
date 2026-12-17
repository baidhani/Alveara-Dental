// ALV-N028 A-H1 (owner decision 2026-12-15, W47): the part of an audit entry that could carry clinical content, for "never the contents" checks.
// Identifiers are random: an "id"/"...Id" field whose value is a GUID (or null) and the timestamp are left out, so a GUID such as 5004dc78-... can never
// be mistaken for a dose. Every other field stays in, including an id-named field whose value is NOT a GUID (fail closed).
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The audit entry's content fields as one JSON text (identifiers and the timestamp removed). */
export function auditContent(entry) {
  return JSON.stringify(Object.fromEntries(Object.entries(entry).filter(([k, v]) =>
    !(k === "timestampUtc" || (/(^id|Id)$/.test(k) && (v === null || (typeof v === "string" && GUID.test(v))))))));
}

/** A number as a whole value: "500", "500 mg" and "500mg" match; "1500", "5000" and "5.500" do not. */
export const wholeNumber = (n) => new RegExp(`(?<![\\d.])${n}(?![\\d])`);
