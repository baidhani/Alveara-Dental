# ALV-N031 brief review request R02

- Document: docs/design/ALV-N031_PRE_IMPLEMENTATION_BRIEF.md (rev2), SHA-256 31f777337828d9f27db156f74b5ce2fbb5a8025a3b596a8a2c67802db4ae4216
- Base: 2bfe02e; rev1 at fef90d5. No code written. Push on hold.

R01 items:
1. Summary range: section 6 (stored From/To dates, link opens the whole range), D-8, test T-21 (summary spanning a closure), schema T-18, negative control.
2. Precedence: section 6 table ordered NoLongerDue (cancelled, no-show, replaced, past start) -> Confirmed -> Open, one rule for list, Important count and banner; tests T-13b (past, never confirmed), T-13c; negative control.
3. Versioned confirmation: section 3 (PracticeCalendarVersion, 409 calendar_changed, row lock), D-9, test T-20 beside T-1 (stale confirm refused, 0 notifications, then reconfirm), negative control.

Also: D-7 recorded as the owner's decision (existing banner for everyone), section 7.

Decision requested: APPROVED / CHANGES_REQUIRED.
