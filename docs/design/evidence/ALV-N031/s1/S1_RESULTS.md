# ALV-N031 S1 - schema, practice calendar, reminder settings: focused results

Base 01e824c. Brief rev2 (SHA-256 31f77733...ae4216), review R02 IO-1.

| Run | Scope | Result | Duration | Log |
|---|---|---|---|---|
| g1 | 13 classes (new + notification + practice settings) | 159/176 - 17 failures, diagnosed below | 12m22s (over the 5-8 min estimate and the 10-minute standing limit; disclosed) | g1_focused.log |
| g2 | the 5 classes with failures | 29/31 | 2m58s | g2_rerun.log |
| g3 | PracticeCalendarTests, ConfirmationReminderSchemaTests | 13/13 | - | g3_rerun.log |
| **final A** | NotificationSchema, NotificationVisibility, ReversibleNotificationVisibilityMigration, StaffInactivationNotificationSchema | **75/75** | 6m05s | final_A.log |
| **final B** | PracticeCalendar, ConfirmationReminderSettings, ConfirmationReminderSchema, NotificationApi, PracticeDateFormat*, VisitWorkflowSchema/Settings, PracticeConfigurationService | **101/101** | 6m59s | final_B.log |

Final A + B = 176/176 on the committed tree.

## Failures in g1 and their fixes (no assertion loosened)
1. Snapshot isolation is not enabled on test databases (and not on every installation): the calendar read (IO-1) now holds the settings row with UPDLOCK, HOLDLOCK like every calendar write, so no write can be part-way through while version, days and closures are read. IO-1 test passes.
2. New tests used a random actor id; the new FKs (ConfirmedByUserId, closure CreatedByUserId) require a real account: tests use the seeded FrontDesk account.
3. Schema test passed DBNull through EF raw SQL: nulls are now SQL NULL literals.
4. Existing ReversibleNotificationVisibilityMigrationTests assumed its guard is the latest: the head guard is now AddConfirmationReminders.GuardWithConfirmationColumns; the test asserts that text AND that the second rule is character-for-character the ReversibleGuard rule; the Down test migrates up to its own migration (not head) before asserting ReversibleGuard; reads after Down use plain SQL.
5. Existing StaffInactivationNotificationSchemaTests inserted through the EF entity on a rolled-back schema (the entity now has later columns): that one insert is plain SQL with the old columns; the assertion (547 on CK_Notifications_Kind) is unchanged.
6. g2: the test clock moves with real time (exact-instant assertion replaced by an in-range check); clearing RelatedAppointmentId trips the CHECK before the AFTER trigger, so the guard is tested by changing it to another valid appointment.

Log secret scan: clean.
