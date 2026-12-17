# ALV-N032 S1 - schema and settings: focused results

Base f5ec3ef (brief rev2 ceacf95, SHA-256 d6ce1071...0b4d4, review R02 APPROVED_FOR_IMPLEMENTATION). Job (S2) and fee posting (S3) not started. Push on hold.

## What S1 adds
- PracticeSettings: LateThresholdMinutes 10, NoShowThresholdMinutes 30, AutoNoShowEnabled **false**, AutoNoShowEnabledAtUtc/ByUserId (cutoff), NoShowFeeEnabled **false**, NoShowFeeAmount; three CHECKs.
- `GET/PUT /api/config/practice/late-and-no-show` (ManagePracticeConfiguration, CSRF on PUT, row version, audit `LateNoShowSettingsChanged`). Turning automatic no-show on records the practice-clock instant and the administrator as the cutoff; off keeps it; on again moves it forward.
- Notifications: kind `appointment.late`, `RelatedAppointmentStartUtc` (only on that kind), PHI-free shape; guard re-created with the new column fixed once written.
- AppointmentEvents.Automatic (only on a NoShow with no actor).
- BillingEntries: kind `NoShowFee`, `AppointmentId` (FK, one fee per appointment ever), shape CHECK, RecordedByUserId nullable (only a fee); BillingAccounts.CreatedByUserId nullable (D-3); trigger TR_BillingEntries_NoShowFee (51327, same patient); TR_BillingAllocations_Links and TR_BillingEntries_Reversals accept NoShowFee where they accept Charge (definition rewritten only if exactly one expected clause matches, else 51328).
- Migration `20261211161237_AddLateArrivalAndNoShow`; Down refuses (51324) while late notices, fees, automatic no-show events or creator-less accounts exist.

## Runs (standing approval: each group expected <= 10 min; permission route recorded per run)
| Run | Scope | Result | Duration | Log |
|---|---|---|---|---|
| a_new | LateNoShowSchemaTests, LateNoShowSettingsTests | 20/22 - 2 failed (Down) | 2m02s | a_new.log |
| a_rerun | LateNoShowSchemaTests after fix 1 | 6/6 | 1m06s | a_rerun.log |
| b_neighbours | ReversibleNotificationVisibilityMigration, StaffInactivationNotificationSchema, ConfirmationReminderSchema, NotificationSchema | 69/70 - 1 failed (guard line break) | 5m50s | b_neighbours.log |
| b_rerun | Reversible..., LateNoShowSchemaTests after fix 2 | 9/9 | 1m18s | b_rerun.log |
| c1_billing_schema | 5 billing schema/migration classes together | **stopped** at ~10 min (estimate ~5 min exceeded; no result lines); own vstest/testhost processes stopped by id | - | c1_billing_schema.log/.time |
| c1a | BillingSchemaTests | 23/23 | 2m19s | c1a_billing_schema.log |
| c1b | BillingLedgerSchemaTests, BillingRefundMigrationTests, BillingDocumentReplacementMigrationTests | 42/42 | 4m15s | c1b_ledger_migrations.log |
| c1c | BillingRefundSchemaTests | 60/60 | 5m10s | c1c_refund_schema.log |
| c2a | ConfirmationReminderSettingsTests, PracticeConfigurationServiceTests | 28/28 | 2m18s | c2a_settings.log |
| c2b | BillingLedgerServiceTests, BillingServiceTests | 52/52 | 4m40s | c2b_billing_services.log |
| c2c | VisitCheckoutMigrationTests, MigrationUpgradeTests, AppointmentReplacementMigrationTests | 45/48 - 3 failed, **pre-existing** (U-112) | 4m17s | c2c_migrations.log |
| base | the same 3 tests on base c646ccd (detached worktree, removed after) | 0/3, same errors | 1m17s | base_c646ccd_three.log |
| **final** | LateNoShowSchemaTests, LateNoShowSettingsTests, ReversibleNotificationVisibilityMigrationTests | **25/25** | 2m15s | final_new.log |

## Owner-requested proofs
- Both off after upgrade: `Up_Down_Up_leaves_automatic_no_show_and_the_fee_off_on_upgrade...` (existing row after Up: 10|30|0|0|null|null|-) and `After_the_upgrade_automatic_no_show_and_the_fee_are_off_with_no_cutoff`.
- Enabling records a cutoff; disabling keeps it; re-enabling moves it forward: `Enabling_records_the_cutoff_disabling_keeps_it_and_enabling_again_moves_it_forward` (15:05 -> kept at 16:05 off -> 18:05 on; audits state the instant only on the two switch-ons).
- Migration and rollback: Up/Down/Up, Down refused with a late notice and with a fee (51324), triggers restored on Down, drifted trigger never rewritten (51328, nothing applied).
- Settings: 11 validation cases with field errors, no-op idempotent with a stale version, stale change 409, routes (FrontDesk/Billing 403, no CSRF refused, 400 field errors, Admin OK).

## Failures and fixes (no assertion loosened)
1. a_new: Down failed with 51120 (append-only ledger): EF's scaffolded AlterColumn back to NOT NULL back-filled nulls with an UPDATE. The Down refusal already guarantees no nulls, so the back-fill value was removed. Real defect, caught by the rollback test.
2. b_neighbours: the head guard text used LF for the added line while the ALV-N031 guard text is CRLF (its source file); the added line now uses the original constant's line break. `ReversibleNotificationVisibilityMigrationTests` now pins `AddLateArrivalAndNoShow.GuardWithLateStart` (its second-rule assertion is unchanged).
3. c2c: three pre-existing failures reproduced on c646ccd -> U-112 (ALV-N028 preflight suggestion), not fixed here.

Total on the final tree: new classes 25/25; neighbours 69 + 23 + 42 + 60 + 28 + 52 + 45 = 319 passed, 3 pre-existing failures (U-112). Log secret scan: clean (no passwords, tokens or 64-hex values).
