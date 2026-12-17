# ALV-N036 R01: next-story impact

- **ALV-N031 (reminders):** a replaced original is Cancelled (category `replaced`), so it gets no reminder; its replacement is Scheduled and unconfirmed (Q-1), reminded like any new booking.
- **ALV-N032 (late, no-show):** never marks a replaced original (not Scheduled).
- **Any new plan edit that can change whether a booked item may be carried** must call `HoldPlanRowAsync` first and compare the caller's version against the row read under it (F-1/F-2); add it to `TreatmentPlanEditVersionTests`.
- **Any new report** counting appointments uses `ReportSupport.Appointments`/`NotReplaced`, not raw `Appointments`.
- **ALV-N028:** rows N36-1 to N36-5; U-111 preflight; run the new spec with its own config and `-DatabaseState SetUp`.
