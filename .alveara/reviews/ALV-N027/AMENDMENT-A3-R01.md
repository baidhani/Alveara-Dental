# ALV-N027 Amendment A3 Review — S3-01 Dashboard

**Review attempt:** AMENDMENT-A3-R01  
**Reviewed artifact:** `docs/design/ALV-N027_AMENDMENT_A3_S3-01_DASHBOARD.md`  
**Decision:** **CHANGES_REQUIRED**  
**Date:** 2026-11-28

## Ruling

The amendment now has the correct dashboard purpose and the correct safety-alert model. In particular, it no longer substitutes generic notifications or backup health for the owner-approved requirement: **patient-safety alerts waiting for the signed-in user's review**.

Implementation may not begin from this revision. The corrections below are narrow and do not require redesigning S3-01.

## Required corrections

### CR-1 — Exclude inactive patient records from the operational dashboard

Resolve D-A3-1 as **exclude inactive patients**.

An inactive patient record is not an operational record until it is reactivated. Its alerts remain stored and unchanged, but they must not appear in the dashboard's pending-review list while the patient is inactive. If the patient is reactivated and the alert is still Active without a matching acknowledgement for the signed-in user and current revision, it becomes pending again automatically.

Add proofs for:

1. an active alert on an inactive patient is excluded;
2. reactivating that patient makes it pending again when otherwise eligible; and
3. no acknowledgement or alert history is deleted or rewritten by inactivation/reactivation.

### CR-2 — Use the exact unread-message option

Resolve D-A3-2 as **option (a)**:

`GET /api/messages?box=inbox&unread=true&page=1&pageSize=5`

The filter must be applied before both the total count and paging, so `total` is the caller's exact unread-inbox count and `items` contains the newest five unread messages. `unread=true` with `box=sent` must be rejected with the amendment's stated stable 400 response. Existing calls without `unread` must retain their current behavior.

### CR-3 — Do not present capped list lengths as exact totals

The existing appointment list stops at 500 rows. The existing follow-up read stops at 200 rows, and its `count` is the number returned rather than the complete matching total. Therefore section 4.1 must not label values derived from those responses as exact counts.

For S3-01, keep the smaller design:

- **Today's schedule:** show the next five appointments in start order and link to Calendar. Do not show a total count from the existing array.
- **My follow-ups due:** show the first five applicable open tasks in due-date order, with due/overdue wording and a link to My follow-ups. Do not show computed overdue or due-today totals from the capped response.
- If the implementation later wants exact totals, that requires a server summary contract that performs exact database counts before paging; it must be specified and reviewed rather than inferred in the client.

Tests must include a capped-response case proving the dashboard does not display a misleading exact total.

### CR-4 — Name the authoritative source of “today”

The dashboard must derive `D` from the existing practice-time/session helper (`sessionToday` or its current approved equivalent), never from the browser's local date or time zone. If practice-time context is unavailable, the schedule and follow-up widgets must show an unavailable state rather than guess.

Add a client test in which the browser day differs from the practice day and prove the request uses the practice day.

## Accepted parts

Subject to the corrections above, the following are accepted:

- the per-user, per-revision pending-review definition;
- the `ViewClinicalDocumentation` permission boundary;
- the narrow `/api/safety/alerts/pending-review` response and server-side limit of five;
- severity-first, oldest-unreviewed-first stable ordering;
- no acknowledgement action on the dashboard itself;
- no use of generic notification summaries or backup status as the Alerts widget;
- independent widget loading, failure, retry, cancellation and timeout behavior;
- retention of the existing Practice Owner notice;
- no database migration or new index for this slice unless query evidence proves one is necessary.

## Review transition

Revise the amendment as A3 R02, map each correction to its exact section and proof, and return it for amendment review. No S3-01 implementation before A3 R02 is accepted.
