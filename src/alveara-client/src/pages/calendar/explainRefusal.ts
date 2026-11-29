import { ApiError } from "../../services/authApi";
import { UNAVAILABLE_REASONS, conflictingAppointmentIdOf, getAppointment, timeOf } from "../../services/schedulingApi";

/**
 * ALV-004-C01: turns a refused booking or reschedule into the plain words shown in the drawer, naming WHAT is in the way (the appointment already
 * holding the provider, operatory or patient, with its time) - the "conflict explanation". The server decides every conflict; this only explains.
 * ALV-N021 A2 (F-072): every conflict has the same two lines - what is in the way, with its time; then "Nothing was booked." (a new booking) or "Nothing was changed."
 * (a move), and what to do instead. The Schedule page and the calendar's booking drawer use this one function.
 */
export async function explainRefusal(err: unknown, names: { provider?: string; operatory?: string }, action: "book" | "change" = "change"): Promise<string[]> {
  const nothing = action === "book" ? "Nothing was booked." : "Nothing was changed.";
  if (!(err instanceof ApiError)) return ["Could not reach the server. Check your connection and try again."];

  const holderId = conflictingAppointmentIdOf(err);
  let holder = "";
  if (holderId) {
    try {
      const a = await getAppointment(holderId);
      holder = ` from ${timeOf(a.startLocal)} to ${timeOf(a.endLocal)}`;
    } catch {
      holder = "";
    }
  }
  switch (err.code) {
    case "provider_double_booked":
      return [`${names.provider ?? "The provider"} already has an appointment${holder || " during that time"}.`, `${nothing} Choose another time or provider.`];
    case "operatory_conflict":
      return [`${names.operatory ?? "That operatory"} is already in use${holder || " during that time"}.`, `${nothing} Choose another time or operatory.`];
    case "patient_double_booked":
      return [`This patient already has an appointment${holder || " during that time"}.`, `A patient cannot be in two places at once. ${nothing} Choose another time.`];
    case "provider_unavailable":
      return [`${names.provider ?? "The provider"} is not available: ${UNAVAILABLE_REASONS[String(err.body.reason)] ?? "they are not available then"}.`, `${nothing} Choose another time.`];
    case "schedule_busy":
      return ["The schedule is busy right now. Please try again in a moment."];
    case "appointment_not_scheduled":
    case "appointment_in_progress": // STORY-011: the patient has checked in, so the appointment can no longer be moved or cancelled
    case "invalid_flow_transition":
    case "no_show_too_early":
    case "reason_required":
    case "reason_too_long":
    case "invalid_duration":
    case "invalid_local_time":
    case "invalid_notes":
    case "start_in_past":
    case "patient_inactive":
    case "operatory_inactive":
    case "appointment_type_inactive":
    case "validation_failed":
    case "plan_item_invalid":    // ALV-N023 (OQ-1): a named procedure cannot be booked; nothing was booked
    case "plan_item_conflict":
      return [err.message];
    // ALV-N021 A2: the visit workflow and cancel rules, in the server's own words
    case "category_required":
    case "invalid_category":
    case "illegal_transition":
    case "terminal_state":
    case "block_flag_unresolved":
    case "checkout_incomplete":
    case "check_in_wrong_day":
    case "undo_check_in_too_late":
    case "not_flagged":
    case "visit_move_forbidden":
    case "operatory_occupied":
      return [err.message, "Nothing was changed."];
    // ALV-N027 S3-11 F3a (owner-approved F3 exception, 2026-11-29): booking-specific wording for a new booking, on the Calendar and the Schedule page alike
    case "idempotency_key_reused":
      if (action === "book") return ["That request was already used for a different appointment. Close the form, open it again and try again.", nothing];
      return [err.message || "That did not work. Try again."];
    default:
      if (err.status === 403) return [action === "book" ? "Your role is not allowed to book appointments." : "Your role is not allowed to change appointments."];
      return [err.message || "That did not work. Try again."];
  }
}
