import { ApiError, isServerUnreachable, requestWithCsrf } from "./authApi";

/**
 * ALV-N033 (U-051, brief sections 5 and 7): administrator-assisted staff MFA reset. The server is the control for every rule (permission, step-up,
 * target rules, recovery state); this module only sends the requests and turns the stable error codes into DentalKeep wording. The recovery code a
 * reset or reissue returns is handed straight to the dialog's memory: it is never stored in the browser, logged, or put in a URL.
 */

/** The reason codes the server accepts (exact enum names, brief 5.1), with their wording. */
export const MFA_RESET_REASONS: { value: string; label: string }[] = [
  { value: "DeviceLostOrStolen", label: "Phone or device lost or stolen" },
  { value: "DeviceReplacedOrReset", label: "Phone or device replaced or reset" },
  { value: "AuthenticatorAppRemoved", label: "Authenticator app removed" },
  { value: "SuspectedCompromise", label: "Suspected compromise" },
];

/** How the administrator confirmed in person who the employee is (brief 5.1). */
export const MFA_VERIFICATION_METHODS: { value: string; label: string }[] = [
  { value: "InPersonPhotoId", label: "In person, with photo ID" },
  { value: "InPersonKnownToAdministrator", label: "In person, known to me" },
];

export interface MfaRecoveryActionInput {
  currentPassword: string;
  mfaCode: string;
  reasonCode: string;
  verificationMethod: string;
}

/** A reset answer: `changed: false` means the account was already in recovery; the code given earlier is still the valid one and none is returned. */
export type MfaResetResult = { changed: true; recoveryCode: string; expiresAtUtc: string } | { changed: false };

export interface MfaReissueResult {
  recoveryCode: string;
  expiresAtUtc: string;
}

export async function resetAccountMfa(userId: string, input: MfaRecoveryActionInput): Promise<MfaResetResult> {
  return requestWithCsrf<MfaResetResult>(`/api/auth/${userId}/mfa/reset`, "POST", input);
}

export async function reissueMfaRecoveryCode(userId: string, input: MfaRecoveryActionInput): Promise<MfaReissueResult> {
  return requestWithCsrf<MfaReissueResult>(`/api/auth/${userId}/mfa/recovery/reissue`, "POST", input);
}

/** The employee's own verification. On success the server has bound THIS browser's new session; the caller re-reads the identity. */
export async function verifyMfaRecovery(code: string): Promise<void> {
  await requestWithCsrf<{ verified: boolean }>("/api/auth/mfa/recovery/verify", "POST", { code });
}

const TARGET_RULES: Record<string, string> = {
  self_mfa_reset: "You cannot reset your own MFA here.",
  deployment_administrator_console_recovery_only: "The Deployment Administrator's MFA can only be recovered at the server console.",
  mfa_reset_requires_deployment_administrator: "Only the Deployment Administrator can reset MFA for an Administrator or the Practice Owner.",
};

const ACTION_ERRORS: Record<string, string> = {
  invalid_request: "Choose a reason and how you verified the employee in person.",
  invalid_current_password: "Your password was not accepted.",
  mfa_required: "Enter the current code from your authenticator app.",
  invalid_mfa_code: "That authenticator code is not correct. Recovery codes are not accepted here.",
  account_locked: "Too many failed attempts. Your account is locked for now; try again later.",
  actor_mfa_required: "Set up your own authenticator app before you reset another account's MFA.",
  mfa_not_enabled: "This account has no active authenticator to reset. Nothing was changed.",
  mfa_recovery_not_required: "This account is no longer in MFA recovery. Nothing was changed. Close this and check the list.",
  admin_guard_busy: "Another administrator change is in progress. Nothing was changed. Try again in a moment.",
  account_not_found: "This account no longer exists. Close this and check the list.",
};

/** The administrator dialogs' message for a refused or failed reset or reissue. */
export function mfaActionErrorMessage(err: unknown): string {
  // a stable code first: admin_guard_busy is a 503 the server decided, not an unreachable server
  if (err instanceof ApiError) {
    if (err.code === "account_target_not_allowed") {
      const rule = typeof err.body.rule === "string" ? err.body.rule : "";
      return TARGET_RULES[rule] ?? "You cannot reset MFA for this account.";
    }
    const known = ACTION_ERRORS[err.code];
    if (known) return known;
  }
  if (isServerUnreachable(err)) {
    // the request may have been carried out before the answer was lost: the list, not a guess, says what happened
    return "The server did not answer, so the result is not known. Close this and check the account's MFA state in the list before you try again.";
  }
  if (err instanceof ApiError && err.status === 403) return "You do not have permission to reset MFA.";
  return "The request could not be completed. Close this and check the account's MFA state in the list.";
}

/** What the employee's recovery screen does with a refused verification. */
export type VerifyOutcome =
  | { kind: "message"; text: string }
  /** the account is no longer gated for this (re-read the identity and let the route guards decide where to go) */
  | { kind: "refresh" };

const VERIFY_ERRORS: Record<string, string> = {
  invalid_request: "Enter the recovery code.",
  mfa_recovery_code_invalid: "That recovery code is not correct. Check it with your administrator and try again. After five wrong attempts the code stops working.",
  mfa_recovery_expired: "That recovery code has expired. Ask your administrator for a new code.",
  mfa_recovery_not_pending:
    "That recovery code can no longer be used here. It may have been replaced, used up by wrong attempts, or already used to start recovery in another session. Ask your administrator for a new code.",
  // a 503 here can also mean the outcome of the commit is unknown, so it never promises the code still works
  mfa_recovery_unavailable: "Recovery could not be completed right now. Try again in a moment. If your code is no longer accepted, ask your administrator for a new code.",
};

export function verifyOutcome(err: unknown): VerifyOutcome {
  if (err instanceof ApiError && (err.code === "mfa_recovery_not_required" || err.code === "password_change_required")) return { kind: "refresh" };
  // a stable code first: mfa_recovery_unavailable is a 503 the server decided, not an unreachable server
  if (err instanceof ApiError && VERIFY_ERRORS[err.code]) return { kind: "message", text: VERIFY_ERRORS[err.code] };
  if (isServerUnreachable(err)) {
    return { kind: "message", text: "The server did not answer. Try again; if your code is no longer accepted, ask your administrator for a new code." };
  }
  return { kind: "message", text: "The code could not be checked. Try again." };
}
