# ALV-N031 brief review request R01

- Document: docs/design/ALV-N031_PRE_IMPLEMENTATION_BRIEF.md (rev1), SHA-256 d87ec286094c18f46e60c8b8fbc4e01faa4c1a406c5fb51873fa94ad69122df2
- Base: 2bfe02e. No code written. Push on hold.
- Sources: OD-34, plan item 65c, combined brief Part B section 6 (D-6 and the calendar-confirmation safeguard).

Please check in particular:
1. Restart and missed opening time (5.1): late same-day send, no backfill (D-1).
2. Overlapping runs (5.2): unique index as the guarantee, app lock only to skip (D-3).
3. Confirmation/cancellation display derived at read time, stored row unchanged (6), and the new RelatedAppointmentId column (D-2).
4. Upgrade defaults send nothing until the calendar is confirmed; reminders begin on the next business day after confirmation (T-1, T-2, D-5).
5. Appointments on closed days (section 4 window rule, D-4).
6. D-7: no per-user pop-up style exists; owner decision needed.
7. Test list (section 10) and negative controls.

Decision requested: APPROVED / CHANGES_REQUIRED.
