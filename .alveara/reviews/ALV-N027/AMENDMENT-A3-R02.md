# ALV-N027 Amendment A3 R02 Review — S3-01 Dashboard

**Review attempt:** AMENDMENT-A3-R02  
**Reviewed artifact:** `docs/design/ALV-N027_AMENDMENT_A3_R02_S3-01_DASHBOARD.md`  
**Decision:** **ACCEPTED**  
**Date:** 2026-11-28

## Ruling

Amendment A3 R02 is accepted for implementation of **ALV-N027 S3-01 only**.

It correctly incorporates `ALV-N027_AMENDMENT_A3_OWNER_DECISION_01.md` and closes the applicable corrections from `AMENDMENT-A3-R01.md`:

- all dashboard-specific safety-alert work is removed without changing existing patient-context safety behavior;
- no replacement widget is invented merely to preserve a widget count;
- unread messages use an exact caller-owned inbox filter before counting and paging;
- capped appointment and follow-up responses are not presented as exact totals; and
- the schedule and follow-up widgets use the established practice-local session source for today and refuse to guess when it is unavailable.

## Accepted dashboard scope

The dashboard contains:

1. **Today's schedule** for viewers with `ViewSchedule`, limited to the next five relevant appointments and linked to Calendar.
2. **My follow-ups due** for viewers with `ViewFollowUps`, limited to five overdue or due-today tasks and linked to My follow-ups.
3. **Unread messages** for signed-in users, showing the exact unread total and newest five unread inbox messages.
4. **Conditional setup notices**, preserving their existing authorization and conditions.

The independent loading, empty, unavailable, failed-with-retry, cancellation and timeout behavior is also accepted.

## Implementation conditions

- Implement only the contracts and behavior described by A3 R02.
- Do not add a safety widget, safety-list endpoint, generic notification widget or backup-status widget under S3-01.
- Preserve existing `GET /api/messages` behavior when `unread` is absent or false.
- The server must apply `unread=true` before both the exact count and paging, using the signed-in recipient's own unread state.
- Do not display appointment-array length, follow-up `count`, or client-computed due totals as exact totals.
- Do not use the browser's calendar day as a fallback.
- Write the listed tests with the implementation and show the code to the owner before running them, as the amendment states.

## Review transition

S3-01 implementation may proceed. Return its implementation and focused evidence through the normal ALV-N027 handoff/review process. This acceptance does not authorize S3-02, S3-06, S3-11 or any other unreviewed slice.
