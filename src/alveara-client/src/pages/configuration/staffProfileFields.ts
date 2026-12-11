import type { ConfigField, FormValues } from "../../components/validateFields";
import type { NewStaffProfile } from "../../services/accountsApi";
import type { StaffDetailsInput, StaffPrivateInput, StaffRecord } from "../../services/configApi";

/**
 * ALV-N035 (brief sections 2.1, 3 and 4): the staff profile fields, shared by "Add staff member" (Practice Configuration and the setup wizard's step 2),
 * the staff edit form and the Deployment Administrator's "Add Practice Owner" panel. The server is the control; these mirror its rules so mistakes show
 * before saving. The private section (phone, email, date of birth, emergency contact) is shown only to a person holding Manage users as well.
 */
export const PRIVATE_FIELD_NAMES = ["phone", "email", "dateOfBirth", "emergencyContactName", "emergencyContactRelationship", "emergencyContactPhone"] as const;

export const KEPT_NAME_NOTE = "Kept from before profiles had separate names.";

const kept = (v: FormValues) => v.displayNameKept === "true";

export function staffProfileFields(includePrivate: boolean): ConfigField[] {
  const fields: ConfigField[] = [
    { name: "displayName", label: "Display name", type: "text", readOnly: true, hint: KEPT_NAME_NOTE, visibleWhen: kept },
    { name: "firstName", label: "First name", type: "text", required: true, maxLength: 60 },
    { name: "middleInitial", label: "Middle initial", type: "text", maxLength: 2, hint: "Optional. One letter." },
    { name: "lastName", label: "Last name", type: "text", required: true, maxLength: 60 },
    { name: "jobTitle", label: "Job title", type: "text", maxLength: 80 },
  ];
  if (includePrivate) fields.push(
    { name: "phone", label: "Phone", type: "tel", required: true, maxLength: 40, hint: "At least 7 digits." },
    { name: "email", label: "Email", type: "email", maxLength: 200, hint: "Optional." },
    { name: "dateOfBirth", label: "Date of birth", type: "date", hint: "Optional." },
    { name: "emergencyContactName", label: "Emergency contact name", type: "text", maxLength: 120, hint: "Optional. If you add an emergency contact, give a name and a phone." },
    { name: "emergencyContactRelationship", label: "Emergency contact relationship", type: "text", maxLength: 60 },
    { name: "emergencyContactPhone", label: "Emergency contact phone", type: "tel", maxLength: 40 },
  );
  return fields;
}

/** The form values of an existing profile. Private values are present only when the server sent them. */
export function staffProfileValues(r: StaffRecord): FormValues {
  const p = r.private;
  return {
    displayName: r.displayName, displayNameKept: r.displayNameKept ? "true" : "", firstName: r.firstName ?? "", middleInitial: r.middleInitial ?? "",
    lastName: r.lastName ?? "", jobTitle: r.jobTitle ?? "",
    phone: p?.phone ?? "", email: p?.email ?? "", dateOfBirth: p?.dateOfBirth ?? "", emergencyContactName: p?.emergencyContactName ?? "",
    emergencyContactRelationship: p?.emergencyContactRelationship ?? "", emergencyContactPhone: p?.emergencyContactPhone ?? "",
  };
}

const t = (v: FormValues, k: string) => (v[k] ?? "").trim();

function emergencyContact(v: FormValues) {
  const contact = { name: t(v, "emergencyContactName"), relationship: t(v, "emergencyContactRelationship"), phone: t(v, "emergencyContactPhone") };
  return contact.name || contact.relationship || contact.phone ? contact : null;
}

function privateInput(v: FormValues): StaffPrivateInput {
  return { phone: t(v, "phone"), email: t(v, "email") || null, dateOfBirth: t(v, "dateOfBirth") || null, emergencyContact: emergencyContact(v) };
}

/** "Add staff member": every field (the creator always holds Manage users). */
export function newStaffProfile(v: FormValues): NewStaffProfile {
  return {
    firstName: t(v, "firstName"), middleInitial: t(v, "middleInitial"), lastName: t(v, "lastName"), jobTitle: t(v, "jobTitle"),
    phone: t(v, "phone"), email: t(v, "email"), dateOfBirth: t(v, "dateOfBirth"), emergencyContact: emergencyContact(v),
  };
}

/**
 * The details edit. The private group is sent only when the caller may see it AND changed it: otherwise it is left out, so the server keeps every
 * stored private value (an ordinary edit never clears them).
 */
export function staffDetailsInput(v: FormValues, initial: FormValues, includePrivate: boolean): StaffDetailsInput {
  const details: StaffDetailsInput = { firstName: t(v, "firstName"), middleInitial: t(v, "middleInitial"), lastName: t(v, "lastName"), jobTitle: t(v, "jobTitle") };
  const changed = PRIVATE_FIELD_NAMES.some((k) => t(v, k) !== t(initial, k));
  if (includePrivate && changed) details.private = privateInput(v);
  return details;
}

/** The required fields still missing, in the screen's words ("To complete: …"). */
export function toCompleteText(r: StaffRecord): string | null {
  const words: Record<string, string> = { firstName: "first name", lastName: "last name", phone: "phone" };
  const missing = (r.missingFields ?? []).map((f) => words[f] ?? f);
  return missing.length ? `To complete: ${missing.join(", ")}` : null;
}
