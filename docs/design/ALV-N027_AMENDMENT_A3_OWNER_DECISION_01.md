# ALV-N027 Amendment A3 — Owner Decision 01

**Subject:** S3-01 dashboard content  
**Date:** 2026-11-28  
**Status:** OWNER_DECIDED — revise Amendment A3 before implementation

## 1. Decision

Remove the proposed **Safety alerts waiting for review** widget from the dashboard.

Do not replace it with another widget merely to preserve a widget count.

Patient-safety information remains in its existing patient context. When a patient's record is open before treatment, the existing patient safety panel is the authoritative place to display the patient's safety alerts. This decision does not change that panel or any existing patient-safety behavior.

## 2. Work removed from S3-01

Amendment A3 must remove all dashboard-specific safety work, including:

- `GET /api/safety/alerts/pending-review`;
- the dashboard safety widget and its client API/types;
- practice-wide pending-safety-alert discovery;
- dashboard-specific per-user/per-revision pending-review rules;
- dashboard safety ordering, response-shape and permission tests;
- dashboard tests for inactive-patient safety alerts; and
- any new index, migration, acknowledgement behavior or other implementation introduced solely for this widget.

No existing safety acknowledgement, safety-panel, patient-record or treatment workflow may be removed or changed by this scope reduction.

## 3. Approved dashboard composition

S3-01 contains the following operational content:

### 3.1 Today's schedule

- Visible only with `ViewSchedule`.
- Show up to five relevant appointments for the current practice-local day.
- Link to Calendar.
- Do not describe a capped list length as an exact total.
- Derive the day from the existing approved practice-time/session helper, never from the browser's local date or time zone.

### 3.2 My follow-ups due

- Visible only with `ViewFollowUps`.
- Show up to five open follow-ups assigned to the signed-in user that are overdue or due today.
- Future follow-ups must not occupy this widget.
- Link to My follow-ups.
- Do not derive or display an exact total from the capped existing response.

### 3.3 Unread messages

- Visible to ordinary signed-in users.
- Use the exact unread-inbox design from Amendment A3 option (a):
  `GET /api/messages?box=inbox&unread=true&page=1&pageSize=5`.
- Apply the unread filter before counting and paging so `total` is the exact unread count and `items` are the newest five unread messages.
- Preserve existing behavior when `unread` is absent.
- Reject `unread=true` with `box=sent` using the stable validation response specified by the amendment.
- Link to Messages.

### 3.4 Conditional setup notices

- These are contextual notices, not a permanent operational widget.
- Preserve the existing Practice Owner/Deployment Administrator notice behavior and permission boundaries.
- Show setup notices only when their corresponding action is needed and authorized.

## 4. Widget behavior

Each operational widget loads independently and has its own loading, empty, failed and retry states. One failed request must not hide or disable the other widgets. Requests remain cancellable and bounded by the amendment's timeout rule.

The old developer placeholder must be removed.

## 5. Relationship to the prior review

This owner decision supersedes the safety-widget portions of:

- `docs/design/ALV-N027_AMENDMENT_A3_S3-01_DASHBOARD.md`; and
- `.alveara/reviews/ALV-N027/AMENDMENT-A3-R01.md`.

Because the safety widget is removed, review correction CR-1 concerning inactive patients is no longer applicable to S3-01.

The following review corrections remain applicable:

- **CR-2:** use the exact unread-message option;
- **CR-3:** do not present capped appointment/follow-up list lengths as exact totals; and
- **CR-4:** use the authoritative practice-local source of today.

## 6. Required transition

Revise the dashboard amendment and return it as **A3 R02**. Its decision map must show:

1. removal of all dashboard safety-alert work;
2. the three operational widgets and conditional setup notices defined above;
3. resolution of the remaining CR-2 through CR-4 corrections; and
4. the focused tests for the revised scope.

Do not implement S3-01 until the revised A3 R02 amendment is reviewed and accepted.
