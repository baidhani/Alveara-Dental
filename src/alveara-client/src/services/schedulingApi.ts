/**
 * STORY-004: typed client for scheduling (Controllers/AppointmentsController).
 * Booking sends an `Idempotency-Key` header: the caller makes one key per booking attempt and reuses it on a retry of the SAME request, so a
 * retry after a dropped connection returns the same appointment instead of booking twice. Start times are practice-local wall-clock
 * ("yyyy-MM-ddTHH:mm"); the server owns the time zone.
 */
import { ApiError, fetchCsrfToken, request, requestWithCsrf } from "./authApi";
import { formatDateOnly } from "../components/dateOnly";

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  providerId: string;
  providerName: string;
  operatoryId: string;
  operatoryName: string;
  appointmentTypeId: string;
  appointmentTypeName: string;
  startUtc: string;
  endUtc: string;
  /** Practice-local "yyyy-MM-ddTHH:mm". */
  startLocal: string;
  endLocal: string;
  durationMinutes: number;
  status: string;
  createdAtUtc: string;
  /** ALV-004-C01: the version to send back with a reschedule, cancel, no-show or note change. */
  rowVersion?: string | null;
  notes?: string | null;
  cancelReason?: string | null;
  statusChangedAtUtc?: string | null;
  /** STORY-011: where the patient is in the visit (see PatientFlowState). Absent on appointments from before patient flow existed. */
  flowState?: PatientFlowState;
  flowChangedAtUtc?: string | null;
  /** ALV-011-C01: where the patient is ACTUALLY being seen (the visit-time assignment, otherwise as booked), and the moves the server allows next. */
  visitProviderId?: string;
  visitProviderName?: string;
  visitOperatoryId?: string;
  visitOperatoryName?: string;
  nextFlowStates?: PatientFlowState[];
  /** ALV-N021 A2 (OD-18): blocked time covers this appointment and nobody has resolved it yet (derived on the server). */
  blockFlagged?: boolean;
  /** ALV-N032 (brief section 3): not arrived, today, and the practice's late threshold has passed (derived on the server at read time; absent from an older server). */
  late?: boolean;
  /** ALV-N021 A2 (OD-19): why it was cancelled (one of CANCEL_CATEGORIES; null on cancellations from before categories). */
  cancelCategory?: string | null;
  /** ALV-N021 A2 (OD-19): cancelled less than 24 hours before the start (derived; null unless cancelled). */
  shortNotice?: boolean | null;
  /** ALV-N036: the original this appointment replaces, and the appointment that replaced this one (both null when there is no replacement). */
  replacesAppointmentId?: string | null;
  replacedByAppointmentId?: string | null;
}

/**
 * ALV-N021 A2 (OD-19): the cancel categories, in the server's order (AppointmentCancelCategories.All). A backend test reads this list from this file and
 * compares it with the server's, so the two cannot drift apart silently.
 */
export const CANCEL_CATEGORIES = [
  { code: "patient", label: "Patient's request" },
  { code: "office", label: "Office (practice) reason" },
  { code: "provider", label: "Provider unavailable" },
  { code: "weather", label: "Weather or closure" },
  { code: "other", label: "Other" },
] as const;

/** The longest cancel note the server accepts (CancellationRules.NoteMaxLength). */
export const CANCEL_NOTE_MAX = 400;

/** ALV-N036: the system category of an original that was replaced (never offered when cancelling). */
export const REPLACED_CATEGORY = "replaced";

export const cancelCategoryLabel = (code: string | null | undefined) =>
  code === REPLACED_CATEGORY ? "Replaced by a new appointment" : CANCEL_CATEGORIES.find((c) => c.code === code)?.label ?? (code ? code : "Not recorded");

export interface ScheduleInput {
  patientId: string;
  providerId: string;
  operatoryId: string;
  appointmentTypeId: string;
  startLocal: string;
  /** Blank = the appointment type's default. */
  durationMinutes: number | null;
  notes?: string | null;
  /** ALV-N023 (OQ-1): accepted plan procedures this appointment books (linked in the same save). */
  planItemIds?: string[];
}

/** ALV-N023 (OQ-1): an accepted, unbooked procedure as the booking form shows it - no plan title or diagnosis. */
export interface BookableTreatment { planId: string; itemId: string; itemNumber: number; procedureCode: string; procedureDescription: string; toothKey: string | null; surface: string | null; planReference: string | null }

export const getBookableTreatment = (patientId: string, signal?: AbortSignal) =>
  request<{ patientId: string; items: BookableTreatment[] }>(`/api/patients/${patientId}/bookable-treatment`, { signal });

export const getAppointmentTreatment = (appointmentId: string, signal?: AbortSignal) =>
  request<{ appointmentId: string; items: BookableTreatment[] }>(`/api/appointments/${appointmentId}/treatment-items`, { signal });

/** One key per booking attempt (renewed whenever the request changes, reused on every retry of the same request). */
export const newScheduleKey = () => `book-${crypto.randomUUID()}`;

export async function scheduleAppointment(input: ScheduleInput, idempotencyKey: string): Promise<Appointment> {
  const csrfToken = await fetchCsrfToken();
  return request<Appointment>("/api/appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function listAppointments(fromDay: string, toDay: string, providerId?: string, signal?: AbortSignal): Promise<Appointment[]> {
  const params = new URLSearchParams({ from: fromDay, to: toDay });
  if (providerId) params.set("providerId", providerId);
  return request<Appointment[]>(`/api/appointments?${params}`, { signal });
}

export const getAppointment = (id: string, signal?: AbortSignal) => request<Appointment>(`/api/appointments/${id}`, { signal });

/** The id of the appointment already holding the time behind a provider/operatory conflict, if any. */
export function conflictingAppointmentIdOf(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  return typeof err.body.conflictingAppointmentId === "string" ? err.body.conflictingAppointmentId : null;
}

export const UNAVAILABLE_REASONS: Record<string, string> = {
  outside_working_hours: "that time is outside the provider's working hours",
  blocked_time: "the provider has blocked that time",
  provider_inactive: "the provider is no longer active",
  crosses_dst_transition: "that time spans a daylight-saving change, which cannot be booked",
};

/** "09:00" from a practice-local "yyyy-MM-ddTHH:mm". */
export const timeOf = (local: string) => local.slice(11, 16);
export const dateOf = (local: string) => local.slice(0, 10);
/** ALV-N027 slice 8 step 3b: a practice-local "yyyy-MM-ddTHH:mm" shown for reading - the date in the practice format, then the time ("01/14/2030 12:00"). Display only; the value itself stays ISO. */
export const localWhen = (local: string) => `${formatDateOnly(dateOf(local))} ${timeOf(local)}`;

// ---------- ALV-004-C01: the calendar and what can happen to a booked appointment ----------

export type AppointmentStatus = "Scheduled" | "Cancelled" | "NoShow";

/**
 * The visit chain: Scheduled, Confirmed, CheckedIn, Ready, Seated, InTreatment, CheckedOut, Completed. STORY-011 shipped Scheduled, CheckedIn, InTreatment and
 * Completed; ALV-011-C01 added the rest. Only a Scheduled appointment has a flow (cancelled and no-show are booking statuses, not visit states).
 */
export type PatientFlowState = "Scheduled" | "Confirmed" | "CheckedIn" | "Ready" | "Seated" | "InTreatment" | "CheckedOut" | "Completed";

export interface AppointmentEvent {
  eventType: string;
  actorUserId: string | null;
  occurredAtUtc: string;
  detail: string | null;
  previousStartLocal: string | null;
  previousProviderName: string | null;
  previousOperatoryName: string | null;
  /** ALV-N021 A2: the reason the actor gave (undo check-in, provider change, keep) and the cancel category. */
  reason?: string | null;
  category?: string | null;
  /** ALV-N021 A2 (F-046): the name of the person who did it ("Staff member" for an account without a staff profile); null when no person is recorded. */
  actorName?: string | null;
  /** ALV-N032: written by the system (actorName is then "System"), and the words the history shows for it ("No-show (automatic)"). */
  automatic?: boolean;
  label?: string | null;
  /** ALV-N021 A2 (M4): where a reschedule, provider change or room change took the appointment, as recorded with the move; null for the parts that did not change and for every event written before M4. */
  newStartLocal?: string | null;
  newProviderName?: string | null;
  newOperatoryName?: string | null;
}

/** Every appointment in the range whatever its status (cancelled and no-show ones are shown distinctly by the calendar). */
export function listCalendar(fromDay: string, toDay: string, providerId?: string, operatoryId?: string, signal?: AbortSignal): Promise<Appointment[]> {
  const params = new URLSearchParams({ from: fromDay, to: toDay, includeAll: "true" });
  if (providerId) params.set("providerId", providerId);
  if (operatoryId) params.set("operatoryId", operatoryId);
  return request<Appointment[]>(`/api/appointments?${params}`, { signal });
}

/** ALV-N021 A2 (F-052): one blocked time as the calendar shows it - a controlled label, never the private reason. */
export interface CalendarBlock {
  id: string;
  providerId: string;
  providerName: string;
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  displayLabel: string;
}

/** ALV-N021 A2 (F-052): the blocked time overlapping practice-local days `from`..`to` (at most 31), optionally of one provider. */
export const listCalendarBlocks = (from: string, to: string, providerId?: string, signal?: AbortSignal) =>
  request<CalendarBlock[]>(`/api/calendar/blocked-time?from=${from}&to=${to}${providerId ? `&providerId=${providerId}` : ""}`, { signal });

export const getAppointmentHistory = (id: string, signal?: AbortSignal) => request<AppointmentEvent[]>(`/api/appointments/${id}/history`, { signal });

export interface RescheduleInput {
  providerId: string;
  operatoryId: string;
  startLocal: string;
  /** Blank = keep the appointment's current duration. */
  durationMinutes: number | null;
}

export const rescheduleAppointment = (id: string, input: RescheduleInput, rowVersion: string) =>
  requestWithCsrf<Appointment>(`/api/appointments/${id}/reschedule`, "PUT", { ...input, rowVersion }); 
/** ALV-N021 A2 (OD-19): a category is required; the note is optional. */
export const cancelAppointment = (id: string, category: string, note: string, rowVersion: string) =>
  requestWithCsrf<Appointment>(`/api/appointments/${id}/cancel`, "POST", { category, note: note.trim() === "" ? null : note.trim(), rowVersion });
/** ALV-N036: what Replace appointment sends; null optional fields keep the original's room and start (or the type's length) on the server. */
export interface ReplaceInput {
  appointmentTypeId: string;
  durationMinutes: number | null;
  providerId: string;
  operatoryId: string | null;
  startLocal: string | null;
  reason: string;
}

export interface ReplaceResult { original: Appointment; replacement: Appointment; created: boolean }

/** ALV-N036: cancel the appointment as replaced and book the linked new one, in one step on the server. The key makes a retried click return the first result. */
export async function replaceAppointment(id: string, input: ReplaceInput, rowVersion: string, idempotencyKey: string): Promise<ReplaceResult> {
  const csrfToken = await fetchCsrfToken();
  return request<ReplaceResult>(`/api/appointments/${id}/replace`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ ...input, rowVersion }),
  });
}

export const markNoShow = (id: string, rowVersion: string) => requestWithCsrf<Appointment>(`/api/appointments/${id}/no-show`, "POST", { rowVersion });
export const updateAppointmentNotes = (id: string, notes: string, rowVersion: string) =>
  requestWithCsrf<Appointment>(`/api/appointments/${id}/notes`, "PUT", { notes, rowVersion });

// STORY-011's check-in / start-treatment / complete helpers were removed in ALV-N021 A2: the client moves a visit through visitsApi.moveVisit only
// (the legacy routes still exist on the server for older callers and run the same policy).

/** ALV-N027 (N27-S3-12, F-083): one page of a patient's appointments, upcoming soonest first, then past most recent first. */
export interface PatientAppointmentsPage { items: Appointment[]; page: number; pageSize: number; total: number }
export function listPatientAppointments(patientId: string, page = 1, pageSize = 25, signal?: AbortSignal): Promise<PatientAppointmentsPage> {
  return request<PatientAppointmentsPage>(`/api/patients/${patientId}/appointments?page=${page}&pageSize=${pageSize}`, { signal });
}
