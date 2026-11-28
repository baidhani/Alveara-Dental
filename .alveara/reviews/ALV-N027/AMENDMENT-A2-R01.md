# ALV-N027 Amendment A2 — Independent Review R01

**Decision:** APPROVED

**Reviewed amendment:** Section 0c and the amended expiry/reissue contract in N27-S1-04 of `docs/design/ALV-N027_PRE_IMPLEMENTATION_BRIEF.md`  
**Owner record:** `docs/design/ALV-N027_OWNER_DECISION_RECORD.md`, Addendum 6  
**Scope:** U-047 temporary-password lifecycle only  
**Effect on prior approvals:** `BRIEFING-R03.md` and `AMENDMENT-A1-R02.md` remain approved for every unchanged requirement. Amendment A2 is now authorized for implementation.

## Decision

The product must support two distinct credential operations rather than forcing one mechanism to serve both onboarding and later recovery:

1. **Temporary-password reissue for incomplete onboarding.** An enabled, non-Deployment-Administrator account with `MustChangePassword = true` may receive a replacement `Adjective-Noun-NNN` credential. It expires after 240 hours and still requires the account holder to choose a permanent password.
2. **Password-reset token for recovery.** The existing one-hour, single-use token remains available. It lets the account holder choose a permanent password and does not itself create, clear or extend a temporary credential.

This is the correct product lifecycle. The absence of a reissue route in the current code is not a reason to omit the onboarding operation.

## Approved state transitions

| Starting state | Operation | Result |
|---|---|---|
| New or legacy-linked account, onboarding pending | Account creation | Generated temporary password; `MustChangePassword = true`; expiry = current instant + 240 h |
| Onboarding pending, credential valid or expired | Reissue temporary password | Old credential invalid; new generated credential displayed once; `MustChangePassword` stays true; expiry = reissue instant + 240 h |
| Onboarding pending | Issue password reset | Existing one-hour token is issued; password, forced-change state and temporary expiry do not change |
| Onboarding pending | Successfully complete token reset | User-selected permanent password; `MustChangePassword = false`; temporary expiry cleared |
| Onboarding pending | Successfully complete required first-use change | User-selected permanent password; `MustChangePassword = false`; temporary expiry cleared |
| Established account | Reissue temporary password | Refused with `temporary_password_not_pending`; no state change |
| Established account | Issue/complete password reset | Existing reset-token behavior |

Expiry does not erase the onboarding state. It only prevents the expired credential from authenticating until an administrator reissues it or the account holder completes reset-token recovery.

## Approved security boundary

- New endpoint: `POST /api/auth/{userId}/temporary-password/reissue`.
- It requires authentication, CSRF protection and `IssuePasswordResets`.
- The target must be enabled, onboarding-pending and not the Deployment Administrator.
- Non-administrator callers remain subject to the existing account-target role/permission coverage rules.
- The operation runs under a target-row update lock and atomically replaces the hash, resets the 240-hour expiry, clears lockout, rotates the security stamp, revokes sessions and invalidates outstanding reset tokens.
- Concurrent reissues serialize; only the most recently committed credential remains valid.
- The raw credential is returned once under `Cache-Control: no-store`, never stored in plaintext, never placed in a URL, and never included in logs or audit details.
- `TemporaryPasswordReissued` records only actor id, target id and time. Refusals use stable rule codes and the existing PHI-free refusal convention.
- Deployment Administrator console recovery remains separate and unchanged.

## Approved user experience

Security Administration → User details shows whether initial password setup is pending and the temporary-password expiry. An eligible account offers **Reissue temporary password** with confirmation. Creation and reissue use the same one-time credential panel, which shows the exact expiry in the practice time zone and warns that the value cannot be viewed again.

**Issue password reset** remains a separate action and explains that it creates a one-hour token for choosing a permanent password. The expired sign-in message is:

> This temporary password has expired. Ask an administrator to reissue it or issue a password reset.

Incorrect credentials remain a generic login failure; the application reveals the expired-temporary state only after the supplied password verifies.

## Required proof

The focused tests listed in N27-S1-04 are required, including:

- both creation paths and migration grace-period behavior;
- exact expiry boundaries using the injected clock;
- no state disclosure for an incorrect credential;
- old-credential invalidation and new-credential one-time return;
- eligibility, permission, CSRF and account-target refusals;
- session, security-stamp, lockout and outstanding-token invalidation;
- concurrent reissue behavior;
- separation between token issuance and successful token completion;
- clearing expiry on either successful permanent-password path; and
- secret absence from later responses, URLs, logs and audit details.

No full regression is required for this amendment. The general slice controls, owner approval for runs over five minutes, final frontend breadth and ALV-N028 backend-regression assignment remain unchanged.

This amendment approval does not close ALV-N027, certify its implementation, authorize release or independently authorize a push.

