/**
 * ALV-001-C01: thin typed client for the auth/security-administration API. Every call is
 * same-origin cookie auth (credentials: "include" is the default for same-origin fetches, but set
 * explicitly since this can run behind the dev proxy) — no bearer tokens, no client-held secrets.
 * State-changing calls attach the CSRF header the server's double-submit check requires.
 */

export interface AccountResponse {
  id: string;
  username: string;
  role: string;
}

export interface AdminUserSummary {
  id: string;
  username: string;
  role: string;
  isDisabled: boolean;
  mfaEnabled: boolean;
  sessionTimeoutMinutes: number;
  createdAtUtc: string;
  /** ALV-N020 (F-021): the staff profile linked to this account, if any, and whether it is active. */
  linkedStaffDisplayName?: string | null;
  linkedStaffIsActive?: boolean | null;
  /** ALV-N030: "Staff" or "DeploymentAdministrator" (the account-only first-run administrator); absent from older servers. */
  accountKind?: string;
  /** ALV-N030: the account was given a temporary password and has not chosen its own yet. */
  mustChangePassword?: boolean;
  /** ALV-N027 (U-047, Amendment A2): when that temporary password stops signing in (ISO 8601); null once the person has chosen their own. */
  temporaryPasswordExpiresAtUtc?: string | null;
  /** ALV-N033 (brief 7): Enabled | NotSetUp | RecoveryCodeIssued | RecoveryInProgress | RecoveryCodeExpiredOrVoid. A label only: no secret, code or count.
   *  Absent from older servers (then mfaEnabled is shown). */
  mfaState?: string;
}

export interface MyPermissions {
  /** ALV-N027 (D-05): the signed-in account's id; absent from older servers. */
  userId?: string;
  username: string;
  role: string;
  permissions: string[];
  /** ALV-N020-C01: permissions held by this ACCOUNT (never by its role), e.g. ManageLoginPresentation. Absent from older servers. */
  accountPermissions?: string[];
  /** ISO 8601, or null if the server couldn't determine it - the real cookie expiry, not a
   *  client-computed guess (see AuthController.MyPermissions). */
  sessionExpiresAtUtc: string | null;
  /** ALV-N021 A3 (briefing 4.1-1): the practice time zone (canonical IANA id) every instant is shown in; the same for every signed-in user. Missing from a
   *  server older than A3, in which case times show as unavailable (never in the browser's zone). */
  practiceTimeZoneId?: string | null;
  /** ALV-N027 slice 8 (PD-37): the practice screen date format, "MDY" | "YMD" | "DMY"; missing from an older server (read as MDY). */
  practiceDateFormat?: string | null;
  /** ALV-N030: the account must choose its own password before anything else (the server refuses other routes until it does). */
  mustChangePassword?: boolean;
  /** ALV-N027 (N27-S3-10): the account's patient-workspace tab layout ("Grouped" | "AllTabs"); absent from older servers, which means Grouped. */
  workspaceTabLayout?: string;
  /** ALV-N030-C02 (brief 19.5 item 5): a newly created or recovered Deployment Administrator must set up MFA before anything else (the server refuses
   *  other routes with 403 mfa_enrollment_required until it does). Absent from older servers. */
  mustEnrollMfa?: boolean;
  /** ALV-N033: this session must enter an administrator's recovery code first (the server refuses other routes with 403
   *  mfa_recovery_verification_required until it does). Absent from older servers. */
  mustVerifyMfaRecovery?: boolean;
  /** ALV-N030: "Staff" or "DeploymentAdministrator". */
  accountKind?: string;
  /** ALV-N030: this account's staff member is the Practice Owner. */
  isPracticeOwner?: boolean;
  /** ALV-N030: a Practice Owner has been designated for the practice. */
  practiceOwnerExists?: boolean;
  /** ALV-N030-C01 (brief 18.7): whether the owner meets the owner rule, and for "degraded" which conditions fail. */
  practiceOwnerStatus?: "none" | "valid" | "degraded";
  practiceOwnerProblems?: string[];
}

export interface PermissionMatrixEntry {
  role: string;
  permissions: string[];
}

/** ALV-002-C01: shared audit-event shape (GET /api/auth/audit-log), matching
 *  Architecture/Auditing/AuditService.Record's fields - actor, timestamp, action, and
 *  target/entity identity. entityType/reason/correlationId are null for historical rows written
 *  before this story added them. */
export interface AuditLogEntry {
  id: string;
  eventType: string;
  targetUserAccountId: string;
  performedByUserAccountId: string | null;
  details: string;
  timestampUtc: string;
  entityType: string | null;
  reason: string | null;
  correlationId: string | null;
  /** ALV-N025: the people by name (the actor-name rule); targetName only for rows about an account. */
  performedByName?: string | null;
  targetName?: string | null;
  /** ALV-N025 (F-041, BR-02): on a patient-edit row, an opaque reference to its History entry. Never a value: following it needs ViewPatientRecords. */
  historyEntryId?: string | null;
}

/** ALV-N025 (F-150): the audit page's filters. */
export interface AuditLogFilter { eventType?: string; fromUtc?: string; toUtc?: string }

/** ALV-002-C01 R02 (review finding ALV-002-C01-R01-02): the shared conflict-result shape a
 *  mutable-record edit flow's 409 response carries, matching the backend's
 *  ConcurrencyConflictException.ToProblem() exactly. */
export interface ConcurrencyConflictProblem {
  error: "concurrency_conflict";
  entityType: string;
  entityId: string;
}

export interface MfaEnrollmentResult {
  base32Secret: string;
  /** ALV-N030-C02: the otpauth:// provisioning link (holds the secret; never stored or logged). */
  otpauthUri: string;
  /** ALV-N030-C02: the server-generated QR picture of otpauthUri, as SVG text (shapes only). */
  qrSvg: string;
  recoveryCodes: string[];
}

export class ApiError extends Error {
  status: number;
  code: string;
  /** The full parsed error body, for endpoint-specific fields (e.g. login's lockedUntilUtc). */
  body: Record<string, unknown>;

  constructor(status: number, code: string, message: string, body: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

async function parseErrorBody(res: Response): Promise<{ error: string; message?: string; body: Record<string, unknown> }> {
  try {
    const body = (await res.json()) as Record<string, unknown>;
    return { error: (body.error as string) ?? "unknown_error", message: body.message as string | undefined, body };
  } catch {
    return { error: "unknown_error", body: {} };
  }
}

// ALV-N009: any authenticated call can discover mid-session that the cookie is no longer valid
// (expired, or revoked server-side) - not just the initial permissions check. AuthContext
// registers a handler here so a 401 from ANY call (not only getMyPermissions) can transition the
// shell to signed-out immediately, rather than leaving stale protected UI on screen until the
// next unrelated re-render happens to call refresh().
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/** For a caller that makes its own request (an upload that reports progress) and so cannot use <see cref="request"/>: a 401 from it must still sign the user out the same way. */
export function reportUnauthorized(): void {
  onUnauthorized?.();
}

export async function request<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const res = await fetch(input, { credentials: "include", ...init });
  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    const { error, message, body } = await parseErrorBody(res);
    throw new ApiError(res.status, error, message ?? `Request failed with status ${res.status}.`, body);
  }
  if (res.status === 204) return undefined as T;
  // Some endpoints (e.g. mfa/confirm, logout) return 200 with an empty body rather than 204 -
  // reading as text first avoids res.json() throwing "Unexpected end of JSON input" on those.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function fetchCsrfToken(): Promise<string> {
  const body = await request<{ token: string }>("/api/auth/csrf-token");
  return body.token;
}

export async function requestWithCsrf<T>(url: string, method: string, body?: unknown): Promise<T> {
  const csrfToken = await fetchCsrfToken();
  return request<T>(url, {
    method,
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** A 202 from the server means "password verified, MFA code required next" — not a failure. */
export interface MfaRequiredResult {
  mfaRequired: true;
  challengeToken: string;
}

/** ALV-N020 (F-014): sign-in never waits forever. */
export const LOGIN_TIMEOUT_MS = 15_000;

/**
 * ALV-N020 (F-014, F-155): true when a failure means "the server could not be reached or could not answer", not "the server decided": a network error or
 * timeout (no response at all), a 502/503/504 from the dev proxy or a gateway, or a 500 whose body is not the API's JSON error shape (what a proxy
 * returns when the API process is down). A 500 that carries the API's own JSON error is a server problem, reported as such by the caller.
 */
export function isServerUnreachable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return true;
  if (err.status === 502 || err.status === 503 || err.status === 504) return true;
  return err.status === 500 && err.code === "unknown_error";
}

export async function login(username: string, password: string): Promise<AccountResponse | MfaRequiredResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), password }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (res.status === 202) {
    const body = (await res.json()) as { challengeToken: string };
    return { mfaRequired: true, challengeToken: body.challengeToken };
  }
  if (!res.ok) {
    const { error, message, body } = await parseErrorBody(res);
    throw new ApiError(res.status, error, message ?? `Login failed with status ${res.status}.`, body);
  }
  return (await res.json()) as AccountResponse;
}

export async function completeMfaChallenge(challengeToken: string, code: string): Promise<AccountResponse> {
  return request<AccountResponse>("/api/auth/mfa/challenge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeToken, code }),
  });
}

export async function completePasswordReset(userId: string, token: string, newPassword: string): Promise<void> {
  await request<void>("/api/auth/reset-password/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, token, newPassword }),
  });
}

export async function logout(): Promise<void> {
  await requestWithCsrf<void>("/api/auth/logout", "POST");
}

/** Returns null (never throws) for "not signed in" — a 401 here is an expected, ordinary state,
 *  not an error condition the caller needs to catch. */
export async function getMyPermissions(): Promise<MyPermissions | null> {
  try {
    return await request<MyPermissions>("/api/auth/permissions");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function listUsers(): Promise<AdminUserSummary[]> {
  return request<AdminUserSummary[]>("/api/auth/users");
}

export async function changeRole(userId: string, role: string): Promise<AccountResponse> {
  return requestWithCsrf<AccountResponse>(`/api/auth/${userId}/role`, "PUT", { role });
}

export async function setEnabled(userId: string, enabled: boolean): Promise<void> {
  await requestWithCsrf<void>(`/api/auth/${userId}/enabled`, "PUT", { enabled });
}

export async function issuePasswordReset(userId: string): Promise<{ token: string }> {
  return requestWithCsrf<{ userId: string; token: string }>(`/api/auth/${userId}/reset-password`, "POST");
}

/** ALV-N027 (N27-S3-10): saves the signed-in account's own workspace tab layout (the server takes the account from the session). */
export async function saveWorkspaceTabLayout(layout: string): Promise<{ workspaceTabLayout: string }> {
  return requestWithCsrf<{ workspaceTabLayout: string }>("/api/auth/preferences/workspace-tab-layout", "PUT", { layout });
}

/** ALV-N027 (Amendment A2): a new temporary password for an account still awaiting its first password change. Shown once; never stored in the browser. */
export async function reissueTemporaryPassword(userId: string): Promise<{ temporaryPassword: string; temporaryPasswordExpiresAtUtc: string }> {
  return requestWithCsrf<{ userId: string; temporaryPassword: string; temporaryPasswordExpiresAtUtc: string }>(`/api/auth/${userId}/temporary-password/reissue`, "POST");
}

export async function revokeSessions(userId: string): Promise<void> {
  await requestWithCsrf<void>(`/api/auth/${userId}/revoke-sessions`, "POST");
}

export async function setSessionTimeout(userId: string, sessionTimeoutMinutes: number): Promise<void> {
  await requestWithCsrf<void>(`/api/auth/${userId}/session-timeout`, "PUT", { sessionTimeoutMinutes });
}

export async function getPermissionMatrix(): Promise<PermissionMatrixEntry[]> {
  return request<PermissionMatrixEntry[]>("/api/auth/permission-matrix");
}

/** ALV-002-C01 R03: the window the audit viewer asks for. Equals the server's maximum
 *  (AuthController.GetAuditLog clamps `take` to 500; its default is only 100), and the page's
 *  visible description is generated from this same constant so the two cannot drift apart. */
export const AUDIT_LOG_WINDOW = 500;

/** ALV-002-C01: most-recent-first, explicitly requesting AUDIT_LOG_WINDOW rows. */
export async function getAuditLog(filter: AuditLogFilter = {}): Promise<AuditLogEntry[]> {
  const q = new URLSearchParams({ take: String(AUDIT_LOG_WINDOW) });
  if (filter.eventType) q.set("eventType", filter.eventType);
  if (filter.fromUtc) q.set("fromUtc", filter.fromUtc);
  if (filter.toUtc) q.set("toUtc", filter.toUtc);
  return request<AuditLogEntry[]>(`/api/auth/audit-log?${q.toString()}`);
}

/** ALV-N025 (F-150): the event types present in the log, for the filter. */
export async function getAuditEventTypes(): Promise<string[]> {
  return request<string[]>("/api/auth/audit-log/event-types");
}

/** ALV-002-C01 R02: true if `err` is a 409 carrying the shared concurrency-conflict shape - the
 *  one place every future mutable-record edit flow checks before rendering the reusable
 *  `ConcurrencyConflictBanner` (see components/ConcurrencyConflictBanner.tsx). */
export function isConcurrencyConflict(err: unknown): err is ApiError & { body: ConcurrencyConflictProblem } {
  return err instanceof ApiError && err.status === 409 && err.body.error === "concurrency_conflict";
}

/** currentPassword is required only when replacing an already-active MFA factor - the server
 *  rejects with current_password_required if it's needed and missing. */
export async function enrollMfa(currentPassword?: string): Promise<MfaEnrollmentResult> {
  return requestWithCsrf<MfaEnrollmentResult>("/api/auth/mfa/enroll", "POST", { currentPassword: currentPassword ?? null });
}

export async function confirmMfa(code: string): Promise<void> {
  await requestWithCsrf<void>("/api/auth/mfa/confirm", "POST", { code });
}
