import { request, requestWithCsrf, fetchCsrfToken } from "./authApi";

/**
 * ALV-N030 (brief sections 4 and 9): first-run setup, the self-service password change, "Add staff member", the legacy-login action and the Practice Owner.
 * Every refusal arrives as an ApiError with the server's stable error code; screens map codes to their own wording.
 */

/** GET /api/setup/status (brief 16.2a): the server's mode. 200 {mode:"setup"|"normal", setupAvailable}; 503 {mode:"installation_incomplete"|"upgrade_required"}. */
export const getSetupStatus = () => request<{ mode?: string; setupAvailable: boolean }>("/api/setup/status", { cache: "no-store" });

/** POST /api/setup/deployment-administrator: the token goes in the JSON body only, never a URL. Every token failure is the same 400 "setup_failed". */
export const completeSetup = (token: string, username: string, password: string) =>
  request<{ id: string; username: string }>("/api/setup/deployment-administrator", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, username, password }),
  });

/** POST /api/auth/password/change: the signed-in person chooses their own password; the session is re-issued. */
export const changeOwnPassword = (currentPassword: string, newPassword: string) =>
  requestWithCsrf<void>("/api/auth/password/change", "POST", { currentPassword, newPassword });

export const WORKING_ROLES = [
  { value: "Dentist", label: "Dentist" },
  { value: "Hygienist", label: "Hygienist" },
  { value: "Assistant", label: "Assistant" },
  { value: "FrontDesk", label: "Front desk" },
  { value: "Billing", label: "Billing" },
  { value: "OfficeManager", label: "Office manager" },
  { value: "Admin", label: "Administrator" },
] as const;

/** The 201 answer of "Add staff member" or the legacy-login action: the temporary password is shown ONCE. A replay answers status "already_created" with no password. */
export interface StaffMemberCreated {
  status?: "already_created";
  staffProfileId: string;
  userAccountId: string;
  username: string;
  role: string;
  /** ALV-N030-C01 (brief 18.4): true when this call also designated the person the Practice Owner (or, on a replay, when they are the owner). */
  practiceOwner?: boolean;
  temporaryPassword?: string;
  /** ALV-N027 (U-047): when the temporary password stops signing in; set with it. */
  temporaryPasswordExpiresAtUtc?: string;
}

async function postWithKey<T>(url: string, body: unknown, idempotencyKey: string): Promise<T> {
  const csrf = await fetchCsrfToken();
  return request<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
}

/**
 * POST /api/config/staff-members: profile and login together. The key is derived from the username, so a retry of the same addition is a replay, not a second person.
 * ALV-N030-C01 (brief 18.4): with practiceOwner the same server transaction also designates the person the Practice Owner - both or neither.
 */
/** ALV-N035 (brief section 3.1): the staff profile fields of "Add staff member". The display name is derived by the server ("First M. Last"). */
export interface NewStaffProfile {
  firstName: string;
  middleInitial: string;
  lastName: string;
  jobTitle: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  emergencyContact: { name: string; relationship: string; phone: string } | null;
}

/** The display name the server derives from the names (for messages before the answer arrives). */
export const derivedDisplayName = (p: Pick<NewStaffProfile, "firstName" | "middleInitial" | "lastName">) => {
  const middle = p.middleInitial.trim().replace(/\.$/, "").toUpperCase();
  return [p.firstName.trim(), middle ? `${middle}.` : "", p.lastName.trim()].filter(Boolean).join(" ");
};

export const addStaffMember = (profile: NewStaffProfile, username: string, role: string, practiceOwner = false, idempotencyKey?: string) =>
  postWithKey<StaffMemberCreated>("/api/config/staff-members", {
    firstName: profile.firstName.trim(), middleInitial: profile.middleInitial.trim() || null, lastName: profile.lastName.trim(), jobTitle: profile.jobTitle.trim(),
    username, role, phone: profile.phone.trim(), email: profile.email.trim() || null, dateOfBirth: profile.dateOfBirth.trim() || null,
    emergencyContact: profile.emergencyContact, practiceOwner,
  }, idempotencyKey ?? `staff-member:${username.trim().toLowerCase()}`);

/** POST /api/config/staff/{id}/legacy-login: a new login for an active staff record created before logins were required. */
export const createLegacyLogin = (staffProfileId: string, username: string, role: string) =>
  postWithKey<StaffMemberCreated>(`/api/config/staff/${staffProfileId}/legacy-login`, { username, role }, `legacy-login:${staffProfileId}:${username.trim().toLowerCase()}`);

export interface PracticeOwner {
  staffProfileId: string;
  displayName: string;
  designatedAtUtc: string;
  method: string;
  /** ALV-N030-C01 (R09-2): sent back by a transfer as its expected designation. */
  designationId: string;
}

/** ALV-N030-C01 (brief 18.5): POST /api/practice-owner/transfer - the Deployment Administrator only; password (and authenticator code when MFA is on), reason and confirmation required. */
export interface TransferPracticeOwnerBody {
  expectedDesignationId: string;
  newOwnerStaffProfileId: string;
  reason: string;
  confirm: boolean;
  currentPassword: string;
  mfaCode: string | null;
  disableFormerOwner: boolean;
}

export const transferPracticeOwner = (body: TransferPracticeOwnerBody, idempotencyKey: string) =>
  postWithKey<{ designationId: string; staffProfileId: string; designatedAtUtc: string; formerOwnerDisabled: boolean; replayed: boolean }>(
    "/api/practice-owner/transfer", body, idempotencyKey);

/** ALV-N030-C01 (brief 18.6): POST /api/recovery/deployment-administrator - the console token goes in the JSON body only. Every token failure is 400 "recovery_failed". */
export const recoverDeploymentAdministrator = (token: string, username: string, newPassword: string) =>
  request<{ username: string; method: "Created" | "Reset" }>("/api/recovery/deployment-administrator", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, username, newPassword }),
  });

export const getPracticeOwner = () => request<{ owner: PracticeOwner | null }>("/api/practice-owner");

/** POST /api/practice-owner/initial: only while no owner has ever been designated (409 owner_already_designated afterwards). */
export const designatePracticeOwner = (staffProfileId: string) =>
  requestWithCsrf<PracticeOwner>("/api/practice-owner/initial", "POST", { staffProfileId, confirm: true });
