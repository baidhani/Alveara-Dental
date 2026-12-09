import type { AdminUserSummary } from "../services/authApi";

/** ALV-N033 (brief 7): the account list's MFA column, from the server's mfaState (a label only). An older server without it falls back to mfaEnabled. */
const MFA_STATE_LABELS: Record<string, string> = {
  Enabled: "Enabled",
  NotSetUp: "Not set up",
  RecoveryCodeIssued: "Recovery code issued",
  RecoveryInProgress: "Recovery in progress",
  RecoveryCodeExpiredOrVoid: "Recovery code expired or void",
};

const RECOVERY_STATES = new Set(["RecoveryCodeIssued", "RecoveryInProgress", "RecoveryCodeExpiredOrVoid"]);

export function mfaStateLabel(user: AdminUserSummary): string {
  if (user.mfaState && MFA_STATE_LABELS[user.mfaState]) return MFA_STATE_LABELS[user.mfaState];
  return user.mfaEnabled ? "Enabled" : "Not set up";
}

export const MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR = "Only the Deployment Administrator can reset MFA for an Administrator or the Practice Owner.";

/** What the signed-in administrator may be offered on one account row. The server checks every rule again; this only decides what is shown. */
export interface MfaRowAction {
  kind: "reset" | "reissue";
  /** set when the action is shown but cannot be used, with the reason to show beside it */
  disabledReason: string | null;
}

export interface MfaActor {
  /** holds ResetAccountMfa */
  canReset: boolean;
  /** the actor's own authenticator is active (the server refuses actor_mfa_required otherwise) */
  actorHasMfa: boolean;
  isDeploymentAdministrator: boolean;
}

/**
 * Brief 7: shown only to holders of the permission who also have MFA; hidden on the actor's own row and on the Deployment Administrator row; disabled
 * with an explanation on Administrator and Practice Owner rows unless the actor is the Deployment Administrator. Reset on accounts with MFA enabled,
 * "Issue new recovery code" on accounts in recovery; nothing on accounts that never set MFA up.
 */
export function mfaRowAction(user: AdminUserSummary, actor: MfaActor, isSelf: boolean, isPracticeOwner: boolean): MfaRowAction | null {
  if (!actor.canReset || !actor.actorHasMfa || isSelf || user.accountKind === "DeploymentAdministrator") return null;
  const state = user.mfaState ?? (user.mfaEnabled ? "Enabled" : "NotSetUp");
  const kind = state === "Enabled" ? "reset" : RECOVERY_STATES.has(state) ? "reissue" : null;
  if (kind === null) return null;
  const protectedTarget = user.role === "Admin" || isPracticeOwner;
  return { kind, disabledReason: protectedTarget && !actor.isDeploymentAdministrator ? MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR : null };
}
