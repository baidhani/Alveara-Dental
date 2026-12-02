# ALV-N027 slice 5, Part B: reversible notification visibility, bell refresh, follow-up help - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Design:** Addendum 03 revision 2 (`docs/design/ALV-N027_S5_ADDENDUM_03_REVERSIBLE_NOTIFICATION_VISIBILITY.md`), approved in review R02 (`.alveara/reviews/ALV-N027/ALV-N027_S5_ADDENDUM_03_REVIEW_R02.md`)
- **Base:** 666c4b2 (U-083 prerequisite, test infrastructure only) on 2a7c385
- **Items:** N27-S5-02 (F-169, owner ruling N27-2), N27-S5-01 (F-134, Q-5bv), N27-S5-13 (Q-5bx)
- **Owner Part B clarifications (2026-12-02):** all ten applied; see §3.

## 1. Changes

**Migration `20261202124524_ReversibleNotificationVisibility`:**
- Only the body of `TR_Notifications_Guard` changes. The model snapshot is unchanged.
- **Up:** the first rule (nothing but the read and deleted times may change) is copied unchanged. The second rule now allows `DeletedAtUtc` to go null → value (hide) and value → null (show again). It still refuses re-dating a set `DeletedAtUtc` and any change to a set `ReadAtUtc`.
- **Down:** re-creates the original text of `20261023035521`, character for character and unconditionally. It reads no row and no audit history.
- `TR_Notifications_NoDelete`, `CK_Notifications_Times` and every index are untouched.

**Server:**
- `GET api/notifications?status=hidden`:
  - the caller's own entries where `DeletedAtUtc` is set, ordered by `DeletedAtUtc` descending, then `CreatedAtUtc` descending, then `Id`
  - the same metadata-only `NotificationView`, plus `HiddenAtUtc`, which is null in the unread and history lists
  - any other status gets 400 `invalid_status`: "Ask for unread, history or hidden."
- `POST api/notifications/{id}/unhide`:
  - `[RequireCsrfToken]`, no permission
  - one conditional update (own, hidden → null)
  - a `NotificationUnhidden` audit entry with ids only
  - 404 `notification_not_found` for another person's id, the same as a missing one
- **Hide:** now writes a `NotificationHidden` audit entry with ids only. The 409 `notification_unread` refusal is unchanged.
- **Transactions:** Hide and Unhide share `ChangeAndAuditAsync`. One explicit transaction holds the conditional update and, only when it changed a row, the audit insert. If either fails, neither persists.
- **Clear history:** unchanged.

**Client:**
- `notificationsApi.ts`: the `hidden` status, `hiddenAtUtc` and `unhideNotification`.
- `NotificationsPage.tsx`:
  - a "Hidden" tab; each row shows "hidden {time}" and a **Show again** button
  - Clear history opens the shared `ConfirmDialog` "Clear your notification history?" ("Your read notices move to Hidden, where you can show them again. Nothing is deleted."). Cancel sends nothing.
  - the Q-5bx help text: "A due follow-up sends one notice per task and due time; changing the due time sends a new one. It does not repeat."
- `notificationSignals.ts` (F-134):
  - a plain `Event`: no id, count, name or text
  - sent only after a page's own server action succeeded: mark read, mark all read, hide, show again, clear, Open (after mark read), and a successful message load on the Messages page, which reads its notice on the server
- `NotificationBell.tsx`:
  - listens for the component's lifetime only; the cleanup removes the listener
  - each check is numbered, and an answer is applied only if no later-started check has already been applied. A late, older answer never replaces a newer count.
  - polling every 60 s and refreshing on focus are unchanged
- Form inventory: row **76c** was added deliberately (outside the original 139-row count).

## 2. Tests

**Backend:**
- **`ReversibleNotificationVisibilityMigrationTests`** (new, 3 tests; listed in the migration inventory as a clone rollback):
  - **The original text:** the `OriginalGuard` constant equals the literal in `20261023035521_AddNotificationCenter.cs`.
  - **After Up:**
    - the definition read back from `sys.sql_modules` is the new text
    - unread hide → 547; hide, then show again (still read), then hide again
    - re-dating → 51199; changing `ReadAtUtc` or any other column → refused; delete → 51200
  - **After Down:**
    - the definition is the original text
    - every notification and audit row is unchanged, compared column by column as text, including an audit row recording an earlier show-again
    - shown, hidden and unread rows stay as they are
    - the original rule applies again: show again → 51199, re-date → 51199, delete → 51200
  - **Up again:** the new text, and show again works.
  - **Comparison rule:** character for character. The only normalisation is trimming the trailing line break EF Core appends to each SQL batch (accepted by the owner). No substantive SQL text is normalised.
- **`NotificationVisibilityTests`** (new, 8):
  - the hidden list: own entries only, order, `HiddenAtUtc` equal to the stored value, still read, no subject, body or patient id; the other lists and the summary leave hidden entries out; the invalid-status message
  - Show again: quiet on a shown notice, CSRF required, another person's id → 404, missing id → 404, changed 1 then 0, audited once with exact fields, back in history and still read
  - Hide audited once; a repeat writes nothing; unread → 409 `notification_unread`
  - **Rollback:** with a test trigger refusing the two audit events, both Hide and Show again fail and leave no state change and no audit entry. With the trigger dropped, the same requests succeed.
  - **Two Show again requests at once** (3 rounds): exactly one change, the final state is shown, exactly one audit entry.
  - **Hide and Show again at once** (4 rounds): the final state agrees with the reported changes; audit counts equal 1 + the hide's change count, and the show-again's change count. Neither request is required to report 1.
  - **Clear history while Show again runs:** the entry ends wholly hidden or wholly shown; the cleared count and its audit text agree with that outcome; the unread entry is untouched; the notice is still read.
  - **Audit content scan:** no subject, body or patient id in any notification audit entry.
- **`NotificationSchemaTests`:**
  - The line-322 assertion (a hidden time is never re-dated) is kept.
  - The line-323 assertion (a hidden entry never comes back) is replaced by: show again succeeds, the entry stays read, and hiding again succeeds.
  - The direct unread hide now asserts 547; the public API keeps 409.
- The 3 existing notification classes are unchanged.

**Client** (`NotificationVisibility.test.tsx`, 10 tests):
- the Hidden view with its hidden time, and Show again (request, message, signal, axe)
- "Nothing hidden"
- Clear history asks first: Cancel sends nothing and no signal; Confirm sends one DELETE, then signals; axe on the dialog
- a refused action sends no signal
- Mark all read signals; the help text is shown
- the signal carries no data (a plain `Event`)
- the bell checks at once on a signal
- one listener whatever the rerenders, and none after unmount
- a late, older answer never replaces the newer count
- after rapid signals the newest completed state wins

**Walkthrough:** the "SLICE 5 PART B" scenario in `notifications-real-backend.spec.ts`.
- **Hard before and after:** only read notices are hidden, Clear history leaves unread ones, nothing is deleted, a hidden time is never re-dated, no audit entry holds message text.
- **Soft before the change, hard after:**
  - the bell drops to 0 straight after Mark all read and after Open message
  - the hidden list and `hiddenAtUtc`
  - Unhide over the API (quiet / once / repeat)
  - the Hidden view and Show again
  - the confirmation (text, Cancel sends nothing, Confirm)
  - the help text
  - the Hide and Unhide audit entries

**Negative controls** (planted, run, restored byte-identically; sha256 checked):

| Planted defect | Result |
|---|---|
| Down re-creates the new trigger instead of the original | migration tests 2/3: the Down test fails |
| Unhide skips its audit | visibility tests 2/8: six tests fail |
| Clear history sends without asking | client 9/10: the confirmation test fails |
| The bell ignores the signal | client 6/10: the four bell-signal tests fail |

## 3. Owner clarifications applied

1. **`notificationSignals.ts` carries no data:** a plain `Event`, proven by a test.
2. **Signals only after success:** sent after the awaited request resolves. The refused-hide test proves no signal is sent.
3. **Listener lifecycle:** registered in the bell's effect and removed in its cleanup. The rerender/unmount test proves it.
4. **Overlap protection:** numbered checks; the late-older-answer test.
5. **Rapid signals:** each starts a check, and the newest completed one decides. The rapid-signal test resolves the answers out of order.
6. **Explicit transaction for Hide and Unhide:** `ChangeAndAuditAsync`. Rollback is proven with the repository's audit-refusing trigger pattern (as in `BillingApiTests`).
7. **Concurrency tests:** final state plus exact audit counts. Neither request is required to report `Changed = 1`.
8. **Down comparison:** exact text. Only trailing line breaks after `END` (EF Core's batch ending) are trimmed.
9. **Direct unread hide → 547; the API keeps 409 `notification_unread`:** both asserted.
10. **Pre-change walkthrough:** existing business checks hard, presentation checks soft; every Part B check hard afterwards.

## 4. Runs (one at a time)

| Run | Tree | Result | Duration |
|---|---|---|---|
| 1. `NotificationSchemaTests` + `NotificationApiTests` + `MessageUnreadFilterTests` + `NotificationPermissionTests` | before | 92/92 | 415 s (estimate ~4 min) |
| 2. `notifications` walkthrough with the new scenario | before | 12 existing passed; Part B failed only its 13 soft checks, and every hard check passed | 105 s |
| 3a. `ReversibleNotificationVisibilityMigrationTests` | after | first 1/3: my test expected no line break after `END`, and EF Core adds one; fixed by trimming trailing line breaks only; rerun 3/3 | 32 s, then 35 s |
| 3b. `NotificationSchemaTests` | after | 56/56 | 256 s |
| 3c. `NotificationVisibilityTests` | after | 8/8 | 56 s |
| 3d. `NotificationApiTests` | after | 24/24 | 123 s |
| 3e. `MessageUnreadFilterTests` | after | 6/6 | 47 s |
| 3f. `NotificationPermissionTests` | after | 6/6 | 2 s |
| 3g. `RealMigrationInventoryTests` | after | 4/5: two ALV-N027 classes missing from the inventory. Reproduced on the exact base 2a7c385 in a temporary worktree (4/5), so pre-existing: **U-083**, repaired in the separate test-only commit 666c4b2 (5/5; 5/5 on that commit alone; negative control caught). With Part B: 5/5 | 3 s |
| 4. Client notification tests + presentation guard | after | 51/52 (my new test's locator also matched the page description), fixed, then 52/52 | 13 s, then 7 s |
| 5. `notifications` walkthrough | after | 13/13 | 74 s |
| 5. `notifications` walkthrough with every Part B check hard | after | 13/13 | 68 s |
| 6. `slice2-matrix` walkthrough | after | 10/10 | 126 s |
| 7. Full client unit run | after | **2684/2686**: the 2 failures are U-054 (`MfaEnrollmentRequired.test.tsx`). Not a green suite. | 222 s |
| 8. Build | after | ok | 9 s |
| 8. Mocked Playwright | after | 191 passed, 33 skipped | 25 s |
| Negative controls | planted | all four caught; files restored (sha256 equal) | 46 s, 62 s, 8 s, 25 s |
| Residue | | AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0; AlveraRestore_ 0 | |

**Stop conditions (R02):** not reached. The migration changes only the trigger body; no permission change; audit entries hold ids and fixed text only; Clear history neither deletes nor touches unread entries; Down only re-creates the original trigger text.

**Ledger:** `.alveara/PROGRAM_REGRESSION_LEDGER.md` row N27-S5B-1 (ALV-N028 obligation).
