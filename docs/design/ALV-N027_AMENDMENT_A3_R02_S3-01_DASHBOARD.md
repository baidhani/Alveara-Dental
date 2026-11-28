# ALV-N027 Amendment A3 R02 (2026-11-28): N27-S3-01 dashboard content

- **Status: DRAFT R02 - for amendment review.** Nothing in this amendment is implemented. When it is accepted, its text goes into the brief as section 0d, the S3-01 bullet under section 10 "Slice 3" points to it, and the decision record gets an addendum.
- **Supersedes:** `docs/design/ALV-N027_AMENDMENT_A3_S3-01_DASHBOARD.md` (the R01 draft, kept unchanged as the reviewed artifact).
- **Inputs:** review `.alveara/reviews/ALV-N027/AMENDMENT-A3-R01.md` (CHANGES_REQUIRED, CR-1 to CR-4) and owner decision `docs/design/ALV-N027_AMENDMENT_A3_OWNER_DECISION_01.md` (OWNER_DECIDED).
- **Scope:** N27-S3-01 only (F-008, U-045). No other slice 3 item changes.

## 0. Decision map

| # | Source | Requirement | Resolved in | Proof |
|---|---|---|---|---|
| 1 | Owner decision 01, sections 1-2 | Remove all dashboard safety-alert work | Section 2 | T-C1, T-C2 (no request to any safety endpoint, for any role) |
| 2 | Owner decision 01, section 3 | Three operational widgets and conditional setup notices | Section 3 | T-C1 to T-C9 |
| 3 | CR-1 (inactive patients) | No longer applicable: the safety widget is removed (owner decision 01, section 5) | Section 2 | none needed |
| 4 | CR-2 | The exact unread-message option (a) | Section 4 | T-S1 to T-S7, T-C5 |
| 5 | CR-3 | Do not present capped list lengths as exact totals | Sections 3.1 and 3.2 | T-C6 |
| 6 | CR-4 | The authoritative source of "today" | Section 3.5 | T-C7, T-C8 |
| 7 | Owner decision 01, section 4 | Independent loading, empty, failed and retry states; cancellable and bounded; placeholder removed | Section 3.6 | T-C4, T-C9 |

## 1. Why the approved brief stops here (BR-8)
- The brief lists N27-9 widgets but names no endpoints.
- Verify-first (2026-11-28) found that no existing endpoint returns an exact unread-message count:
  - the `total` from `GET /api/messages` counts the whole inbox;
  - the `unread` from `GET /api/notifications/summary` counts every kind of notification.
- The amendment therefore adds one narrow filter to an existing endpoint (section 4), before code.

## 2. Removed: dashboard safety alerts (owner decision 01)
- **Not built:**
  - `GET /api/safety/alerts/pending-review`;
  - a dashboard safety widget and its client API and types;
  - any practice-wide discovery of pending safety alerts;
  - dashboard-specific pending-review, ordering, response-shape, permission or inactive-patient rules and tests;
  - any index, migration or acknowledgement change made for that widget.
- **Unchanged:**
  - the patient Safety tab and the header safety strip;
  - acknowledgement (`AcknowledgeAsync`);
  - every existing safety read and write, and every patient-record and treatment workflow.

  The patient's own safety panel stays the authoritative place for that patient's alerts.
- **No replacement widget** is added to keep the count.
- **Also not called by the dashboard:** `GET /api/notifications/summary` and `GET /api/backup/status`, which belong to separate product surfaces.

## 3. The dashboard (client, `DashboardPage`)
A widget is rendered only when the viewer holds its permission. **A widget that is not rendered makes no request.**

### 3.1 Today's schedule (CR-3)
- **Permission:** `ViewSchedule`.
- **Request:** the existing `GET /api/appointments?from=D&to=D`, where D comes from section 3.5. The server applies no new filter.
- **Verified response:**
  - `ViewSchedule` is required. Booked appointments only (`Status = Scheduled`), ordered by `StartUtc`, capped at 500.
  - `AppointmentView` has `StartUtc`, `EndUtc`, `StartLocal`, `PatientName`, `ProviderName` and `FlowState`.
- **Shown:**
  - Up to the **next five** appointments in start order. "Next" means `EndUtc` is after the current instant, so an appointment still in progress stays listed. Rows are taken in server order.
  - Each row: start time (`StartLocal`, HH:mm), patient name and provider name.
  - A link **Open Calendar** (`/calendar`).
- **Never shown:** a count or total derived from the array length. When more than five remain, the widget says "More appointments today in the Calendar" with no number.
- **Empty state:** "No more appointments today."

### 3.2 My follow-ups due (CR-3)
- **Permission:** `ViewFollowUps`.
- **Request:** the existing `GET /api/follow-ups/mine?status=open`.
- **Verified response:**
  - `ViewFollowUps` is required. The caller's own open tasks, ordered by `DueAtUtc` ascending, capped at 200 with `more`.
  - `count` is the number returned, not the total matching.
  - `FollowUpView` has `Title`, `DueAtUtc`, `Overdue`, `Priority` and `Kind`. **It has no patient name.**
- **Eligible:** `overdue = true`, or a due date that is on or before D in the practice zone.
  - The due date is `DueAtUtc` converted with the session practice zone (`sessionLocalInput`, its date part).
  - Future tasks are excluded.
  - Because the server orders by due time ascending, the eligible tasks are a prefix of the response. The 200 cap therefore cannot hide an eligible task while fewer than five are found.
- **Shown:**
  - Up to the first five eligible tasks.
  - Each row: title, then "Overdue" or "Due today" with the due time.
  - A link **Open My follow-ups** (`/follow-ups`).
- **Never shown:** an overdue total, a due-today total, or `count`. When more than five are eligible, the widget says "More in My follow-ups" with no number.
- **Empty state:** "Nothing overdue or due today."

### 3.3 Unread messages (CR-2)
- **Permission:** none beyond being signed in. The server applies none; the endpoint always returns the caller's own inbox.
- **Request:** `GET /api/messages?box=inbox&unread=true&page=1&pageSize=5` (section 4).
- **Shown:**
  - "**N unread**", where N is `total`. This is exact, because the server counts after the unread filter.
  - Up to the five newest unread messages: sender, subject (or "(no subject)"), priority marker and sent time.
  - A link **Open Messages** (`/messages`).
- **Empty state:** "No unread messages."

### 3.4 Conditional setup notices
- The existing `PracticeOwnerNotice` is kept unchanged: the same conditions, the same `ManageUsers` boundary and the same Deployment Administrator wording.
- It is a contextual notice, not a permanent widget. It renders only while its action is needed and authorized, otherwise nothing.

### 3.5 "Today" (CR-4)
- D is `sessionToday()` from `src/alveara-client/src/time/practiceTime.ts`, the helper `CalendarPage` uses (verified 2026-11-28). It is never the browser's local date or time zone.
- "Now" is the current instant, which is time-zone independent. It is used only for the "next" rule in 3.1.
- When `sessionToday()` returns null (the practice zone is unknown or unusable):
  - the schedule and follow-up widgets show "Practice time is unavailable, so today's items cannot be shown." They make **no request** and never guess;
  - the messages widget does not depend on D and loads normally.

### 3.6 Behaviour of every widget
- **Independent loading:**
  - each widget loads by itself;
  - its states are loading, loaded, empty, failed (with **Retry**), and the unavailable state from 3.5;
  - one failure never hides or disables another widget.
- **Bounded and cancellable:**
  - each request has an explicit 10-second timeout through an `AbortController`;
  - leaving the page aborts it;
  - a late response after an abort is ignored;
  - there is no automatic retry and no polling, and Retry sends one new request.
- **Failure wording:** "This could not be loaded." No server text is shown.
- **Page text:**
  - the placeholder `EmptyState` ("Nothing to show yet ...") and the "Real content arrives with later feature stories" description are removed (U-045);
  - the page heading stays "Dashboard", without the description.
- **Every viewer has at least one widget:** the messages widget needs no permission. This is verified: the Messages menu entry in `moduleRegistry.ts` has no `requiredPermission`, and `GET /api/messages` has no permission attribute. So no role sees an empty dashboard, and no "nothing here" text is needed.

## 4. Server change: an optional `unread` filter on `GET /api/messages` (CR-2)
- **Contract:** `GET /api/messages?box=inbox|sent&page=&pageSize=&unread=true|false`.
  - **`unread` absent or `false`:** behaviour is exactly as today (verified: `MessageService.ListAsync`, inbox = the caller is a recipient, newest first, `total` = all matching rows, default page size 25, maximum 100).
  - **`unread=true` with `box=inbox`:**
    - the query is first restricted to messages whose `Notification` row for the caller has `ReadAtUtc = null`. That row is the same per-recipient read state that `MessageListItem.IsUnread` reports today;
    - **then** `total` is counted, **then** ordering and paging apply;
    - `total` is therefore the caller's exact unread-inbox count, and `items` are the newest unread ones.
  - **`unread=true` with `box=sent`:** 400 with the stable body `{ "error": "invalid_box", ... }` and the problem `("box", "unread_inbox_only", "Unread applies to the inbox only.")`.

    This reuses the endpoint's existing `invalid_box` code (the `NotificationException` style). The problem code `unread_inbox_only` is new, so a client can tell this case from an unknown box.
  - **A value of `unread` that is not a boolean:** the framework's standard model-binding 400, as for the other parameters.
- **Response shape:** unchanged (`MessagePage`: `items`, `total`, `page`, `pageSize`).
- **Permission and auth:** unchanged. Authenticated, the caller's own inbox only, with no user parameter.
- **Side effects:** none. Reading does not mark anything read. It is idempotent.
- **Placement:**
  - one optional `bool? unread` parameter on `NotificationsController.ListMessages`, passed through;
  - one `Where` and one validation in `MessageService.ListAsync`.

  The change is about 10 lines, with no migration and no index.
- **Client:** `listMessages` in `notificationsApi.ts` gains optional `{ unread, pageSize }`. Existing callers are unchanged.

## 5. Tests (written with the code, shown to the owner before any run)
**Server: `MessageUnreadFilterTests` (DB-backed, existing notification test base).**
- **T-S1:** without `unread`, the result equals the current behaviour: the same items, order and `total` for a mixed read/unread inbox (regression).
- **T-S2:** `unread=true`. With 7 unread and 3 read, `pageSize=5` gives `total = 7`, five items, all unread, newest first.
- **T-S3:** `total` is counted after the filter. Page 2 of the same request returns the remaining 2, and `total` stays 7.
- **T-S4:** per-user isolation. The same message to users A and B, read by A only, is unread for B and not listed for A.
- **T-S5:** `box=sent&unread=true` returns 400, `invalid_box` with the problem code `unread_inbox_only`.
- **T-S6:** reading the list changes no `ReadAtUtc` (idempotency). Two reads give the same result.
- **T-S7:** a message read after the first call drops out of the next call, and `total` decreases by one.

**Client: vitest, the `DashboardPage` tests and `notificationsApi` tests.**
- **T-C1, per role:**
  - For each default role in the role/permission fixture (`src/test/defaultTabPermissions.json` or its current equivalent), mock `fetch` and render the dashboard.
  - Every requested URL must belong to a widget whose permission the role holds.
  - A role without `ViewSchedule` makes no `/api/appointments` request, and likewise for `ViewFollowUps` and `/api/follow-ups/mine`.
- **T-C2:** for every role, no request goes to any `/api/safety/` path, `/api/notifications/summary` or `/api/backup/status`.
- **T-C3:** the schedule widget shows the next five by start and excludes an appointment that has already ended. The follow-up widget shows overdue and due-today tasks and excludes a future task.
- **T-C4:** each widget's loading, empty and failed-with-Retry states. With one widget failing, the other two still render. Retry sends exactly one new request.
- **T-C5:** the messages request URL is exactly `box=inbox&unread=true&page=1&pageSize=5`. "N unread" shows `total`, not the item count (total 12 with 5 items shows "12 unread").
- **T-C6, capped response (CR-3):**
  - An appointment array of 500 and a follow-up page with `count = 200, more = true` are shown with no number derived from either. Only five rows appear, plus the "More ..." wording.
  - Assert that the text "500", "200" or any computed overdue or due-today total is absent.
- **T-C7, CR-4:**
  - Mock the system clock so the browser day differs from the practice day (practice zone `Pacific/Auckland`, browser time zone UTC, at 2026-11-28T20:00Z, which is 29 November in the practice).
  - Assert that the request uses `from=2026-11-29&to=2026-11-29`.
  - Assert that a follow-up due 2026-11-29 practice time counts as due today.
- **T-C8:** with the practice zone unavailable (`sessionToday()` returns null), the schedule and follow-up widgets show the unavailable text and make no request. The messages widget still loads.
- **T-C9:** the placeholder text is gone (U-045). Leaving the page aborts the in-flight requests, and a late response does not update the page.
- **API unit:** `listMessages(box, page)` without options builds the same URL as today, and with options adds `unread=true&pageSize=5`.

**Run sizes (focused, measured class timings):** the server class is expected to take 30-80 s and the client files a few seconds, so each is under 5 minutes and runs without asking, after the code is shown.

## 6. Not changed
- No migration, no new index and no new endpoint. The only server change is the optional filter in section 4.
- The notification bell, the notification list, the backup page, the Safety tab and acknowledgement are not touched.
- S3-02, S3-06 and S3-11 are untouched.
