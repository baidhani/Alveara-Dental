# ALV-N033 R01: acceptance evidence

## How to read the map
- Criteria are those in brief section 9 (revision 4, `893ff85`).
- **Server tests:** class `.` method in `src/Alveara.Api.Tests/`. Recorded result: **G1-2** (179/180, exit 1; every test below passed; the sole failure is U-105, which is outside ALV-N033). The G2 and G3 runs are cited where used.
- **Client tests:** recorded in **V3** (vitest 71/71) and **P1** (mocked Playwright 6/6).
- **Walkthrough steps:** W0-W7 of `e2e/mfa-admin-reset-real-backend.spec.ts`, recorded in **W-2** (8/8, exit 0).
- Evidence files sit under `docs/design/evidence/ALV-N033_{SERVER,CLIENT,WALKTHROUGH}/`.

**Proposed tally: 11 of 12 passed.** AC-2 is supported but not counted, pending the reviewer's disposition of two indirect sub-items.

## AC-1 Reset: passed
| Requirement | Proof | Run |
|---|---|---|
| Authorized Administrator with permission, own authenticator, password and code step-up | `MfaRecoveryFlowTests.Reset_applies_every_effect_in_one_transaction_returns_the_code_once_no_store_and_old_factors_fail`; refusal side in AC-7 | G1-2 |
| All section 5.2 effects persist in one transaction | same test, which checks the flags, secrets, stamp, codes, sessions, handoff and audit; `MfaRecoveryConcurrencyTests.An_injected_fault_before_the_reset_commits_leaves_target_handoffs_and_stamp_unchanged` | G1-2 |
| Code returned once, with `no-store` | same test (`Cache-Control: no-store`, code format, only its SHA-256 hash stored) | G1-2 |
| End to end in the browser | W1 (reset by an ordinary Administrator; one-time code shown masked, screenshot 03) | W-2 |

## AC-2 Effects on the target: supported, flagged
| Requirement | Proof | Run |
|---|---|---|
| Old sessions fail | flow `Reset_applies_every_effect...` (old session gets 401); W1 (the staff session ends) | G1-2, W-2 |
| Old recovery codes fail | same test (0 recovery codes left); W2 (the old recovery code is refused in the browser) | G1-2, W-2 |
| Old TOTP codes fail | **Indirect.** After the reset, sign-in issues no MFA challenge, so there is no step where a TOTP code is accepted, and the stored secret is null (same test). No test submits an old TOTP code. | G1-2 |
| An outstanding login challenge fails | **Indirect.** Challenge tokens are bound to the security stamp (`AccountService.cs:199`, `IssueMfaChallenge(id, SecurityStamp)`), and the test asserts that the reset rotates the stamp. No test completes a challenge issued before the reset. | G1-2 |
| Password, role, enabled state and lockout unchanged | same test compares `PasswordHash`, `Role`, `IsDisabled`, `MustChangePassword` and `FailedLoginAttempts` before and after; `MfaRecoveryAuthorizationTests.A_disabled_staff_account_can_be_reset_and_stays_disabled` | G1-2 |

## AC-3 Durable recovery gate: passed
| Requirement | Proof | Run |
|---|---|---|
| Outside a live binding, every session is limited to the recovery route set | `MfaRecoveryFlowTests.Before_verification_a_session_is_limited_to_the_frozen_recovery_route_set`; `The_recovery_route_set_is_exactly_the_four_frozen_actions` | G1-2 |
| Whatever the handoff state | Issued (route-set test); Expired (`An_expired_code_is_410_and_audited_without_counting`); Voided (`Wrong_codes_are_counted_and_audited_and_the_fifth_voids_the_handoff`, `Reissue_works_from_a_voided_handoff`); Lapsed (`The_binding_lapses_after_30_minutes_and_on_logout`) | G1-2 |
| Missing **bound-session row** (the handoff exists and names a session, but that `AuditSessions` row is deleted, ended or expired) | `A_missing_ended_or_expired_bound_session_row_refuses_enrolment_at_the_gate_and_the_service` (three cases, gate and service) | G1-2 |
| Missing **handoff record** (flag set, no handoff row at all) | **Indirect: source behaviour, no direct gate test.** The gate (`MfaRecoveryGate.cs:60`) and the enrolment service (`AccountService.Mfa.cs:88`, `:162`, `:218`, `:298`) admit a session only if `MfaRecoveryService.IsLiveBoundSessionAsync` / `ClaimLiveBindingAsync` (`MfaRecoveryService.Verify.cs:103-111`, `:131-139`) find a current, bound, unexpired handoff joined to an open session row; with no handoff row the query returns false, so the session stays limited to the recovery route set (fail closed). Verify answers `NothingPending` for no record (`MfaRecoveryService.Verify.cs:25`, comment "or no record"). The flag-without-handoff state is constructed only in `MfaRecoveryMigrationTests.Down_is_refused_by_the_flag_alone_without_a_handoff`, which tests the migration, not the gate. Absent-handoff verify is tested only for an account not in recovery (`Verify_on_an_account_not_in_recovery_...`). | source; G1-2 (indirect) |
| Enrolment start and confirm refused at the middleware **and** the service | `The_service_repeats_the_binding_check_for_start_and_confirm`; the bound-session theory asserts both layers; `MfaRecoveryLockingTests.Enrolment_start_refuses_when_the_bound_session_ends_between_the_check_and_the_write`, `Enrolment_confirm_refuses_...` | G1-2 |
| Gate order | `MfaRecoveryConcurrencyTests.The_reset_and_reissue_routes_exist_only_with_the_recovery_gate_registered_between_the_password_and_enrolment_gates`; existing gates kept green: `MfaEnrollmentGateTests` (G2), `PasswordChangeGateTests` (G3) | G1-2, G2, G3 |

## AC-4 Session binding: passed
| Requirement | Proof | Run |
|---|---|---|
| A correct code ends every other session and binds exactly one | `MfaRecoveryFlowTests.A_correct_code_binds_exactly_one_session_a_second_sign_in_stays_blocked_and_only_the_bound_session_enrols`; `MfaRecoveryConcurrencyTests.Concurrent_verifies_bind_exactly_one_session` | G1-2 |
| Only that session can start and confirm enrolment; the two-session test | same flow test; W2 (context A binds), W3 (context B: password-only sign-in stays blocked, 403, and cannot use the code), W4 (B's session ended) | G1-2, W-2 |
| Lapses at 30 minutes and on logout or session end | `The_binding_lapses_after_30_minutes_and_on_logout` (injected clock, +31 min); bound-session theory, case "ended"; W5 (lapse by fixture, setup refused, screenshot 12) | G1-2, W-2 |
| Completed enrolment clears the flag and closes the handoff | `Reissue_after_enrolment_started_..._the_new_bound_session_starts_afresh` (ends recovered); `The_account_list_shows_mfaState_...` (ends Enabled); W4 (reaches the Dashboard, screenshot 09) | G1-2, W-2 |
| Commit before cookie | `MfaRecoveryConcurrencyTests.The_strict_issuer_refuses_a_session_id_with_no_committed_row` | G1-2 |
| Failed session-row write (injected) | `A_failed_session_row_insert_rolls_everything_back_issues_no_cookie_answers_503_and_the_same_code_then_works`: no `Set-Cookie`, code unconsumed, stamp unchanged, no session revoked, 503, then the same code works | G1-2 |
| Missing or ended bound session | the bound-session theory, three cases ("deleted", "ended", "expired"), each at the gate and in the service, with the lifecycle trigger left enabled | G1-2 |

## AC-5 Denied, expired and repeated recovery: passed
| Requirement | Proof | Run |
|---|---|---|
| Wrong codes counted and audited; the fifth voids | `Wrong_codes_are_counted_and_audited_and_the_fifth_voids_the_handoff`; `MfaRecoveryConcurrencyTests.Concurrent_wrong_codes_void_exactly_at_five`; W2 (wrong code refused, screenshot 06); W7 (`MfaRecoveryVerifyFailed` audit) | G1-2, W-2 |
| Expired code refused and audited | `An_expired_code_is_410_and_audited_without_counting` | G1-2 |
| Voided, lapsed, already verified and absent handoffs refused | voided: `Wrong_codes_...` (after five); lapsed: `The_binding_lapses_...` (409 `NotPending`); already verified: W3 (context B cannot use the code); absent: `Verify_on_an_account_not_in_recovery_is_409_and_a_missing_code_is_400_neither_audited` | G1-2, W-2 |
| A lost response or lost bound session is recovered only through reissue | `The_binding_lapses_...` (after logout, only a reissue helps); `Reissue_works_from_a_voided_handoff`; W5 (reissue after a lapse gives a new code that works) | G1-2, W-2 |

## AC-6 Reset versus reissue: passed
| Requirement | Proof | Run |
|---|---|---|
| A repeated reset returns `{changed:false}`, keeps the first code valid and writes no audit | `A_repeated_reset_returns_changed_false_keeps_the_first_code_valid_and_audits_nothing`; W1 (repeated reset changes nothing); client vitest "an account already in recovery: no code, ... says no change was made" | G1-2, W-2, V3 |
| A concurrent reset behaves the same | `MfaRecoveryConcurrencyTests.Two_concurrent_first_resets_give_one_handoff_one_code_and_one_audit` | G1-2 |
| Reissue works from every recovery state | Issued (W5 and the concurrent-reissue test); Expired (`The_account_list_shows_mfaState_...`: +25 h, then reissue); Voided (`Reissue_works_from_a_voided_handoff`); verified and lapsed (W5; `MfaRecoveryLockingTests.A_reissue_after_a_committed_verify_voids_the_binding_and_ends_the_bound_session`) | G1-2, W-2 |
| Reissue needs fresh step-up | `MfaRecoveryAuthorizationTests`: every step-up theory runs on both routes (`recovery/reissue` included) | G1-2 |
| Reissue voids the prior code and binding, and is audited separately | `Concurrent_reissues_are_both_audited_and_only_the_later_code_is_valid`; `A_reissue_after_a_committed_verify_voids_the_binding_...`; W5 (old code "not correct", new code works); W7 (reissue audit row) | G1-2, W-2 |
| Reissue outside recovery is refused | `Reissue_outside_recovery_is_409_mfa_recovery_not_required_with_a_refusal_row` | G1-2 |
| Reissue after enrolment started | `Reissue_after_enrolment_started_clears_the_pending_set_voids_the_old_code_and_the_new_bound_session_starts_afresh` (pending secret and codes gone; a confirm with the old secret fails; a new start, then a confirm) | G1-2 |

## AC-7 Authorization and step-up: passed
Every theory below runs for both routes (`MemberData(nameof(Routes))`) in `MfaRecoveryAuthorizationTests`.

| Section 6 / 3.2 row | Test | Run |
|---|---|---|
| Not signed in, 401 | `Not_signed_in_is_401_and_audits_nothing` | G1-2 |
| Without the permission, 403 | `Without_the_permission_the_filter_refuses_403_and_audits_nothing` | G1-2 |
| Missing CSRF | `A_missing_CSRF_token_is_refused_by_the_filter_and_audits_nothing` | G1-2 |
| Reason or method missing or unknown, 400 before step-up | `A_missing_or_unknown_reason_or_method_is_400_before_any_step_up` (7 cases) | G1-2 |
| Actor without an active authenticator | `An_actor_without_an_active_authenticator_is_403_actor_mfa_required_...` | G1-2 |
| Actor factor changed after step-up | `MfaRecoveryLockingTests.A_factor_change_after_the_step_up_refuses_actor_mfa_required_and_changes_nothing` (removed, replaced) | G1-2 |
| Password missing or wrong | `A_missing_password_is_400_not_audited_not_counted`; `A_wrong_password_is_400_audited_and_counted` | G1-2 |
| Authenticator code missing or wrong | `A_missing_authenticator_code_is_403_mfa_required_...`; `A_wrong_authenticator_code_is_403_audited_and_counted` | G1-2 |
| Unknown target, 404 after step-up | `An_unknown_target_is_404_after_step_up_and_audits_nothing` | G1-2 |
| Self | `Self_is_refused_with_rule_self_mfa_reset`; W6 | G1-2, W-2 |
| Deployment Administrator as target | `The_Deployment_Administrator_as_target_is_refused_console_recovery_only`; W6 | G1-2, W-2 |
| Ordinary Administrator against the owner or another Administrator | `An_ordinary_Administrator_cannot_reset_the_owner_or_another_Administrator`; W6 (buttons disabled with the reason, server refuses, screenshot 15) | G1-2, W-2 |
| The Deployment Administrator may reset the owner and an Administrator | `The_Deployment_Administrator_may_reset_the_owner_and_another_Administrator` | G1-2 |
| `ResetAccountMfa` is AdminOnly; override and delegation refused | `PermissionRegistryTests` (G2); `PolicySnapshotBuilderTests` and `PermissionPolicyWriteTests` rows for `ResetAccountMfa` (G1-2; the U-105 failure is a different test in that class) | G2, G1-2 |
| Client visibility rules | vitest `mfaRecoveryRules.test.ts` (hidden without the permission, without the actor's own MFA, on the own row and the Deployment Administrator row; disabled with the reason on Administrator and owner rows); `AdminUsersPage.mfaRecovery.test.tsx` "offers no MFA action without the permission..." | V3 |

## AC-8 Pending-only and no-MFA: passed
| Requirement | Proof | Run |
|---|---|---|
| No MFA: `mfa_not_enabled`, nothing changed, no MFA imposed | `Reset_of_an_account_without_MFA_is_409_mfa_not_enabled_with_a_refusal_row_and_nothing_imposed` | G1-2 |
| Pending only: the same, with the pending material untouched | `Reset_of_a_pending_only_enrolment_is_409_and_the_pending_material_is_untouched` | G1-2 |
| The client offers no action on an account that never set MFA up | vitest `mfaRecoveryRules` "offers nothing on an account that never set MFA up" | V3 |

## AC-9 `MustChangePassword`: passed
| Requirement | Proof | Run |
|---|---|---|
| Verify refused until the password is changed; then recovery completes | `With_MustChangePassword_verify_waits_for_the_password_change_then_recovery_completes` (failed in G1-1 and was fixed in the product: password-gate precedence) | G1-2 |
| No bypass in the other direction | `A_temporary_password_reissue_does_not_clear_the_recovery_flag` | G1-2 |
| Client order | vitest `MfaRecoveryVerifyPage.test.tsx` "a temporary password is changed first" | V3 |

## AC-10 Races and privacy: passed
| Section 5.5 race / requirement | Proof (both orders where the brief names two) | Run |
|---|---|---|
| Reset against enrolment start | `A_reset_landing_between_the_starts_read_and_write_makes_the_start_write_nothing`; `A_start_that_completes_before_the_reset_is_cleared_by_the_reset` | G1-2 |
| Reset against enrolment confirm | `A_confirm_after_a_reset_fails_and_a_confirm_before_it_is_simply_reset` | G1-2 |
| Reset against reset | `Two_concurrent_first_resets_give_one_handoff_one_code_and_one_audit` | G1-2 |
| Verify against verify | `Concurrent_verifies_bind_exactly_one_session` | G1-2 |
| Wrong codes in parallel | `Concurrent_wrong_codes_void_exactly_at_five` | G1-2 |
| Reissue against reissue | `Concurrent_reissues_are_both_audited_and_only_the_later_code_is_valid` | G1-2 |
| Verify against reissue | `MfaRecoveryLockingTests.A_reissue_landing_before_the_verify_transaction_makes_the_verify_write_nothing`; `A_reissue_after_a_committed_verify_voids_the_binding_and_ends_the_bound_session`; `Verify_and_reissue_in_parallel_end_consistent_with_the_reissue_current_and_unverified` | G1-2 |
| Bound session ends between check and write | `Enrolment_start_refuses_...`; `Enrolment_confirm_refuses_...` | G1-2 |
| Actor factor change against step-up | `A_factor_change_after_the_step_up_...` (removed, replaced) | G1-2 |
| Injected faults | reset: `An_injected_fault_before_the_reset_commits_...`; verify: `A_failed_session_row_insert_rolls_everything_back_...` | G1-2 |
| No secret in any audit row or log | `MfaRecoveryFlowTests.No_code_password_or_secret_appears_in_any_audit_row_or_log_line` (both codes with and without dashes, password, both authenticator secrets, the enrolment secret); W7 (audit log page: entries present, no password, key or code); all 29 W-1/W-2 screenshots reviewed and both logs pattern-scanned (0 matches) | G1-2, W-2 |

## AC-11 Rollback safety: passed
| Requirement | Proof | Run |
|---|---|---|
| `Down` refuses with an account in recovery; schema and data unchanged | `MfaRecoveryMigrationTests.Down_is_refused_with_51317_while_an_account_is_in_recovery_and_changes_nothing` | G1-2 |
| `Down` refuses with a current handoff alone, and with the flag alone | `Down_is_refused_by_a_current_handoff_alone_without_the_flag`; `Down_is_refused_by_the_flag_alone_without_a_handoff` | G1-2 |
| `Down` and a re-`Up` succeed with none | `With_no_account_in_recovery_Down_drops_the_schema_and_Up_restores_it` | G1-2 |
| Frozen refusal text and the inventory entry | `The_refusal_text_is_frozen_and_51317_occurs_exactly_once_in_the_migrations`; `RealMigrationInventoryTests` (G2) | G1-2, G2 |
| Procedure documented and recorded for ALV-N013 | brief section 4.7 (approved `893ff85`). This package adds the ALV-N013 rule to the ALV-N033 section of `.alveara/PROGRAM_REGRESSION_LEDGER.md`: check the System Status recovery count before any application rollback; complete each recovery or restore the verified pre-upgrade backup. | documents |

## AC-12 UI and real-backend proof: passed
| Requirement | Proof | Run |
|---|---|---|
| Section 7 UI component tests | V3 ran **seven files in total**: four new (`mfaRecoveryRules.test.ts`, `mfaRecoveryApi.test.ts`, `AdminUsersPage.mfaRecovery.test.tsx`, `MfaRecoveryVerifyPage.test.tsx`: state labels, action visibility and disabled states, dialog validation and exact body, one-time code display and handover, refusals, employee screens, error mapping incl. the 503 wording) and three existing (`AdminUsersPage.test.tsx` and `MfaEnrollmentRequired.test.tsx`, both adjusted; `App.routeGuards.test.tsx`, unchanged) | V3 71/71 |
| Mocked browser: both dialogs and both employee screens, keyboard, dark theme, axe | `e2e/mfa-recovery.spec.ts`: Reset MFA and Issue new code dialogs, and the employee path, each in light and dark; keyboard only; axe WCAG 2 A/AA with no serious or critical violation | P1 6/6 |
| Build | `npm run build` | B1 exit 0 |
| Section 10.2 walkthrough | W0-W7 (fixtures; reset and session end; repeated reset; context A wrong code then bind; context B blocked; enrolment completes; reissue after a lapse; protected targets; audit log) | W-2 8/8 |
| Deviation | the W5 lapse uses a one-row SQL fixture, not an injected clock (owner-accepted; the 30-minute duration is proven server-side, AC-4) | |
