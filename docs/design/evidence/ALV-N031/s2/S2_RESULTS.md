# ALV-N031 S2 - the reminder job: focused results

Base 2e41954 (S1). Owner priorities OD-N031-4 tested first: T1 (upgrade defaults send nothing over a business week; valid confirmation sends from the next business day's opening, not the same day), T20 (stale confirmation leaves reminders paused; current version confirmed later starts them the next business day).

| Run | Scope | Result | Duration | Log |
|---|---|---|---|---|
| g1 | ConfirmationReminderJobTests (10), BusinessCalendarTests (4) | 11/14 - 3 test-data faults, below | 1m20s | g1_job.log |
| **g2** | same, after the fixes | **14/14** | 1m19s | g2_job.log |
| **g3** | host start with the job registered: NotificationApiTests, ConfirmationReminderSettingsTests, PracticeCalendarTests, FollowUpReminderJobTests | **56/56**, 0 job failure lines | 4m22s | g3_host.log |

## g1 faults (all in test data; no product change, no assertion loosened)
1. T20 booked Tue 6 / Wed 7 but its Thursday pass targets Fri 8: booking moved to Fri 8.
2. T6 assumed .NET Guid order for "first recipient"; SQL Server orders uniqueidentifier differently: the test now asserts exactly one desk got rows first and the next pass completes the other.
3. T21 could not book Sat/Sun (provider works Mon-Fri): the test opens the provider's availability all week first.

Covered: T1, T2 (in T1/T20), T3, T4, T5, T6, T7, T8, T9, T10, T11, T12, T14 (confirmed and cancelled), T15, T21 storage (the link itself is S3). Not yet: display states and counts (S3), negative controls (S5).
