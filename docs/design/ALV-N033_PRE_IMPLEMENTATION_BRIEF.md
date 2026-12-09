# ALV-N033 Pre-Implementation Brief: Administrator-Assisted Staff MFA Reset

**Status:** Revision 4, APPROVED for a documentation-only commit by the review of 2026-12-09, with its two wording clarifications applied (a 503 after an unknown commit outcome; the application stays stopped during the rollback-eligibility check). ALV-N033 stays `PLANNED`; the regression amendment, implementation and test runs each need separate approval.

**Story:** ALV-N033, plan item 64a. Status `PLANNED`, acceptance placeholder 0/0 until approval.

**Source finding:** U-051 (`docs/stabilization/UNASSIGNED_FINDINGS.md`).

**Owner decisions:**
- the original ruling of 2026-11-26 and the story-assignment addendum of 2026-12-09, both in `docs/design/ALV-N027_OWNER_DECISION_RECORD.md`;
- the briefing-scope Go of 2026-12-09;
- the revision 1 rulings D-1 to D-5;
- the revision 2 rulings D-6 to D-8.

**Dependencies:** ALV-N027, ALV-N030-C01, ALV-N030-C02 (all COMPLETE).

**Order:** ALV-N027 → **ALV-N033** → ALV-N029 → ALV-N028.

## 0. Rulings and changes

### 0.1 Rulings carried in

| Id | Ruling |
|---|---|
| D-1 | Dedicated `ResetAccountMfa` (AdminOnly: never grantable, never delegable). The actor needs password step-up **and** an active authenticator for this action only; the general MFA policy is unchanged. |
| D-2 | Deployment Administrator targets stay on console recovery. Resetting the Practice Owner or any other Administrator requires the Deployment Administrator. Ordinary Administrators may reset eligible non-administrator staff. |
| D-3 | Structured reason code (and identity-verification method). No free text. |
| D-4 | An already-reset state answers `{changed:false}` with no duplicate success audit, and takes precedence over the no-MFA refusal. Pending-only enrolment is defined. |
| D-5 | Supported through a **separate owner amendment limited to ALV-N033**. All focused security and browser proof stays mandatory. |
| D-6 | **Option A:** the password is kept. |
| D-7 | 24-hour issuance window, single use, five failed attempts. |
| D-8 | One handoff table and one migration. The scope note is approved: the durable flag `MfaRecoveryRequired` is in the same migration. |
| D-9 | The binding lasts 30 minutes, or until the bound session ends, whichever comes first. |
| D-10 | A lost verify response or lost bound session is recovered by administrator reissue. |

### 0.2 Changes from revision 2

| Review item | Revision 3 |
|---|---|
| 1. Verification unlocked the whole account | §4.4: verification **binds** enrolment to the one session the server issues in the verify response (`sid` claim). Every other session, including a later password-only sign-in, stays blocked after `VerifiedAtUtc`. The binding lapses after 30 minutes (D-9) or when that session ends. Recovery from a lost session or response is an administrator reissue. The two-session case is tested. |
| 2. Gate keyed on an *open* handoff | §4.1: a durable account flag `MfaRecoveryRequired` drives the gate. It is set by the reset and cleared only by an enrolment confirmed in the bound session. Expired, voided, lapsed and missing handoff records all keep the gate closed. Reissue is allowed from every one of those states (§5.3). |
| 3. Reset and reissue mixed | §5: two separate routes. A reset on an account already in recovery answers `{changed:false}` and leaves the first code valid; two concurrent first resets create exactly one handoff. Reissue is its own explicit action, with fresh step-up and its own audit event. |
| 4. Server slice order and `MustChangePassword` | §11: all server protections ship in one slice. The reset and reissue routes are registered only in the same commit as the gate, the verify route and the service checks, and a test pins this. §4.6 defines the flow with `MustChangePassword` set, with tests. |
| Schema detail (within D-8) | The one migration adds the handoff table **and** the `MfaRecoveryRequired` column on `UserAccounts` (approved in the revision 3 review). |

### 0.3 Changes from revision 3

| Review point | Revision 4 |
|---|---|
| 1. The binding must be committed before the cookie is issued | §4.4 step 2: the verify transaction itself creates the session row with a server-chosen id, writes it as `BoundSessionId`, consumes the code and revokes the old sessions, and commits. Only then is a cookie signed for that exact id, through a new strict issuer that never issues a cookie without a committed row. If the commit fails, there is no cookie and the code is not consumed. Enrolment checks require the bound session's row to exist and be open. New tests: a failed session-row write, and a missing or ended bound session. |
| 2. Reissue must clear pending enrolment | §5.3: reissue also clears `PendingMfaSecretProtected` and deletes pending recovery codes. The next bound session must start enrolment afresh before it can confirm. Test: reissue after enrolment has started. |
| 3. Rollback during active recovery | New §4.7: the migration's `Down` refuses (THROW) while any account is in recovery or any handoff is current. A binary-only rollback to an older application is unsupported while recovery is pending, because the older application cannot enforce the restriction. The supported procedure is documented. The rollback test covers an account with the flag set. |

## 1. Problem

A staff member who loses both the authenticator and every recovery code is locked out for good.

- The user cannot turn MFA off.
- No administrator can reset another account's MFA.
- Console recovery (ALV-N030-C01) serves only the Deployment Administrator.

Recovery codes stay the only self-service method until this story closes.

**The risk to avoid:** after a reset, someone who knows only the employee's password, or who holds another session, must not be able to enrol an authenticator.

## 2. What exists (code survey at `f898b49`)

| Mechanism | Where | Relevance |
|---|---|---|
| Account MFA state: `MfaEnabled`, `MfaSecretProtected`, `PendingMfaSecretProtected`, `MustEnrollMfa`, `SecurityStamp` | `IdentityEntities.cs` | changed by a reset |
| Recovery codes | `MfaRecoveryCodes` | deleted by a reset |
| Session identity | `SessionCookies.IssueAsync` picks its own `sid`, writes the `AuditSessions` row in its **own** save, and **issues the cookie even if that row write fails** (logged as `audit_session_write_failed`). `SessionIdOf(user)` reads the `sid` claim; the cookie also carries `security_stamp`. | the binding key; not safe as-is for binding (§4.4 step 2) |
| Session end | `BumpSecurityStamp` + `AuditSessionStore.RevokeOpenAsync` | ends every open session |
| MFA login challenge | `MfaChallenge` carries the `SecurityStamp` it was issued under | a stamp rotation must void it; the survey confirms that completion checks the stamp, and a test is required either way |
| Gates, in order (`Program.cs`) | `PasswordChangeGateMiddleware` (line 467), then `MfaEnrollmentGateMiddleware` (line 468); both read flags that the cookie check puts in `HttpContext.Items` | §4.6 |
| Enrolment start | `BeginMfaEnrollmentAsync`: an untracked read, then an **unconditional** write of `PendingMfaSecretProtected` and the pending recovery codes | race, §5.5 |
| Enrolment confirm | `ConfirmMfaEnrollmentAsync`: promotes only `WHERE PendingMfaSecretProtected = <value read>`, rotates the stamp, and the controller re-issues the cookie (a new `sid`) | §4.4 step 5 |
| Step-up | `ReauthenticateAsync` and `ReauthenticateMfaAsync`; the missing-versus-wrong behaviour is listed in §6 | §6 |
| Filter refusals | `RequirePermission` (403) and `RequireCsrfToken` answer before the action and write no audit row | §6 |
| Target rules | `ApplyTargetRulesAsync`, `RefuseAsync` (rollback, then a refusal row with ids and rule only) | refusals |
| Guards | `AdminAvailabilityGuard.AcquireAsync`, `PracticeOwnerGuard.IsOwnerAccountAsync`, `LoadLockedAsync` (UPDLOCK) | lock order |
| One-time token pattern | `SetupToken`: random value, SHA-256 stored, atomic failure count that voids | the handoff code |

## 3. Who can reset whom

### 3.1 Permission and actor condition (D-1)

- **Permission:** `ResetAccountMfa` is appended last to `Permission` and added to `PermissionProtection.AdminOnly`. Tests prove that a policy override and a delegation row naming it are refused.
- **Actor condition:** the actor must have an active authenticator, or the request gets 403 `actor_mfa_required`. This is checked explicitly, because `ReauthenticateMfaAsync` returns silently for an actor without MFA.
- **Step-up:** the current password, then a current authenticator code (recovery codes refused).
- **Order:** all of this runs before any target lookup.

The same conditions apply to **reset** and **reissue**.

### 3.2 Target rules (D-2)

Checked in the transaction, after step-up, on the locked target row:

| Target | Actor allowed | Refusal (403 `account_target_not_allowed`) |
|---|---|---|
| The actor's own account | nobody | rule `self_mfa_reset` |
| The Deployment Administrator | nobody; console recovery only | rule `deployment_administrator_console_recovery_only` |
| The active Practice Owner's login | the Deployment Administrator only | rule `mfa_reset_requires_deployment_administrator` |
| Any other Administrator | the Deployment Administrator only | rule `mfa_reset_requires_deployment_administrator` |
| A non-administrator staff login | any Administrator holding the permission | — |
| A disabled account | as its role allows; its enabled state does not change | — |

## 4. Recovery state and handoff

### 4.1 Durable state (review item 2)

- **The flag:** a new column `UserAccounts.MfaRecoveryRequired` (bit, default 0).
- **Set:** only by a reset.
- **Cleared:** only by an enrolment confirmed in the bound session (§4.4), in the same guarded update that promotes the new secret.
- **What it drives:** the recovery gate (§4.5) and the service checks.
- **Not a predicate on the handoff rows:** so an expired, voided, lapsed or missing record cannot reopen the account.

### 4.2 Handoff records (D-8)

The table `MfaRecoveryHandoffs` has these columns:
- `Id`, `UserAccountId`, `CodeHash`;
- `IssuedAtUtc`, `ExpiresAtUtc`, `IssuedByUserAccountId`;
- `ReasonCode`, `VerificationMethod`, `Kind` (`Reset` | `Reissue`);
- `FailedAttempts`;
- `VerifiedAtUtc`, `BoundSessionId`, `BindingExpiresAtUtc`;
- `CompletedAtUtc`;
- `VoidedAtUtc`, `VoidReason` (`attempts` | `reissued`).

**Constraint:** a filtered unique index allows at most one **current** handoff per account (not completed, not voided).

**Migration:** one migration adds this table, its index, and the column from §4.1. It comes with the standard rollback test and its `RealMigrationInventory` entry.

### 4.3 The code (D-7)

- 12 characters from a 32-character ambiguity-free alphabet, in three groups of four, about 60 bits, from a cryptographic RNG.
- Stored as SHA-256 only.
- Returned once to the administrator with `no-store`. It is never logged or audited, and never sent by email or message.
- Valid for 24 hours from issue, single use; five failed attempts void it.

**Derived handoff states** (computed from the row at the injected clock):

| State | Meaning |
|---|---|
| **Issued** | not verified, not expired, not voided |
| **Expired** | not verified, past `ExpiresAtUtc` |
| **Voided** | voided by the fifth failure or by a reissue |
| **Bound** | verified, binding not expired, and the bound session's `AuditSessions` row exists and is open |
| **Lapsed** | verified, but the binding has expired, or the bound session's row is ended or missing |
| **Completed** | enrolment confirmed in the bound session |

### 4.4 Verification binds one session (review item 1)

1. **Sign-in.** The employee signs in with the password. There is no MFA challenge, because MFA is off. The session is under the recovery gate.
2. **Verify: commit the binding first, then issue the cookie** (review point 1). `POST /api/auth/mfa/recovery/verify` with `{ code }` (CSRF, rate limit `AuthAttempts`, `no-store`).

   **a. One database transaction:**
   1. The server generates the new session id `S`, the issue time and the deadline. Nothing has been sent yet.
   2. A conditional update consumes the code: it sets `VerifiedAtUtc`, `BoundSessionId = S` and `BindingExpiresAtUtc = now + 30 minutes` (D-9), only `WHERE` the handoff is still Issued and the code hash matches. If it affects 0 rows, the verify fails as in §5.4.
   3. Rotate the security stamp, and close every open `AuditSessions` row of the account as Revoked, through the existing `RevokeOpenAsync`.
   4. **Insert the `AuditSessions` row for `S` inside this same transaction.** This is not the issuer's separate save. A failure here fails the whole transaction.
   5. Audit `MfaRecoveryVerified`, with the handoff id and `S` only.
   6. Commit.

   **b. Only after a successful commit:** sign the cookie for exactly `S`, with the new stamp and the same deadline. This uses a new strict issuer, `SessionCookies.IssueForCommittedSessionAsync(http, account, S, expiresAtUtc)`. It takes a session id whose row is already committed and **never** writes a row or falls back. The existing `IssueAsync` and its "issue anyway" behaviour stay unchanged for ordinary sign-in.

   **c. Failure handling:**
   - **The transaction is known to have rolled back** (including a failed session-row insert): the code is not consumed, no stamp rotates, no session is revoked, and **no cookie is issued**. The answer is 503 `mfa_recovery_unavailable`, logged with its error class. The attempt counter is unchanged, and the employee may retry with the same code.
   - **The commit outcome is unknown** (for example, the connection drops during commit): no cookie is issued, and the answer is the same 503. The response does **not** promise that the code is still valid. If the commit did happen, the handoff is Bound to a session no client holds, and recovery is by administrator reissue (D-10).
   - **The commit succeeds but the response is lost:** the client never receives the cookie for `S`. Its old cookie is already invalid (stamp rotated), and the handoff is Bound to a session no client holds. Recovery is by reissue (D-10).
   - **The cookie write itself fails after the commit:** this is the same as a lost response.
3. **Who may enrol.** Enrolment start and confirm are allowed **only** when all of these hold:
   - the request's `sid` equals `BoundSessionId`;
   - the binding has not expired;
   - `MfaRecoveryRequired` is set;
   - the `AuditSessions` row for `BoundSessionId` **exists and is open** (not ended, revoked or expired).

   A missing or ended bound-session row is refused with 409 `mfa_recovery_verification_required`, at both the gate and the service. The handoff then counts as **Lapsed**.
4. **Every other session stays blocked,** including a later password-only sign-in, even though `VerifiedAtUtc` is set. Such a session reaches the recovery gate and its screen says "Recovery is in progress in another session; ask your administrator for a new code if that was not you." Its verify attempts get 409 `mfa_recovery_not_pending`, because the handoff is no longer Issued.
5. **Confirm.** The existing guarded update also:
   - clears `MfaRecoveryRequired`;
   - sets the handoff's `CompletedAtUtc`, conditional on the handoff still being Bound to this `sid`;
   - rotates the stamp.

   The controller re-issues the cookie as it does today. Recovery is then complete.

**Binding ends** when:
- 30 minutes pass (D-9);
- the bound session ends (logout, idle timeout or stamp rotation);
- the administrator reissues.

After that the handoff is **Lapsed**, the gate stays closed, and only a reissue opens a new path.

**Lost response or lost session:**
- If the verify response never arrives, the code was consumed but the client holds no bound cookie. The employee cannot continue and asks for a reissue (§5.3).
- A lost bound session is handled the same way.

This deliberately avoids a second "resume" credential.

### 4.5 The recovery gate

- **Implementation:** extend `MfaEnrollmentGateMiddleware` (or add a sibling registered immediately after it). The cookie check adds three things to the query it already makes: `MfaRecoveryRequired`, the current handoff's binding (`BoundSessionId`, `BindingExpiresAtUtc`), and whether the bound session's `AuditSessions` row is open.
- **If the request's session is the live bound session:** the existing enrolment-gate route set applies (permissions, csrf-token, `mfa/enroll`, `mfa/confirm`, logout).
- **Otherwise:** a frozen recovery route set applies (`GET /api/auth/permissions`, `GET /api/auth/csrf-token`, `POST /api/auth/mfa/recovery/verify`, `POST /api/auth/logout`). Everything else gets 403 `mfa_recovery_verification_required`, with one gate row per session, as the existing gate does.
- **Defence in depth:** `BeginMfaEnrollmentAsync` and `ConfirmMfaEnrollmentAsync` take the caller's `sid` and repeat the binding check in the service. They refuse with 409 `mfa_recovery_verification_required`, so the middleware is not the only control.

### 4.6 `MustChangePassword` (review item 4)

The gates already run in this order: password-change gate, then enrolment/recovery gate.

- With `MustChangePassword`, only `password/change` (and the other routes marked `[AllowedWhilePasswordChangeRequired]`) answer.
  - The verify route is **not** in that set.
  - The password change re-issues the session under a new stamp, **before** any verification.
- After the password change, the session is under the recovery gate; verification and enrolment then follow §4.4.
- The bound session cannot change the password, because `password/change` is not in the enrolment route set. A password change therefore cannot rotate away the binding mid-enrolment.
- **No bypass:** none of the password-change routes enrol, and none of the recovery routes change the password.
- **No dead end:** the password gate always clears first, then the recovery gate.
- **Tests:** a reset target with `MustChangePassword` signs in, is refused on verify (`password_change_required`), changes the password, verifies, enrols and reaches the app. A second session opened after verification is still blocked.
- An administrator-issued temporary-password reissue on an account in recovery does not clear `MfaRecoveryRequired` (tested).

### 4.7 Rollback during active recovery (review point 3)

**Why rollback is dangerous mid-recovery.**
- After a reset, the account has `MfaEnabled = false` and `MustEnrollMfa = true`. The recovery restriction lives only in `MfaRecoveryRequired` and the handoff table.
- An application without ALV-N033 ignores both. Its enrolment gate (ALV-N030-C02) would let a **password-only** session enrol: exactly the gap this story closes.
- So no rollback path may leave such an account under an older application.

**Schema rollback: refused while recovery is pending.**
- The migration's `Down` first runs a guard. If any `UserAccounts.MfaRecoveryRequired = 1` row exists, **or** any current handoff (not completed, not voided), it raises `THROW <next free 513xx code>` with the count of affected accounts and **no** account names. This follows the repository's existing refused-`Down` pattern (for example 51290). The rollback stops, and nothing is dropped.
- With no account in recovery, `Down` drops the table, its index and the column normally.

**Binary-only rollback (older application on the newer schema): unsupported while recovery is pending.**
- The older application cannot read the flag, so it cannot be made to enforce it, and this story cannot change released older code.
- The rule is therefore documented and checked where we control it:
  - ALV-N013's upgrade and rollback runbook must check for pending recoveries before any application rollback;
  - System Status shows the count of accounts in recovery;
  - this brief records the rule for ALV-N013's acceptance.
- **Startup protection is not available.** The current startup check (ACCT S18) classifies pending migrations as `UpgradeRequired`, but an older binary meeting a *newer* schema is not detected today. The survey confirms this. Adding detection belongs to ALV-N013's lifecycle work and is not claimed here.

**The application stays stopped during the eligibility check.** The newer application is stopped before the rollback-eligibility check and stays stopped throughout it. The older binary may start **only** after one of these:
- the check confirms no account has `MfaRecoveryRequired` set and no handoff is current;
- a verified pre-upgrade restore has completed.

The ALV-N013 runbook owns this operational check. This story supplies the System Status count and the guarded `Down`.

**Supported procedure when a rollback is needed.**
1. List the accounts in recovery (System Status count; the administrator account list shows "Recovery in progress").
2. Either complete each recovery (the employee verifies in person and enrols, which clears the flag), **or** restore the verified pre-upgrade backup, under ALV-N013's recovery rule "restore the verified backup; never invent a reversal". A restore brings back each account's state from **before** the reset, including its old factor.
3. Only then roll back.

There is no "cancel recovery" action. One would reopen password-only enrolment, so it is out of scope.

**Tests:**
- the rollback test runs `Down` with one account in recovery and proves the THROW and that schema and data are unchanged;
- with no account in recovery, `Down` and a re-`Up` succeed;
- a current handoff without the flag (a data anomaly) also blocks `Down`;
- the `RealMigrationInventory` entry classifies this as a refused-rollback migration.

## 5. Administrator actions

### 5.1 Common to reset and reissue

- **Route conditions:** `[Authorize]`, `[RequirePermission(ResetAccountMfa)]`, `[RequireCsrfToken]`, rate limit `AuthAttempts`, `no-store`.
- **Body:** `{ currentPassword, mfaCode, reasonCode, verificationMethod }`.
- **`reasonCode`, one of:** `DeviceLostOrStolen`, `DeviceReplacedOrReset`, `AuthenticatorAppRemoved`, `SuspectedCompromise`.
- **`verificationMethod`, one of:** `InPersonPhotoId`, `InPersonKnownToAdministrator`.
- **Processing order:**
  1. actor condition;
  2. step-up;
  3. transaction with lock order: `AdminAvailabilityGuard`, then the designation, then `LoadLockedAsync` on the target;
  4. target rules;
  5. state.

### 5.2 Reset: `POST /api/auth/{userId}/mfa/reset`

| # | Target state (evaluated in order) | Result |
|---|---|---|
| 1 | `MfaRecoveryRequired` is set, whatever the handoff state | 200 `{changed:false}`. No code, no audit, nothing touched: **the first code stays valid**. |
| 2 | `MfaEnabled` | **Reset**, 200 `{changed:true, recoveryCode, expiresAtUtc}`: the effects below. |
| 3 | Neither, including pending-only enrolment | 409 `mfa_not_enabled`, refusal row. Pending material untouched; `MustEnrollMfa` and `MfaRecoveryRequired` not set. That user is not locked out: starting enrolment again replaces the pending set. |

**Reset effects (one transaction):**
- **Account fields:**
  - `MfaEnabled = false`;
  - `MfaSecretProtected = null`;
  - `PendingMfaSecretProtected = null`;
  - `MustEnrollMfa = true`;
  - `MfaRecoveryRequired = true`.
- **Recovery codes:** delete all of them, active and pending.
- **Handoff:** insert a handoff of `Kind = Reset`.
- **Sessions:** rotate the stamp and close open sessions. This also voids login challenges.
- **Audit:** `MfaResetByAdministrator`, recording target, actor, reason code, verification method, recovery codes revoked (count), handoff id and expiry.

**Not changed:** password, `MustChangePassword`, lockout, enabled state, role, the MFA policy.

**Two concurrent first resets** serialize on the guard and the row lock. The second finds row 1 and returns `{changed:false}`, so exactly one handoff, one code and one audit entry result (review item 3).

### 5.3 Reissue: `POST /api/auth/{userId}/mfa/recovery/reissue` (review items 2 and 3)

- **When allowed:** only while `MfaRecoveryRequired` is set. Otherwise 409 `mfa_recovery_not_required`, with a refusal row.
- **Allowed from every handoff state except Completed,** which cannot coexist with the flag:
  - Issued, Expired, Voided, Bound or Lapsed;
  - and **no current record at all** (a data anomaly, logged with its class).
- **Requirements:** fresh step-up and a reason code and verification method, as for reset.
- **Effects (one transaction):**
  - void the current handoff, if any, with `VoidReason = reissued`;
  - **discard any pending enrolment** (review point 2): set `PendingMfaSecretProtected = null`, and delete every pending row in `MfaRecoveryCodes` (`IsPending = 1`). Active codes were already deleted by the reset. The next bound session must start enrolment afresh before it can confirm;
  - rotate the stamp, and close open `AuditSessions` rows. This ends any bound session and its binding;
  - insert a handoff of `Kind = Reissue`;
  - audit `MfaRecoveryHandoffReissued` (previous handoff id and its derived state, new handoff id, reason code, verification method);
  - return 200 `{recoveryCode, expiresAtUtc}`.
- **A reissue is deliberate:** two reissues each carry their own step-up, each is audited, and the later code is the valid one. The client disables the button while a request is in flight.

### 5.4 Verify-route outcomes

| Handoff state | Answer | Audit | Count |
|---|---|---|---|
| Issued, correct code | 200 + bound session | `MfaRecoveryVerified` | — |
| Issued, wrong code | 400 `mfa_recovery_code_invalid` | `MfaRecoveryVerifyFailed` (`wrong`) | `FailedAttempts + 1`; the fifth sets Voided (`attempts`) and also audits `MfaRecoveryHandoffVoided` |
| Expired | 410 `mfa_recovery_expired` | `MfaRecoveryVerifyFailed` (`expired`) | no |
| Voided, Bound, Lapsed, Completed, or no record | 409 `mfa_recovery_not_pending` | no | no |
| Account not in recovery | 409 `mfa_recovery_not_required` | no | no |

The conditional update permits one success under concurrency; a concurrent loser gets `mfa_recovery_not_pending`. Concurrent wrong codes void exactly at five.

### 5.5 Races

**Reset or reissue versus enrolment start.**
- **The change:** the start's pending write becomes conditional on `SecurityStamp = <stamp read>`, plus the binding check. The pending codes are inserted only when that update affected one row, in the same transaction; otherwise 409 `mfa_enrollment_state_changed` and nothing is written.
- **Tests:** a test hook between the read and the write, in both orders.

**Reset or reissue versus confirm.** Confirm is guarded on the pending value and the binding. Tests cover both orders.

**Also tested:**
- concurrent first resets (one handoff);
- concurrent reissues (both audited, last wins);
- concurrent verifies (one bound session);
- an injected fault before commit leaves the target, handoffs and stamp unchanged.

## 6. Refusal layers (reset and reissue routes)

| Case | Layer | Answer | Audited | Lockout count |
|---|---|---|---|---|
| Not signed in | authentication | 401 | no | no |
| Actor itself held by a gate | gate middleware | 403 (gate code) | existing once-per-session gate row | no |
| No `ResetAccountMfa` | `RequirePermission` filter | 403 | **no** | no |
| Missing or bad CSRF token | `RequireCsrfToken` filter | its existing status | **no** | no |
| Missing or unknown `reasonCode` / `verificationMethod` | controller validation | 400 | no | no |
| Actor without active authenticator | service, before step-up | 403 `actor_mfa_required` | refusal row (actor id, rule) | no |
| Missing password | `ReauthenticateAsync` | 400 `invalid_current_password` | **no** | **no** |
| Wrong password | `ReauthenticateAsync` | 400 `invalid_current_password` | `SensitiveActionStepUpFailed` | yes |
| Missing code | `ReauthenticateMfaAsync` | 403 `mfa_required` | **no** | **no** |
| Wrong code, or a recovery code | `ReauthenticateMfaAsync` | 403 `invalid_mfa_code` | `MfaStepUpFailed` | yes |
| Actor locked out | step-up helpers | existing lockout answer | lockout row only when this attempt locks | — |
| Unknown target | service, after step-up | 404 | no | no |
| Target rule (§3.2) | service | 403 + rule | refusal row via `RefuseAsync` | no |
| `mfa_not_enabled` / `mfa_recovery_not_required` | service | 409 | refusal row | no |
| Guard busy | service | 503 `admin_guard_busy` | existing refusal row | no |

Every refusal test proves:
- the status and body;
- the exact audit rows (type and count, including none);
- the actor's lockout delta;
- that the target's fields, codes, handoffs, stamp and sessions are unchanged.

## 7. Client

- **List:** the account list (host component confirmed by the survey) shows each account's `mfaState`:
  - Enabled;
  - Not set up;
  - Recovery code issued;
  - Recovery in progress;
  - Recovery code expired or void.

  `mfaState` carries no secret, code or count.
- **Actions:**
  - **Reset MFA** on accounts with MFA enabled.
  - **Issue new recovery code** on accounts in recovery.
  - Shown only to holders of the permission who also have MFA.
  - Hidden on the actor's own row and on the Deployment Administrator row.
  - Disabled with an explanation on Administrator and owner rows unless the actor is the Deployment Administrator.
- **Dialogs:**
  - the consequences, stated plainly;
  - the two selects;
  - password and authenticator code;
  - the one-time code display: "Give this code to the employee in person. Do not send it by email, text or phone.", copy and print disabled, confirmation to close.
- **Employee screens:**
  - recovery-code entry, with messages for wrong, expired and no-longer-valid codes;
  - "recovery in progress in another session";
  - then the existing enrolment page.
- **Standards:** DentalKeep wording, dark theme and accessibility rules of ALV-N027.

## 8. Out of scope

- self-service turn-off;
- self-reset;
- Deployment Administrator console recovery;
- any change to MFA enforcement policy, including imposing MFA on an unenrolled account;
- notifying the employee;
- delivering the code other than in person;
- password changes;
- a "resume verification" credential (a lost response is handled by reissue).

## 9. Acceptance criteria (proposed: 12)

1. **AC-1 Reset.** An authorized Administrator (permission, active authenticator, password and code step-up, valid codes) resets an eligible account's MFA. All §5.2 effects persist in one transaction, and the code is returned once with `no-store`.
2. **AC-2 Effects on the target.** After the reset:
   - old sessions, old recovery codes, old TOTP codes and an outstanding login challenge all fail;
   - password, role, enabled state and lockout are unchanged.
3. **AC-3 Durable recovery gate.**
   - While `MfaRecoveryRequired` is set, every session outside a live binding is limited to the recovery route set, whatever the handoff state (Issued, Expired, Voided, Lapsed, or no record).
   - Enrolment start and confirm are refused at the middleware **and** the service.
4. **AC-4 Session binding.**
   - A correct code ends every other session and binds exactly one new session.
   - Only that session can start and confirm enrolment.
   - **Two-session test:** a second password-only sign-in after verification stays blocked and cannot verify.
   - The binding lapses at 30 minutes and on logout or session end.
   - A completed enrolment clears the flag and closes the handoff.
   - **Commit before cookie:** the bound session's row, the consumed code and the revoked sessions are committed before any cookie is issued.
   - **Failed session-row write** (injected): no cookie, code not consumed, no stamp rotation, no session revoked, 503, the same code still works afterwards.
   - **Missing or ended bound session:** a deleted row, an ended row, or an expired row makes enrolment start and confirm refuse.
5. **AC-5 Denied, expired and repeated recovery.**
   - Wrong codes are counted and audited, and the fifth voids the handoff.
   - An expired code is refused and audited.
   - Voided, lapsed, already-verified and absent handoffs are refused.
   - A lost verify response or lost bound session is recovered only through reissue.
6. **AC-6 Reset versus reissue.**
   - A repeated or concurrent reset on an account in recovery returns `{changed:false}`, leaves the first code valid and writes no audit.
   - Reissue works from every recovery state, needs fresh step-up, voids the prior code and binding, and is audited separately.
   - Reissue outside recovery is refused.
   - **Reissue after enrolment has started:** the pending secret and pending codes are gone; a confirm with the old pending secret fails; the next bound session must start enrolment afresh before it can confirm.
7. **AC-7 Authorization and step-up.** Every row of §6 and §3.2 behaves as listed, for both routes. `ResetAccountMfa` is AdminOnly (override and delegation refused).
8. **AC-8 Pending-only and no-MFA.** These get `mfa_not_enabled` with nothing changed and no MFA imposed.
9. **AC-9 `MustChangePassword`.** The §4.6 flow: verify is refused until the password is changed; then recovery completes; there is no bypass in either direction.
10. **AC-10 Races and privacy.**
    - Every §5.5 race in both orders, and the injected fault, leaves a consistent state.
    - No password, TOTP code, recovery code, handoff code, secret or step-up input appears in any audit row or log the tests produce (scan).
11. **AC-11 Rollback safety.** The migration's `Down` refuses while any account is in recovery or any handoff is current, leaving schema and data unchanged. It succeeds once none is. The §4.7 procedure is documented and recorded for ALV-N013.
12. **AC-12 UI and real-backend proof.** The §7 UI passes its component and mocked-browser tests (dark theme, axe, keyboard), and the §10.2 walkthrough passes.

## 10. Verification

### 10.1 Focused tests

**Server (xUnit, real database, existing identity test bases):**
- every §6 row, for both routes;
- §5.2 to §5.4 state tables;
- §5.5 races (start hook, confirm, barrier for concurrency, injected fault);
- binding: the two-session case, the 30-minute expiry with the injected clock, logout and idle end;
- commit before cookie: an injected failure of the session-row insert inside the verify transaction gives no `Set-Cookie`, an unconsumed code, an unchanged stamp, no revoked sessions and 503, and the same code then succeeds; a test pins that the strict issuer refuses a session id with no committed row;
- missing or ended bound session: a deleted row, an ended or revoked row, and an expired row each make enrolment start and confirm refuse, at the gate and in the service;
- reissue after enrolment start: pending secret and pending codes cleared; a confirm with the old pending secret fails; the new bound session starts afresh and then confirms;
- §4.6 flows;
- frozen route-set tests for the recovery gate and the bound-session set;
- the route-registration guard: the reset and reissue routes exist only with the gate registered (one test);
- the migration and its rollback (§4.7): `Down` refused with an account in recovery, and with a current handoff alone; `Down` and a re-`Up` succeed with none; plus its `RealMigrationInventory` entry as a refused-rollback migration;
- `mfaState`;
- the audit and log privacy scan.

**Existing classes kept green:** `AccountServiceMfaTests`, `AuthControllerMfaConfirmSessionTests`, `AccountSafetyTests`, `DeploymentRecoveryTests`, the password and enrolment gate tests, and the permission-protection tests.

**Client (vitest):**
- state labels;
- action visibility and disabled states;
- dialog validation;
- one-time code display;
- the employee screens;
- error mapping.

**Mocked browser (Playwright, desktop):** both dialogs and both employee screens, with keyboard, dark theme and axe.

### 10.2 Real-backend walkthrough

A new spec, `mfa-admin-reset-real-backend.spec.ts`, reusing the TOTP helper from `mfa-qr-enrolment-real-backend.spec.ts`. Two browser contexts are used to test the binding.

Steps:
1. A staff user enrols and keeps a recovery code.
2. An ordinary administrator resets them.
3. The staff session ends.
4. The old recovery code fails.
5. **Context A:** password sign-in, then a wrong code is refused, then the right code binds the session.
6. **Context B:** password sign-in after verification stays blocked.
7. **Context A:** enrolment completes and the staff user reaches the app.

Also checked:
- **Repeat and reissue:** a repeated reset returns `{changed:false}`; a reissue after the 30-minute lapse (injected clock) gives a new code that works.
- **Refusals:** an ordinary administrator against an Administrator row and the owner row; self; the Deployment Administrator row.
- **Audit log:** entries visible without secrets.

**Duration:** unknown until written. It is timed on its first focused run, and it asks first if its total may exceed 5 minutes.

### 10.3 Regression route (D-5)

**Route:** a separate owner amendment, **limited to ALV-N033**, to the plan's binding exception (line 148), as the 2026-11-24 amendment did for ALV-N030.

- **Closure record:** `fullRegression: DEFERRED_TO_ALV-N028` and `releaseCertified: false`, plus a regression-ledger section.
- **ALV-N028 rows owed:**
  - full backend and client suites;
  - identity walkthroughs (auth, account-bootstrap, MFA QR enrolment, the new reset spec);
  - chain stages that sign in with MFA.
- **Still mandatory:** all focused security, concurrency and browser proof above.

The amendment is its own documents commit and needs its own Go.

## 11. Slices (review item 4)

Each slice needs its own Go.

1. **Server (one slice, all protections together):**
   - permission;
   - migration (table and column) with the guarded `Down`;
   - the strict cookie issuer for a committed session;
   - reset and reissue services;
   - recovery gate and bound-session rule;
   - verify route;
   - service-level enrolment checks and the conditional start;
   - `mfaState`, and the System Status count of accounts in recovery (§4.7), a count only, with no names;
   - all server tests in §10.1.

   The reset and reissue routes are registered **only** in the commit that also registers the gate, the verify route and the service checks. A test asserts that the routes are present only alongside the gate. No commit exposes reset without its controls.
2. **Client:** list state, both administrator dialogs, the one-time code display, the employee screens, client and mocked-browser tests.
3. **Real-backend walkthrough, then the evidence package.**

## 12. Decisions requested

There are no new decisions. D-9, the D-8 scope note and D-10 are approved (§0.1).

For the reviewer to confirm, as read from the review points:

| Item | Proposal |
|---|---|
| Strict issuer | A new `SessionCookies.IssueForCommittedSessionAsync`, used only by recovery verification. Ordinary sign-in keeps the existing issuer unchanged. |
| Transaction failure answer | 503 `mfa_recovery_unavailable`. After a known rollback, the code stays valid and the failure does not count as a wrong attempt. When the commit outcome is unknown, no validity is promised and reissue is the recovery path. |
| Binary-only rollback | Documented as unsupported while any recovery is pending. The check is recorded for ALV-N013, and no startup detection is claimed in this story (§4.7). |
