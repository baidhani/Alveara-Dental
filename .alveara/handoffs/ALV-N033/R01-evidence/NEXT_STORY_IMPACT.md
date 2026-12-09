# ALV-N033 R01: next-story impact

## ALV-N029 (next in the order N033 → N029 → N028)
- `UserAccounts` gains `MfaRecoveryRequired`, and there is a new `MfaRecoveryHandoffs` table, with migration `20261209141344_AddMfaRecoveryHandoffs`.
- Any later migration's `Down` sits after a `Down` that refuses (THROW 51317) while recovery is pending.
- New gate order in `Program.cs`: password change, then MFA recovery, then MFA enrolment. Any new route reachable by a signed-in user is limited by the recovery gate while the flag is set.
- New permission `ResetAccountMfa` (AdminOnly, protected: neither grantable nor delegable). The protected set is now six.
- The permissions response carries `mustVerifyMfaRecovery`. Client route guards add `/verify-mfa-recovery` before `/enroll-mfa`.

## ALV-N028 (owed rows N33-1 to N33-5)
- **ALV-N028 preflight (explicit): U-105** must get its test-only correction before N33-1; until then the full backend suite cannot be green.
- **N33-1:** the full backend suite, including the six new classes and every class that signs in or enrols.
- **N33-2:** a populated-database upgrade for the migration; `Down` refused with an account in recovery; the migration inventory count.
- **N33-3:** the full client suite (vitest, build, lint, `tsc`) and the full mocked Playwright suite. The mocked baseline gains 6 desktop tests from `e2e/mfa-recovery.spec.ts`; the tablet count is to be confirmed in that run.
- **N33-4:** `mfa-admin-reset-real-backend` in the consolidated walkthrough run, with its own config (`playwright.mfa-admin-reset.config.ts`), plus every walkthrough and chain stage that signs in with MFA.
- **N33-5:** repository checks and leak accounting.

## ALV-N013 (installer and lifecycle)
- Before any application rollback, check the System Status count of accounts in recovery. A binary-only rollback is unsupported while any recovery is pending.
- Complete each recovery, or restore the verified pre-upgrade backup (brief 4.7).
- Older binaries meeting a newer schema are not detected at startup today; that detection belongs to ALV-N013.
