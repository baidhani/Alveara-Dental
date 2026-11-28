# ALV-N027 Amendment A3 (draft, 2026-11-28): N27-S3-01 dashboard widgets and the safety pending-review endpoint

- **Status: DRAFT - awaiting owner confirmation and independent review.** Nothing in this amendment is implemented. When it is approved, its text goes into the brief as section 0d, the S3-01 bullet under section 10 "Slice 3" points to it, and the decision record gets an addendum.
- **Scope:** N27-S3-01 only (F-008, U-045). No other slice 3 item changes.

## 1. Why the approved brief stops here (BR-8)
- The brief lists the N27-9 widgets as "today's schedule, my follow-ups due, unread messages, alerts, and the administrators' setup notices". It names no endpoints.
- **Owner ruling (2026-11-28):** "Alerts" means the **patient-safety alerts waiting for review**, as in the N27-9 proposal the owner approved. It does **not** mean urgent or important notification-inbox items, and it does not mean backup status. Those are separate product surfaces, and the dashboard calls neither `GET /api/notifications/summary` nor `GET /api/backup/status`.
- No existing endpoint lists safety alerts across patients. The only safety reads are per patient (`GET /api/patients/{id}/safety`, `.../safety/summary`). A new endpoint is needed, and the brief does not name one, so this amendment is required before code.
- Verify-first found a second gap, in unread messages (section 4.3). The owner decides it here, before code.

## 2. Definition: an alert waiting for review
An alert is **waiting for review by user U** when all of these hold:
1. It is an explicit `SafetyAlert` (allergies and medications are read live from the clinical record and are not alerts; clearances are not alerts).
2. `Status = Active`.
3. No `SafetyAlertAcknowledgement` exists with `AlertId = alert.Id`, `UserId = U` and `Revision = alert.Revision`.

This follows from the existing code, verified 2026-11-28 in `SafetyAlertService.cs` and `SafetyEntities.cs`:
- **Revision changes.** `Touch()` increments `Revision` on every change, every resolve and every reopen. Acknowledging does not change it.
- **Old acknowledgements stop counting.** `AcknowledgeAsync` stores one row per (alert, user, revision), and a unique constraint makes a repeat a quiet no-op. It refuses `alert_resolved` and `alert_changed` (a stale revision).

The rules that result:
- Acknowledging the current revision removes the alert from that user's list only.
- Changing an alert, or reopening a resolved one, gives it a new revision, so it is pending again for everyone, including users who acknowledged an earlier revision.
- Resolving removes it, because it is no longer Active.
- **Merged patients.** Alerts move to the surviving patient (verified: `PatientOwnedData.cs` lists `SafetyAlerts`, `SafetyAlertVersions` and `SafetyAlertAcknowledgements` as patient-owned), so a merged-away record has none. No extra rule is needed.
- **Inactive patients.** **Owner decision D-A3-1** (section 6). The default is to include them: an active alert is still a safety fact, and the existing per-patient read does not filter by `IsActive`.

## 3. New endpoint: `GET /api/safety/alerts/pending-review`
- **Authorization:** authenticated, with `[RequirePermission(Permission.ViewClinicalDocumentation)]`, the same permission as the existing safety reads and acknowledgement. Without it the response is the shared 403 and no data is returned. The scope is the same as the per-patient safety read, so the endpoint adds no per-patient restriction that the current read lacks.
- **Caller:** the signed-in user's id from the session (`ClaimTypes.NameIdentifier`, as in `SafetyController.Actor`). There is no user parameter, so a caller can never ask for another user's list.
- **Query parameters:** none. Unknown parameters are ignored.
- **Response 200 (`Cache-Control: no-store`):**
  ```json
  {
    "total": 7,
    "items": [
      { "alertId": "guid", "patientId": "guid", "patientName": "First Last", "mrn": 100023,
        "title": "Anticoagulant: warfarin", "severity": "Critical", "revision": 3, "updatedAtUtc": "2026-11-28T15:04:05+00:00" }
    ]
  }
  ```
  - `total`: the number of alerts waiting for review by the caller. It is counted on the server over all of them, not just the five returned.
  - `items`: **at most 5**, in the order given in section 3.1.
  - `patientName` is `PatientDirectory.DisplayName` (`First Last`), the same form used elsewhere.
  - `mrn` is `Patient.Mrn` (a number), shown by the client as the patient header shows it ("MRN n").
  - `updatedAtUtc` is `UpdatedAtUtc ?? CreatedAtUtc`, the time the current revision began.
  - **Nothing else is returned:** no `Detail`, `SourceNote`, `Category`, `SourceItemId`, row version, actor ids, resolution fields, allergy, medication or diagnosis data. A test pins the exact property set (section 5).
- **Ordering (section 3.1):** by severity rank, most urgent first (`SafetySeverities.Rank`: Critical, High, Moderate, Low; an unknown value sorts last), then by `updatedAtUtc` ascending (oldest unreviewed first), then by `alertId` so the order is stable.
- **Empty list:** `{ "total": 0, "items": [] }`.
- **Errors:** the shared 401 and 403. There is no 404, because the endpoint has no subject.
- **Side effects:** none. It is a read: no audit row, the same as the existing safety GETs. It is idempotent.
- **Performance:** one query for the count and one for the first five, both using the existing acknowledgement index on (AlertId, UserId, Revision). No new index or migration. The page loads it once, with no polling.
- **Placement:** `SafetyController` (route under `api/safety/alerts/`) and a small query method. The method goes in a new `SafetyPendingReview.cs` rather than in the already large `SafetyAlertService`. The view record goes in `SafetyViews.cs`.

## 4. The widgets (client, `DashboardPage`)
Each widget is shown only when the viewer holds its permission. **A widget that is not shown makes no request.** Each widget loads on its own, with loading, failed (with a Retry button) and empty states, an explicit 10-second timeout, and an abort when the page is left. A failing widget never hides the others. There is no automatic retry.

| Widget | Permission | Endpoint | What it shows |
|---|---|---|---|
| Today's schedule | ViewSchedule | existing `GET /api/appointments?from=D&to=D` (D = today in the practice day) | Count, then the first 5 by start: `startLocal` time, `patientName`, `providerName`. Link to the Calendar. |
| My follow-ups due | ViewFollowUps | existing `GET /api/follow-ups/mine?status=open` | Count overdue (`overdue = true`) and count due by the end of today, then the first 5 (the server already orders by `dueAtUtc`): title, due time, overdue marker. Link to My follow-ups. |
| Unread messages | any signed-in user | see 4.3 | See 4.3. Link to Messages. |
| Alerts (safety alerts waiting for review) | ViewClinicalDocumentation | **new** `GET /api/safety/alerts/pending-review` | `total`, then up to 5 rows: severity, title, patient name and MRN. Each row links to `/patients/{patientId}/safety` (the existing Safety tab route, which itself needs ViewClinicalDocumentation). |
| Setup notices | ManageUsers | none new | The existing `PracticeOwnerNotice`, unchanged. |

### 4.1 Verified fields (2026-11-28, before finalizing)
- `GET /api/appointments`:
  - Requires `ViewSchedule`. `from` and `to` are `yyyy-MM-dd`; a bad range returns 400 `invalid_range`.
  - Without `includeAll` it returns booked appointments only (`Status = Scheduled`), ordered by `StartUtc`, capped at 500.
  - `AppointmentView` has `PatientName`, `ProviderName`, `StartLocal`, `StartUtc`, `Status` and `FlowState`.
- `GET /api/follow-ups/mine?status=open`:
  - Requires `ViewFollowUps`. The caller's own open tasks, ordered by `DueAtUtc`, capped at 200 with `more`.
  - `FollowUpView` has `Title`, `DueAtUtc`, `Overdue`, `PatientId`, `Priority` and `Kind`.
  - **It has no patient name.** The widget shows title and due time only and links each row to the follow-ups page. No server change is made for names.
- `GET /api/messages?box=inbox&page=1`:
  - No permission attribute; it always returns the caller's own inbox.
  - The default page size is 25 and the maximum is 100, newest first.
  - `MessageListItem` has `IsUnread`, `SenderName`, `Subject`, `Priority` and `SentAtUtc`.
  - **The page `total` counts the whole inbox, not unread, and there is no unread filter.**
- `GET /api/notifications/summary`: `unread` counts **all** unread notifications, including backup alerts, staff-inactivation alerts and others, not just messages. It is not a message count, and under the owner's ruling the dashboard does not call it.
- Session and permissions: `useAuth().hasPermission(...)` is the client gate used across the shell (verified in `PracticeOwnerNotice`).

### 4.2 Today
"Today" is the practice day from `sessionToday()` in `src/alveara-client/src/time/practiceTime.ts` (verified: `CalendarPage` uses the same helper). It is not the browser's local date. If the practice zone is unknown, `sessionToday()` returns null and the schedule widget shows its failed state; it never guesses a date.

### 4.3 Unread messages: owner decision D-A3-2
No existing endpoint returns an exact unread-message count. Options:
- **(a) Recommended.** Add an optional `unread=true` filter to the existing `GET /api/messages` (inbox only), so `total` is the exact unread count, and request `pageSize=5`.
  - The response shape is unchanged. Without the parameter, behaviour is unchanged.
  - Server tests: the filter is applied, it is the caller's inbox only, `sent` together with `unread=true` returns 400 `invalid_box`, and paging works.
  - Cost: about 10 server lines and 1 test class.
- **(b)** No server change. Show the unread messages among the newest 25, labelled honestly as "Unread among your 25 newest messages", with no total.
- **(c)** Drop the count. Show the newest 5 messages with an unread marker.

## 5. Tests (written with the code, shown before any run)
**Server: a new class, `SafetyPendingReviewTests` (DB-backed, the existing `SafetyTestBase`).**
- **Definition:**
  - Active and unacknowledged is pending.
  - Acknowledged at the current revision is not pending.
  - Acknowledged by **another** user is still pending for the caller (per-user isolation, using two users).
- **Revision:**
  - Acknowledge, then change the alert: pending again.
  - Acknowledge, resolve, then reopen: pending again.
  - An acknowledgement of revision n does not count at revision n+1.
- **Resolve:** a resolved alert is never listed, even when unacknowledged.
- **Ordering:**
  - Critical before High before Moderate before Low.
  - Within one severity, the older `updatedAtUtc` comes first.
  - The id tie-break is stable.
- **Limit:**
  - With 7 pending: `total = 7` and `items.Count = 5`, and they are the first five by the order.
  - With none: `{ total: 0, items: [] }`.
- **Minimum shape:**
  - The JSON property set of an item is exactly `alertId, patientId, patientName, mrn, title, severity, revision, updatedAtUtc`.
  - Detail and source-note text seeded on the alert does not appear anywhere in the response body.
- **Permission:**
  - A role without ViewClinicalDocumentation gets 403 with no body data.
  - Unauthenticated gets 401.
- **Idempotency:** two reads give the same result, and a read writes no audit row.

**Client: vitest, the dashboard tests.**
- **Per role:** for each default role in `src/test/defaultTabPermissions.json` (or its equivalent fixture), mock `fetch`, render the dashboard, and assert that every requested URL belongs to a widget whose permission the role holds. A role without ViewClinicalDocumentation makes **no** request to `/api/safety/alerts/pending-review`. No role ever requests `/api/notifications/summary` or `/api/backup/status`.
- **Per widget:** loaded, empty, and failed with Retry, while the other widgets still render.
- **Alert rows:** each links to `/patients/{id}/safety`. No detail text is rendered.
- **Placeholder:** the placeholder text is gone (U-045).

**Run sizes (focused, measured class timings):** the server class is expected to take 40-90 s and the client files a few seconds, so each is under 5 minutes and runs without asking, after the code is shown.

## 6. Owner decisions in this amendment
- **D-A3-1, inactive patients:** default **include**. The alternative is to exclude `IsActive = false`.
- **D-A3-2, unread messages:** option (a), (b) or (c) in 4.3. Recommendation: **(a)**.

## 7. Not changed
- No migration and no new index.
- The notification bell and the backup page are not touched.
- The acknowledgement rules are not changed.
- There is no acknowledgement action on the dashboard: acknowledgement stays on the Safety tab, where the alert's full text is read first.
- S3-02, S3-06 and S3-11 are untouched.
