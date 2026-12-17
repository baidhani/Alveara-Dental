# ALV-N032 brief review request R02

- Document: docs/design/ALV-N032_PRE_IMPLEMENTATION_BRIEF.md (rev2), SHA-256 d6ce107152b7730b8e0b5d78f910dc21a5d804dff72dbe0ef2410c5ed8f0b4d4
- Base: c646ccd; rev1 at d31e4a7 (review R01 CHANGES_REQUIRED, .alveara/reviews/ALV-N032-BRIEF/R01.md). No code written. Push on hold.

Changes for R01:
1. D-1 owner decision: automatic no-show opt-in, off on upgrade; enabled instant recorded, only appointments starting at or after it; late independent; fee only through an automatic no-show (sections 0, 2, 5 step 4, AC-8, T-16/16b/16c).
2. Late notice bound to its start: new Notifications.RelatedAppointmentStartUtc; state row 1 resolves a rescheduled notice (5.1, AC-9, T-12/12b).
3. Fee posting: account row version + existing numbering, same-patient trigger and service check, rollback together, re-read then skip or bounded retry (8.1, 8.2, AC-10, T-F11..T-F14); system-opened account creator (D-3).

Decision requested: APPROVED / CHANGES_REQUIRED.
