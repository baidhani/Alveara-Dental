/**
 * ALV-N003: typed client for the practice-configuration API (Controllers/ConfigurationController).
 * Reuses authApi's cookie-session + CSRF request helpers. Every update echoes back the
 * `rowVersion` the record was read with; a stale one comes back as the shared 409
 * concurrency-conflict shape (see authApi.isConcurrencyConflict). There is intentionally no delete
 * call for staff/providers/operatories/appointment types/locations - only `setXActive`.
 */
import { distinguishStaffNames } from "./staffNameLabels";
import { request, requestWithCsrf } from "./authApi";

interface Versioned {
  id: string;
  isActive: boolean;
  rowVersion: string;
}

export interface PracticeInfo {
  id: string | null;
  name: string | null;
  phone: string | null;
  addressLine: string | null;
  /** Reflected read-only from the deployment's PracticeTimeZone (ALV-N002) - not editable here. */
  timeZoneId: string;
  /** Reflected read-only; first release is fixed to USD (ALV-N002). */
  currency: string;
  configured: boolean;
  rowVersion: string | null;
  /** ALV-N025 (F-033): the country (ISO alpha-2) a new patient starts with; "US" when not set. */
  defaultCountry?: string;
  /** ALV-N027 slice 8 (PD-37): the practice screen date format, "MDY" | "YMD" | "DMY"; absent from an older server (read as MDY). */
  dateFormat?: string;
  /** ALV-N021 A2 (OD-03, OD-04): absent from older servers, so read as "required" when missing. */
  confirmationRequired?: boolean;
  markReadyRequired?: boolean;
}

export interface LocationRecord extends Versioned {
  name: string;
}
export interface OperatoryRecord extends Versioned {
  locationId: string;
  name: string;
}
export interface AppointmentTypeRecord extends Versioned {
  name: string;
  defaultDurationMinutes: number;
}
/** ALV-N035: a staff member's private fields - present only for a caller holding Manage practice configuration AND Manage users (absent otherwise). */
export interface StaffPrivate {
  phone: string | null;
  email: string | null;
  /** yyyy-MM-dd */
  dateOfBirth: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactPhone: string | null;
}
export interface StaffRecord extends Versioned {
  displayName: string;
  jobTitle: string | null;
  userAccountId: string | null;
  /** ALV-N035: separate names; empty on a legacy profile until it is completed. */
  firstName?: string | null;
  middleInitial?: string | null;
  lastName?: string | null;
  /** ALV-N035 (D-N35-3): true when the display name is kept from before profiles had separate names; it is never re-derived. */
  displayNameKept?: boolean;
  profileComplete?: boolean;
  /** Names of required fields still missing ("firstName", "lastName", "phone"); never values. */
  missingFields?: string[];
  hasPhoto?: boolean;
  photoSha256?: string | null;
  private?: StaffPrivate;
}
/** ALV-N035: the private group of an edit. Sent whole or not at all: absent keeps every stored private value. */
export interface StaffPrivateInput {
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  emergencyContact: { name: string; relationship: string; phone: string } | null;
}
export interface StaffDetailsInput {
  firstName: string;
  middleInitial: string;
  lastName: string;
  jobTitle: string;
  private?: StaffPrivateInput;
}
export interface ProviderRecord extends Versioned {
  staffProfileId: string;
  displayName: string | null;
  /** ALV-N027 slice 6 (Addendum 05 section 4.2): the display string - the label, "Custom: text", or "label (retired)". */
  specialty: string;
  specialtyCode: string;
  specialtyCustomText: string | null;
  /** True while the provider's staff member has no Dentist or Hygienist account (computed by the server at read time). */
  needsReview: boolean;
}
/** One selectable entry of the server's specialty catalogue (GET /api/config/provider-specialties). */
export interface SpecialtyOption {
  code: string;
  label: string;
  requiresText: boolean;
}
/** One weekly working window, in practice-local wall-clock time. dayOfWeek: 0 = Sunday .. 6 = Saturday. */
export interface AvailabilityWindow {
  dayOfWeek: number;
  startLocal: string;
  endLocal: string;
}
/** A provider's weekly schedule plus the revision a later replacement must present (R02: the schedule is a versioned aggregate). */
export interface AvailabilitySchedule {
  revision: number;
  windows: AvailabilityWindow[];
}
export interface BlockedTime {
  id: string;
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  reason: string | null;
  /** ALV-N021 A2 (F-052, M5): how the calendar shows it; null on a block added before calendar labels existed. */
  calendarLabel?: BlockedTimeLabel | null;
}

/** ALV-N021 A2 (F-052): the controlled calendar labels of blocked time (the server's BlockedTimeLabels); the reason stays private to configuration. */
export type BlockedTimeLabel = "lunch" | "meeting" | "training" | "unavailable" | "other";
export const BLOCKED_TIME_LABELS: { code: BlockedTimeLabel; label: string }[] = [
  { code: "lunch", label: "Lunch" }, { code: "meeting", label: "Meeting" }, { code: "training", label: "Training" },
  { code: "unavailable", label: "Unavailable" }, { code: "other", label: "Other blocked time" },
];

export interface SchedulingSnapshot {
  timeZoneId: string;
  activeLocationId: string | null;
  activeLocationName: string | null;
  providers: { providerId: string; displayName: string; specialty: string; weeklyAvailability: AvailabilityWindow[] }[];
  operatories: { id: string; name: string }[];
  appointmentTypes: { id: string; name: string; defaultDurationMinutes: number }[];
}

const q = (includeInactive: boolean) => `?includeInactive=${includeInactive}`;

// ---------- Practice ----------
export const getPractice = () => request<PracticeInfo>("/api/config/practice");
export const savePractice = (body: { name: string; phone: string; addressLine: string; rowVersion: string | null; defaultCountry?: string }) =>
  requestWithCsrf<PracticeInfo>("/api/config/practice", "PUT", body);
/** ALV-N021 A2 (OD-03, OD-04): whether a visit must be confirmed before check-in and marked ready before seating. */
export const saveVisitWorkflow = (body: { confirmationRequired: boolean; markReadyRequired: boolean; rowVersion: string | null }) =>
  requestWithCsrf<PracticeInfo>("/api/config/visit-workflow", "PUT", body);
/** ALV-N027 slice 8 (PD-37, Amendment 01 A1): the practice's screen date format; saving the value already set changes nothing. */
export const saveDateFormat = (body: { dateFormat: string; rowVersion: string | null }) =>
  requestWithCsrf<PracticeInfo>("/api/config/practice/date-format", "PUT", body);

// ---------- Locations ----------
export const listLocations = (includeInactive: boolean) => request<LocationRecord[]>(`/api/config/locations${q(includeInactive)}`);
export const createLocation = (name: string) => requestWithCsrf<LocationRecord>("/api/config/locations", "POST", { name });
export const updateLocation = (id: string, name: string, rowVersion: string) =>
  requestWithCsrf<LocationRecord>(`/api/config/locations/${id}`, "PUT", { name, rowVersion });
export const setLocationActive = (id: string, isActive: boolean, rowVersion: string) =>
  requestWithCsrf<LocationRecord>(`/api/config/locations/${id}/active`, "PUT", { isActive, rowVersion });

// ---------- Operatories ----------
export const listOperatories = (includeInactive: boolean) => request<OperatoryRecord[]>(`/api/config/operatories${q(includeInactive)}`);
export const createOperatory = (name: string) => requestWithCsrf<OperatoryRecord>("/api/config/operatories", "POST", { name });
export const updateOperatory = (id: string, name: string, rowVersion: string) =>
  requestWithCsrf<OperatoryRecord>(`/api/config/operatories/${id}`, "PUT", { name, rowVersion });
export const setOperatoryActive = (id: string, isActive: boolean, rowVersion: string) =>
  requestWithCsrf<OperatoryRecord>(`/api/config/operatories/${id}/active`, "PUT", { isActive, rowVersion });

// ---------- Appointment types ----------
export const listAppointmentTypes = (includeInactive: boolean) =>
  request<AppointmentTypeRecord[]>(`/api/config/appointment-types${q(includeInactive)}`);
export const createAppointmentType = (name: string, defaultDurationMinutes: number) =>
  requestWithCsrf<AppointmentTypeRecord>("/api/config/appointment-types", "POST", { name, defaultDurationMinutes });
export const updateAppointmentType = (id: string, name: string, defaultDurationMinutes: number, rowVersion: string) =>
  requestWithCsrf<AppointmentTypeRecord>(`/api/config/appointment-types/${id}`, "PUT", { name, defaultDurationMinutes, rowVersion });
export const setAppointmentTypeActive = (id: string, isActive: boolean, rowVersion: string) =>
  requestWithCsrf<AppointmentTypeRecord>(`/api/config/appointment-types/${id}/active`, "PUT", { isActive, rowVersion });

// ---------- Staff ----------
export const listStaff = (includeInactive: boolean) => request<StaffRecord[]>(`/api/config/staff${q(includeInactive)}`);
// ALV-N030 (R01 CR-1): no profile-only create and no link picker. New staff are added with their login (accountsApi.addStaffMember); the login link is
// never sent. ALV-N035: an edit sends the names and job title, and the private group only when the caller holds Manage users and changed it.
export const updateStaff = (id: string, details: StaffDetailsInput, rowVersion: string) =>
  requestWithCsrf<StaffRecord>(`/api/config/staff/${id}`, "PUT", { ...details, rowVersion });
/** ALV-N035: "My profile" - the signed-in person's own staff profile (read-only). 404 no_staff_profile when the sign-in has none. */
export const getMyStaffProfile = () => request<StaffRecord>("/api/me/staff-profile");
export const setStaffActive = (id: string, isActive: boolean, rowVersion: string) =>
  requestWithCsrf<StaffRecord>(`/api/config/staff/${id}/active`, "PUT", { isActive, rowVersion });
/** ALV-N020 (F-021): an administrator removes the login link from an INACTIVE staff profile, with a reason. */
export const unlinkStaffAccount = (id: string, reason: string, rowVersion: string) =>
  requestWithCsrf<StaffRecord>(`/api/config/staff/${id}/unlink-account`, "PUT", { reason, rowVersion });

// ---------- Providers ----------
export const listProviders = (includeInactive: boolean) => request<ProviderRecord[]>(`/api/config/providers${q(includeInactive)}`);
/** Returns `unknown`: the caller validates the answer's shape before using it (Addendum 05 section 6, "Ready only after a valid answer"). */
export const listProviderSpecialties = (signal: AbortSignal) => request<unknown>("/api/config/provider-specialties", { signal });
export const createProvider = (staffProfileId: string, specialtyCode: string, specialtyCustomText: string | null) =>
  requestWithCsrf<ProviderRecord>("/api/config/providers", "POST", { staffProfileId, specialtyCode, specialtyCustomText });
export const updateProvider = (id: string, specialtyCode: string, specialtyCustomText: string | null, rowVersion: string) =>
  requestWithCsrf<ProviderRecord>(`/api/config/providers/${id}`, "PUT", { specialtyCode, specialtyCustomText, rowVersion });
export const setProviderActive = (id: string, isActive: boolean, rowVersion: string) =>
  requestWithCsrf<ProviderRecord>(`/api/config/providers/${id}/active`, "PUT", { isActive, rowVersion });

// ---------- Availability + blocked time ----------
export const getAvailability = (providerId: string) => request<AvailabilitySchedule>(`/api/config/providers/${providerId}/availability`);
export const replaceAvailability = (providerId: string, windows: AvailabilityWindow[], revision: number) =>
  requestWithCsrf<AvailabilitySchedule>(`/api/config/providers/${providerId}/availability`, "PUT", { windows, revision });
export const listBlockedTime = (providerId: string) => request<BlockedTime[]>(`/api/config/providers/${providerId}/blocked-time`);
/** ALV-N021 A2 (OD-17): over booked appointments the server refuses until `confirmOverlaps` is true (and then needs a reason); over a visit under way it always refuses. */
export const addBlockedTime = (providerId: string, startLocal: string, endLocal: string, reason: string, calendarLabel: BlockedTimeLabel, confirmOverlaps = false) =>
  requestWithCsrf<BlockedTime>(`/api/config/providers/${providerId}/blocked-time`, "POST", { startLocal, endLocal, reason, calendarLabel, ...(confirmOverlaps ? { confirmOverlaps: true } : {}) });

/** One appointment a blocked time would cover (patient name for this in-app list only; it never goes to the audit log). */
export interface BlockOverlap {
  appointmentId: string;
  startLocal: string;
  endLocal: string;
  providerName: string;
  operatoryName: string;
  flowState: string;
  patientName: string;
}

/** The covered appointments a blocked-time refusal carries (409 block_overlaps_appointments / block_overlaps_active_visit), or [] for any other error. */
export const blockOverlapsOf = (body: Record<string, unknown>): BlockOverlap[] => (Array.isArray(body.overlaps) ? (body.overlaps as BlockOverlap[]) : []);
export const removeBlockedTime = (providerId: string, blockId: string) =>
  requestWithCsrf<void>(`/api/config/providers/${providerId}/blocked-time/${blockId}`, "DELETE");

// ---------- Scheduling read model ----------
/** ALV-N035 (D-N35-2): providers of same-name staff get a display-only qualifier (by id; no usernames are added to the scheduling answer). */
export const getSchedulingSnapshot = async () => {
  const snapshot = await request<SchedulingSnapshot>("/api/config/scheduling");
  const labels = distinguishStaffNames(snapshot.providers.map((p) => ({ id: p.providerId, displayName: p.displayName })));
  return { ...snapshot, providers: snapshot.providers.map((p) => ({ ...p, displayName: labels.get(p.providerId) ?? p.displayName })) };
};
