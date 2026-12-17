/**
 * STORY-003 / ALV-003-C01: typed client for the patient API (Controllers/PatientsController).
 * Registration sends an `Idempotency-Key` header: the caller generates one key per registration
 * attempt and reuses it on a retry, so a retried request returns the same patient instead of
 * creating a second one. Every edit echoes back the `rowVersion` it read; a stale one comes back as
 * the shared 409 concurrency-conflict shape (see authApi.isConcurrencyConflict). There is no delete:
 * patients are only inactivated. Reuses authApi's cookie-session + CSRF helpers.
 */
import { ApiError, fetchCsrfToken, request, requestWithCsrf } from "./authApi";

export interface RegisterPatientInput {
  firstName: string;
  middleName: string;
  lastName: string;
  /** yyyy-MM-dd (a calendar date, never a timestamp). */
  dateOfBirth: string;
  sex: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  /** ALV-N025 (F-033): ISO alpha-2; "" = the practice's default country. */
  country: string;
}

export interface PatientRecord extends RegisterPatientInput {
  id: string;
  /** ALV-N025 (PD-21): the 11-digit patient number (MRN); a lookup reference, never identity. */
  mrn: number;
  createdAtUtc: string;
  isActive?: boolean;
  rowVersion?: string;
}

export interface PatientSummary {
  id: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string;
  age: number;
  sex: string | null;
  phone: string;
  city: string;
  state: string;
  isActive: boolean;
  /** ALV-N025 (PD-21): the 11-digit patient number (MRN). */
  mrn: number;
}

export interface PatientLink {
  id: string;
  displayName: string;
  isActive: boolean;
}

export interface HouseholdMember extends PatientLink {
  relationship: string | null;
}

export interface PatientDetail extends RegisterPatientInput {
  id: string;
  /** ALV-N025 (PD-21): the 11-digit patient number (MRN). */
  mrn: number;
  age: number;
  createdAtUtc: string;
  updatedAtUtc: string | null;
  isActive: boolean;
  /** ALV-017-C01: when this record was merged into another (null = never); a merged record cannot be changed or reactivated. */
  mergedAtUtc?: string | null;
  rowVersion: string;
  guarantor: PatientLink | null;
  guaranteeFor: PatientLink[];
  household: { id: string; relationship: string | null; members: HouseholdMember[] } | null;
}

export interface DuplicateCandidate {
  id: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string;
  phone: string;
  email: string | null;
  city: string;
  state: string;
  isActive: boolean;
  reasons: string[];
  exact: boolean;
}

export interface PatientHistoryRow {
  id: string;
  changedAtUtc: string;
  changedByUserId: string | null;
  changeType: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
}

/** Which optional fields this practice requires (ALV-003-C01). `rowVersion` is "" until the practice has saved settings once. */
export interface RegistrationSettings {
  requireEmail: boolean;
  requireSex: boolean;
  rowVersion: string;
  updatedAtUtc: string | null;
}
export interface PatientRequirements {
  requireEmail: boolean;
  requireSex: boolean;
}

export const getRegistrationSettings = (signal?: AbortSignal) => request<RegistrationSettings>("/api/patients/registration-settings", { signal });
export const saveRegistrationSettings = (requireEmail: boolean, requireSex: boolean, rowVersion: string) =>
  requestWithCsrf<RegistrationSettings>("/api/patients/registration-settings", "PUT", { requireEmail, requireSex, rowVersion });

export const HOUSEHOLD_RELATIONSHIPS = ["Self", "Spouse", "Parent", "Child", "Sibling", "Grandparent", "Grandchild", "Other"] as const;

/** ALV-N025 (D-02a): registering anyway sends the acknowledged ids AND the reason; the server refuses one without the other (override_reason_required). */
export async function registerPatient(input: RegisterPatientInput, idempotencyKey: string, acknowledgedDuplicateIds?: string[], overrideReason?: string): Promise<PatientRecord> {
  const csrfToken = await fetchCsrfToken();
  const body = acknowledgedDuplicateIds && acknowledgedDuplicateIds.length > 0 ? { ...input, acknowledgedDuplicateIds, overrideReason } : input;
  return request<PatientRecord>("/api/patients", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
}

export const checkDuplicates = (input: RegisterPatientInput) =>
  requestWithCsrf<{ candidates: DuplicateCandidate[] }>("/api/patients/duplicate-check", "POST", input);

/**
 * U-124 (ALV-N028 preflight, owner ruling 2026-12-13): the search term goes in the request body, never in the URL, where proxies, access logs and browser
 * network logs would keep the patient's name. A read: no CSRF token is needed; the server refuses `q` in the address (400 search_term_in_url).
 */
export function searchPatients(query: string, includeInactive: boolean, signal?: AbortSignal): Promise<PatientSummary[]> {
  return request<PatientSummary[]>("/api/patients/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, includeInactive, take: 25 }),
    signal,
  });
}

/** ALV-N025 (F-032, F-033): the demographic value lists and the practice's default country. */
export interface CodeName { code: string; name: string }
export interface DemographicOptions { sexValues: string[]; usStates: CodeName[]; countries: CodeName[]; defaultCountry: string }
export const getDemographicOptions = (signal?: AbortSignal) => request<DemographicOptions>("/api/patients/demographic-options", { signal });

/** ALV-N025: stored values that are not on their list, for staff to correct (EditPatients). */
export interface DemographicReviewItem { patientId: string; displayName: string; mrn: number; field: "sex" | "state"; value: string }
export interface DemographicReview { items: DemographicReviewItem[]; truncated: boolean }
export const getDemographicReview = (signal?: AbortSignal) => request<DemographicReview>("/api/patients/demographic-review", { signal });

export const getPatient = (id: string, signal?: AbortSignal) => request<PatientDetail>(`/api/patients/${id}`, { signal });
export const getPatientHistory = (id: string, signal?: AbortSignal) => request<PatientHistoryRow[]>(`/api/patients/${id}/history`, { signal });

export const updatePatient = (id: string, input: RegisterPatientInput, rowVersion: string) =>
  requestWithCsrf<PatientRecord>(`/api/patients/${id}`, "PUT", { ...input, rowVersion });
export const setPatientActive = (id: string, isActive: boolean, rowVersion: string) =>
  requestWithCsrf<PatientRecord>(`/api/patients/${id}/active`, "PUT", { isActive, rowVersion });
export const setGuarantor = (id: string, guarantorPatientId: string | null, rowVersion: string) =>
  requestWithCsrf<PatientRecord>(`/api/patients/${id}/guarantor`, "PUT", { guarantorPatientId, rowVersion });
export const setHousehold = (id: string, anchorPatientId: string | null, relationship: string | null, rowVersion: string) =>
  requestWithCsrf<PatientRecord>(`/api/patients/${id}/household`, "PUT", { anchorPatientId, relationship, rowVersion });

/** The per-field messages of a 400 `validation_failed` response (empty for any other error). */
export function fieldErrorsOf(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || err.code !== "validation_failed") return {};
  const raw = err.body.fieldErrors;
  return raw && typeof raw === "object" ? (raw as Record<string, string>) : {};
}

/** The id of the already-registered patient behind a 409 `duplicate_patient` response, if any. */
export function existingPatientIdOf(err: unknown): string | null {
  if (!(err instanceof ApiError) || err.code !== "duplicate_patient") return null;
  return typeof err.body.existingPatientId === "string" ? err.body.existingPatientId : null;
}

/** The candidates behind a 409 `possible_duplicate` or `duplicate_patient` response (empty for any other error). */
export function candidatesOf(err: unknown): DuplicateCandidate[] {
  if (!(err instanceof ApiError) || (err.code !== "possible_duplicate" && err.code !== "duplicate_patient")) return [];
  return Array.isArray(err.body.candidates) ? (err.body.candidates as DuplicateCandidate[]) : [];
}

export const displayName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

/**
 * ALV-N025 (OQ-1): records that an in-application Print button was used for a patient's material (the request, not that paper came out), then the caller opens the
 * browser's print dialog. It NEVER blocks printing: a failure is logged (print_event_failed) and printing goes ahead. Browser printing outside these buttons
 * (Ctrl+P) is not recorded.
 */
export type PrintMaterial = "TreatmentPlanPatientCopy" | "Statement" | "Receipt" | "Prescription" | "ReadableRecord";
export async function recordPrint(patientId: string, materialType: PrintMaterial, resourceId?: string): Promise<void> {
  try {
    await requestWithCsrf<void>(`/api/patients/${patientId}/print-events`, "POST", { materialType, resourceId: resourceId ?? null });
  } catch (err) {
    console.warn("print_event_failed", { materialType, error: err instanceof ApiError ? err.code : "network" });
  }
}
