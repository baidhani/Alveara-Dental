# ALV-N033 R01: test results

## Which records are authoritative
- Every run below is saved in full under `docs/design/evidence/ALV-N033_{SERVER,CLIENT,WALKTHROUGH}/`, committed in the slice commit named.
- **Failed runs are kept unchanged as history.** The run after each correction is the result relied on.
- **Committed blobs are authoritative.** Git normalized the logs from CRLF to LF at staging. The working-copy and blob SHA-256 pairs are in the slice commit messages and in PROGRESS.md.
- **Tree equivalence is agent-recorded, not re-proven by a rerun.** Each run's header names the tree it ran on: a parent commit plus the uncommitted slice. The slice commit was then staged from that same tree, with no source change after its last run.
- **No full suite was run.** Broad regression is deferred to ALV-N028 (N33-1 to N33-5).

## 1. Server (commit `bdf6487`, `docs/design/evidence/ALV-N033_SERVER/`)

| Run | File | Filter | Tree | Result | Wall-clock |
|---|---|---|---|---|---|
| G2-1 | `g2/G2-1-run.txt` | `MfaEnrollmentGateTests`, `PermissionRegistryTests`, `RealMigrationInventoryTests` | `55cd95e` + server slice | **20/20, exit 0** | 62 s |
| G1-1 | `g1/G1-1-run.txt` | the five `MfaRecovery*Tests` classes + `PolicySnapshotBuilderTests` + `PermissionPolicyWriteTests` | same | 170/180, exit 1 (**failed run, kept**) | 677 s |
| G1-2 | `g1/G1-2-run.txt` | same seven classes | same, after the corrections below | **179/180, exit 1**. The sole failure is U-105 | 680 s |
| BASELINE-1 | `baseline/BASELINE-1-ImportDocuments-55cd95e.txt` | the U-105 test alone, in a clean detached worktree at `55cd95e` | unchanged baseline | 0/1, exit 1, **same assertion** as G1-2 | 28 s |
| G3-1 | `g3/G3-1-run.txt` | kept-green identity classes: `AccountServiceMfaTests`, `AuthControllerMfaConfirmSessionTests`, `AccountSafetyTests`, `DeploymentRecoveryTests`, `PasswordChangeGateTests`, `MfaEnrollmentGateTests`, `PermissionRegistryTests` | same tree as G1-2 | **92/92, exit 0** | 368 s |

**Pre-existing databases:**
- `AlveraDev` and `AlveraTest_b62446e8...` are listed unchanged before and after G1-1, G1-2 and G3.
- G2 recorded residue counts `0 1 1` before and after.

### G1-2's single failure (U-105)
- **Test:** `PermissionPolicyWriteTests.The_office_manager_grants_and_removes_document_import_for_a_working_role_and_the_history_says_it_was_delegated`.
- **Where it fails:** at its first assertion (line 326). Before any grant, it expects the Dentist to lack `ImportDocuments`.
- **Why it is stale:** ALV-N026's U-008 change (`56fe7c9`) made `ImportDocuments` a Dentist default.
- **Proof that it is pre-existing:** BASELINE-1 fails the same way on the unchanged baseline.
- **Status:** recorded as U-105 OPEN (`ade7bfd`), not fixed here, owed before ALV-N028's full backend run. ALV-N033 only added `InlineData` rows to two other theories in this class.

### G1-1 to G1-2 corrections (G1-1's 10 failures)

| G1-1 failure | Cause | Correction |
|---|---|---|
| `MfaRecoveryFlowTests.With_MustChangePassword_verify_waits_for_the_password_change_then_recovery_completes` | **Product defect:** with both flags set, the recovery gate answered before the password gate | `MfaRecoveryGate.cs` (+ one argument in `Program.cs`): the password-change gate takes precedence; recovery still applies after the change |
| `MfaRecoveryFlowTests.Reissue_works_from_a_voided_handoff` | **Product defect:** the reissue audit had no prior state when no handoff was current | `MfaRecoveryService.cs`: describe the most recent historical handoff; warn `mfa_recovery_handoff_missing` only with no history at all |
| `MfaRecoveryFlowTests.A_repeated_reset_returns_changed_false_...`, `MfaRecoveryConcurrencyTests.An_injected_fault_before_the_reset_commits_...` | test: the audit baseline was read before the administrator's sign-in, which writes its own row | test-only: baseline after sign-in |
| `MfaRecoveryFlowTests.A_missing_ended_or_expired_bound_session_row_...` (deleted, ended, expired) | test: confirm was tried without a pending enrolment, and the "expired" fixture updated a session row that the lifecycle trigger protects | test-only: start a pending enrolment first; the trigger stays enabled ("deleted" points at a session id with no row; "expired" inserts a row already past its deadline; "ended" closes the row normally) |
| `MfaRecoveryFlowTests.The_account_list_shows_mfaState_and_System_Status_counts_accounts_in_recovery` | test: the state sequence was checked out of order (expiry needs to precede the reissue) | test-only: Issued, +25 h ExpiredOrVoid, reissue, Issued, verify, InProgress |
| `MfaRecoveryFlowTests.Before_verification_a_session_is_limited_to_the_frozen_recovery_route_set` | test: the gate-refusal audit row was counted by target = staff id, but the row's target is the session and its actor is the staff | test-only: count by actor (exactly 1) |
| `PermissionPolicyWriteTests...ImportDocuments...` | pre-existing (U-105) | none (see above) |

**Disclosure:** a wrapper exit of 255 was seen on earlier server runs. It is unresolved and separate from the `dotnet test` exit codes recorded above. G3's wrapper exit was 0.

## 2. Client (commit `c919363`, `docs/design/evidence/ALV-N033_CLIENT/`)

| Run | File | Command | Result | Wall-clock |
|---|---|---|---|---|
| V1 | `V1-vitest.txt` | `npx vitest run` (7 files: 4 new; 3 existing, 2 of them adjusted) | 70/71, exit 1 (**failed run, kept**) | ~12 s |
| V2 | `V2-vitest.txt` | same | 70/71, exit 1 (**failed run, kept**) | ~10 s |
| V3 | `V3-vitest.txt` | same | **71/71, exit 0** | 11 s |
| B1 | `B1-build.txt` | `npm run build` | **exit 0** (Vite chunk-size warning only) | 10 s |
| P1 | `P1-playwright.txt` | `npx playwright test e2e/mfa-recovery.spec.ts --project=desktop` | **6/6, exit 0** (light and dark, keyboard, axe WCAG 2 A/AA: no serious or critical) | 7 s |

**Tree for every client run:** `ade7bfd` + the uncommitted client slice.

**Corrections:**
- **V1 → V2, test-only:** `AdminUsersPage.mfaRecovery.test.tsx` looked for "Enabled" in the row, but both the Status and MFA cells show it. It now asserts the exact text of the fourth (MFA) cell.
- **V2 → V3, test-only:** the existing `MfaEnrollmentRequired.test.tsx` looked up the setup button immediately, but the button depends on a separate permissions request. It now waits with `findByRole` at lines 68 and 89. The same timing assumption is in the baseline source; how often it fails there is not established.
- **Before V1, owner-directed message corrections:** the 503 wording and the `changed:false` wording (see `R01.md`).
- **Not run in this package:** `tsc` and lint as separate gates, and the full vitest and full mocked Playwright suites (N33-3, ALV-N028). The build (B1) runs the TypeScript compile for the app.

## 3. Real-backend walkthrough (commit `ceabc7e`, `docs/design/evidence/ALV-N033_WALKTHROUGH/`)

| Run | File | Result | Wall-clock | Screenshots |
|---|---|---|---|---|
| W-1 | `W-1-run.txt` | 5 passed / 1 failed / 2 did not run, exit 1 (**failed run, kept**) | 67 s | 13 (`W-1-artifacts/`) |
| W-2 | `W-2-run.txt` | **8/8 passed, exit 0** | 52 s | 16 (`W-2-artifacts/`) |

**How it ran:**
- Runner: `scripts/Invoke-RealBackendWalkthrough.ps1`, on a fresh `AlveraWalk_*` database, using config `playwright.mfa-admin-reset.config.ts` (trace, video and failure screenshots off).
- Tree: `c919363` + the uncommitted walkthrough.
- Database inventories were identical before and after.

**Log SHA-256 (working copy → committed blob):**
- W-1: `8cbd56f0...c1a5` → `34d54233...0a28`
- W-2: `beae545c...1a64` → `b81639e0...957c`

**W-1 → W-2 correction (test-only):**
- **The failure:** W5 expected "can no longer be used here" for the old code after a reissue. The reissued handoff is Issued, so brief 5.4 answers `mfa_recovery_code_invalid` ("not correct").
- **The fix:** W5 now expects that message, and W7 also checks the Assistant's `MfaRecoveryVerifyFailed` row.
- **Not run in W-1:** W6 and W7, because of the serial mode.

**Secret review:**
- All 29 screenshots (W-1 and W-2) were reviewed. Recovery codes are masked, and no key, password or code is visible.
- Both logs were pattern-scanned: 0 matches.
- W-1's git-ignored failure attachment was pattern-scanned clean, then deleted before W-2 without asking. The saved W-1 log keeps the failure text.

**Unverified observation, separate from the verdict:**
- In W-1 screenshot 10, the Practice Owner row shows its badge and explanation, while its **Disable** button (account disable, not MFA) appears enabled.
- The image alone does not establish whether the button was actionable.
- This does not change W-2's 8/8 result and is not in the findings ledger.

## 4. Totals for this package
- **Server:** 179/180 final focused (U-105 the sole, pre-existing failure); 20/20 and 92/92 on the collateral and kept-green classes.
- **Client:** 71/71 vitest, build exit 0, 6/6 mocked Playwright.
- **Walkthrough:** 8/8 real-backend.
- **Failed runs preserved:** G1-1, V1, V2, W-1.
