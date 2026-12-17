# ALV-N031 owner decisions during implementation

| Id | Date | Decision (owner, verbatim where quoted) |
|---|---|---|
| OD-N031-1 | 2026-12-11 | Calendar version required on every calendar edit (not only on confirmation): "Requiring the calendar version on every edit is the right choice. It prevents one administrator from silently overwriting another's changes." |
| OD-N031-2 | 2026-12-11 | File-size exception: "we have an exception for the alveradbcontext file to go over 600. a one-time N031 exception for that change. The N036 exception was specific to N036." Scope: the ALV-N031 change to src/Alveara.Api/Data/AlveraDbContext.cs (722 -> 711 lines at S1 2e41954: two DbSet lines added, the PracticeSettings block moved out to Data/PracticeSettingsModel.cs). Any later growth needs its own decision. |
| OD-N031-3 | 2026-12-11 | Evidence: preserve the initial S1 run (g1_focused.log, 12m22s, 159/176, 17 failures) in docs/design/evidence/ALV-N031/s1/; later runs in measured groups under 10 minutes. S1 final results 75/75 and 101/101 verified by the owner. |
| OD-N031-4 | 2026-12-11 | S2 focused tests prioritise the core safeguard: upgrade defaults send nothing; a stale confirmation leaves reminders paused; a valid confirmation enables sending at the next business day's opening. Push on hold. |
