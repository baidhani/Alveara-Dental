# ALV-N031 R01: next-story impact

- **ALV-N032 (late, no-show):** a no-show or past-start appointment shows its reminder as "No longer due" by the same rule (`ConfirmationReminderState`); marking no-shows needs no reminder change.
- **Any new appointment state or replacement path** must keep `ConfirmationReminderState.Of` and `OpenAppointments` in step (one rule, its query form).
- **Any new notification kind** must re-create the guard trigger and kind/shape checks the way `AddConfirmationReminders` did (the guard is now `GuardWithConfirmationColumns`).
- **Walkthroughs needing time to pass** can use the runner's opt-in `-ClockControl` (with `-InjectedClockUtc`); everything else stays on the default path.
- **ALV-N028:** rows N31-1 to N31-5; run the new spec with its own config, `-InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -ConfirmationReminderPollSeconds 3`.
