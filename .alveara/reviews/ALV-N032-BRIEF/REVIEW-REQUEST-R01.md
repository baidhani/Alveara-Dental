# ALV-N032 brief review request R01

- Document: docs/design/ALV-N032_PRE_IMPLEMENTATION_BRIEF.md (rev1), SHA-256 b5fc674e3b83d6fc241572ea56985d54833ab8b7b6664020e67e0181504ee1f9
- Base: c646ccd. No code written. Push on hold.
- Sources: OD-35, plan item 65d, combined brief Part B section 7 (D-7, D-7b), owner instruction 2026-12-11 (late 10, no-show 30, fee off by default; automatic no-shows only; at most once per appointment; reversible by an authorized user with a reason; never production).

Please check in particular:
1. Check-in racing the job (5.3): row version decides; undone check-ins never auto no-showed; manual vs automatic.
2. Restart, retry and missed passes (5.4, 5.5): today only (D-2); per-appointment transactions; unique index and row version as guarantees.
3. Notification recipients (6): FrontDesk/OfficeManager with a sign-in session today, plus the booked provider's account (D-4).
4. Fee flow (8): new NoShowFee kind and AppointmentId column, one fee per appointment ever, fee and no-show in one transaction (D-7), system recorder (D-3), allocatable like a Charge (D-5), every consumer in 8.4, production unchanged.
5. Upgrade safety (D-1) and the owner-attention note on practices that do not use check-in.
6. Refused reversals are not audited today; proposed route-only refusal audit (D-8).
7. Test list (section 10) and negative controls.

Decision requested: APPROVED / CHANGES_REQUIRED.
