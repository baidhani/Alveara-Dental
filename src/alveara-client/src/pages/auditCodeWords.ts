/**
 * U-127 (ALV-N028 preflight, owner ruling 2026-12-13, Option A): the audit log shows each entry's stored details, and some entries store a refusal's machine code
 * ("Appointment refused: provider_double_booked.", "Patient import file not imported: 1 problem(s) (duplicate_patient)"). The page shows known codes in plain words.
 * Display only: the stored audit record is never changed, and only whole tokens that are a known code are replaced, so any other text (a reason someone typed,
 * an id, a count) is shown exactly as stored. An unknown code is left as it is.
 */
import { AUDIT_CODE_CATALOGUE } from "./auditCodeCatalogue.generated";
import { backupCodeWords } from "./backup/backupMessages";

export const AUDIT_CODE_WORDS: Readonly<Record<string, string>> = {
  // scheduling refusals (SchedulingRecorder: "Appointment refused: <code> (<reason>).")
  provider_double_booked: "the provider already has an appointment then",
  patient_double_booked: "the patient already has an appointment then",
  operatory_conflict: "the operatory is already in use then",
  operatory_occupied: "the operatory is occupied",
  provider_unavailable: "the provider is not available then",
  outside_working_hours: "outside the provider's working hours",
  blocked_time: "the provider has blocked that time",
  provider_inactive: "the provider is no longer active",
  operatory_inactive: "the operatory is no longer in use",
  patient_inactive: "the patient is inactive",
  crosses_dst_transition: "the time spans a daylight-saving change",
  start_in_past: "the start time has passed",
  invalid_duration: "the length is not allowed",
  invalid_local_time: "the time does not exist in the practice time zone",
  appointment_type_inactive: "the appointment type is no longer offered",
  schedule_busy: "the schedule was busy",
  no_show_too_early: "a no-show cannot be recorded before the start time",
  appointment_not_scheduled: "the appointment is no longer scheduled",
  appointment_in_progress: "the patient has already checked in",
  terminal_state: "the appointment is already closed",
  plan_item_conflict: "the treatment item is already booked",
  plan_item_invalid: "the treatment item cannot be booked",
  // patient record import (PatientImportService: "... problem(s) (<code>, <code>)")
  duplicate_patient: "a patient with the same name and date of birth is already registered",
  possible_duplicate: "the patient may already be registered",
  patient_merged: "the record was merged into another one",
  not_json: "the file is not a patient record file",
  wrong_format: "the file is not a patient record file",
  unsupported_version: "the file's format version is not supported",
  file_empty: "the file is empty",
  file_too_large: "the file is too large",
  field_invalid: "a field holds a value that is not allowed",
  validation_failed: "some values were not valid",
  // scheduling refusals not listed above (every SchedulingException code can be recorded by SchedulingRecorder)
  reason_required: "a reason is required",
  reason_too_long: "the reason is too long",
  appointment_not_found: "the appointment was not found",
  appointment_not_replaceable: "the appointment cannot be replaced",
  appointment_type_not_found: "the appointment type was not found",
  block_flag_unresolved: "a blocked-time flag is still open",
  block_overlaps_active_visit: "the blocked time overlaps a visit in progress",
  block_overlaps_appointments: "the blocked time overlaps booked appointments",
  calendar_label_required: "a calendar label is required",
  category_required: "a category is required",
  check_in_wrong_day: "check-in is only possible on the appointment day",
  checkout_incomplete: "checkout is not finished",
  idempotency_key_required: "the request had no repeat-protection key",
  idempotency_key_reused: "the request repeated an earlier one with different content",
  illegal_transition: "that status change is not allowed",
  invalid_category: "the category is not allowed",
  invalid_notes: "the notes are not valid",
  not_flagged: "the appointment is not flagged",
  operatory_not_found: "the operatory was not found",
  patient_not_found: "the patient was not found",
  provider_not_found: "the provider was not found",
  replace_not_permitted: "replacing the appointment is not permitted",
  replacement_unchanged: "the replacement changes nothing",
  row_version_invalid: "the record changed since it was opened",
  row_version_required: "the record's version was missing",
  start_required: "a start time is required",
  undo_check_in_too_late: "it is too late to undo the check-in",
  visit_already_started: "the visit has already started",
  visit_move_forbidden: "the visit cannot be moved",
  // account action refusals (AccountTargetRules.RecordRefusalAsync: "An account action by a <role> was refused: <rule>.")
  account_target_not_allowed: "that account cannot be changed by this user",
  actor_mfa_required: "the user must have two-step sign-in turned on",
  last_admin: "it would leave no active administrator",
  self_disable: "users cannot disable their own account",
  self_mfa_reset: "users cannot reset their own two-step sign-in",
  target_exceeds_actor: "the account has permissions the user does not have",
  target_is_admin: "the account is an administrator",
  owner_transfer_required: "the Practice Owner designation must be transferred first",
  owner_designation_requires_administrator: "only an administrator can designate the Practice Owner",
  owner_must_be_administrator: "the Practice Owner must be an administrator",
  transfer_not_permitted: "the transfer is not permitted",
  not_practice_owner: "the user is not the Practice Owner",
  mfa_reset_requires_deployment_administrator: "only the deployment administrator can reset this two-step sign-in",
  // message break-glass refusals (NotificationAdminService: "Break-glass access was refused: <refusal>.")
  target_required: "no message or conversation was named",
  confirmation_required: "the access was not confirmed",
  not_found: "the message was not found",
};

/**
 * The plain-words fallback for a system code with no written entry above: its parts as words ("mfa_recovery_expired" -> "mfa recovery expired").
 * Used only for codes in AUDIT_CODE_CATALOGUE (generated from the server source), so text a person typed is never reworded unless it is exactly a system code.
 */
const plainWords = (code: string) => code.replace(/_/g, " ");
const CATALOGUE = new Set(AUDIT_CODE_CATALOGUE);

/** The words shown for one token: a written entry, a backup code's text, the catalogue fallback, or the token unchanged when it is not a system code. */
export function auditCodeInWords(token: string): string {
  return AUDIT_CODE_WORDS[token] ?? backupCodeWords(token) ?? (CATALOGUE.has(token) ? plainWords(token) : token);
}

/** The stored details with every known code shown in plain words. */
export function auditDetailsInWords(details: string | null | undefined): string {
  if (!details) return "";
  return details.replace(/(?<![A-Za-z0-9_])[a-z][a-z0-9]*(?:_[a-z0-9]+)+(?![A-Za-z0-9_])/g, auditCodeInWords);
}
