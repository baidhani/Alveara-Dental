import { describe, it, expect } from "vitest";
import type { AdminUserSummary } from "../services/authApi";
import { MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR, mfaRowAction, mfaStateLabel } from "./mfaRecoveryRules";

// ALV-N033 (brief 7): the MFA column's labels and which action a row offers. Presentation only; the server re-checks every rule.

function user(fields: Partial<AdminUserSummary>): AdminUserSummary {
  return { id: "u1", username: "hyg", role: "Hygienist", isDisabled: false, mfaEnabled: true, sessionTimeoutMinutes: 30, createdAtUtc: "2026-01-01T00:00:00Z",
    linkedStaffDisplayName: "Hana Hyg", accountKind: "Staff", mfaState: "Enabled", ...fields };
}

const admin = { canReset: true, actorHasMfa: true, isDeploymentAdministrator: false };
const deploymentAdmin = { ...admin, isDeploymentAdministrator: true };

describe("mfaStateLabel", () => {
  it.each([
    ["Enabled", "Enabled"],
    ["NotSetUp", "Not set up"],
    ["RecoveryCodeIssued", "Recovery code issued"],
    ["RecoveryInProgress", "Recovery in progress"],
    ["RecoveryCodeExpiredOrVoid", "Recovery code expired or void"],
  ])("%s reads %s", (state, label) => expect(mfaStateLabel(user({ mfaState: state }))).toBe(label));

  it("falls back to mfaEnabled for an older server or an unknown value", () => {
    expect(mfaStateLabel(user({ mfaState: undefined, mfaEnabled: true }))).toBe("Enabled");
    expect(mfaStateLabel(user({ mfaState: undefined, mfaEnabled: false }))).toBe("Not set up");
    expect(mfaStateLabel(user({ mfaState: "Something", mfaEnabled: false }))).toBe("Not set up");
  });
});

describe("mfaRowAction", () => {
  it("offers Reset MFA on a staff account with MFA enabled", () => {
    expect(mfaRowAction(user({}), admin, false, false)).toEqual({ kind: "reset", disabledReason: null });
  });

  it.each(["RecoveryCodeIssued", "RecoveryInProgress", "RecoveryCodeExpiredOrVoid"])("offers Issue new recovery code in %s", (state) => {
    expect(mfaRowAction(user({ mfaState: state, mfaEnabled: false }), admin, false, false)).toEqual({ kind: "reissue", disabledReason: null });
  });

  it("offers nothing on an account that never set MFA up", () => {
    expect(mfaRowAction(user({ mfaState: "NotSetUp", mfaEnabled: false }), admin, false, false)).toBeNull();
  });

  it("is hidden without the permission, without the actor's own MFA, on the actor's own row and on the Deployment Administrator row", () => {
    expect(mfaRowAction(user({}), { ...admin, canReset: false }, false, false)).toBeNull();
    expect(mfaRowAction(user({}), { ...admin, actorHasMfa: false }, false, false)).toBeNull();
    expect(mfaRowAction(user({}), admin, true, false)).toBeNull();
    expect(mfaRowAction(user({ accountKind: "DeploymentAdministrator", role: "Admin" }), deploymentAdmin, false, false)).toBeNull();
  });

  it("is disabled with the reason on Administrator and Practice Owner rows unless the actor is the Deployment Administrator", () => {
    expect(mfaRowAction(user({ role: "Admin" }), admin, false, false)).toEqual({ kind: "reset", disabledReason: MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR });
    expect(mfaRowAction(user({ role: "Dentist" }), admin, false, true)).toEqual({ kind: "reset", disabledReason: MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR });
    expect(mfaRowAction(user({ role: "Admin", mfaState: "RecoveryCodeIssued" }), admin, false, false))
      .toEqual({ kind: "reissue", disabledReason: MFA_RESET_NEEDS_DEPLOYMENT_ADMINISTRATOR });
    expect(mfaRowAction(user({ role: "Admin" }), deploymentAdmin, false, true)).toEqual({ kind: "reset", disabledReason: null });
  });
});
