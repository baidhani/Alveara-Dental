# ALV-N027 Slice 5 – Addendum 03: Reversible notification visibility

- **Story:** ALV-N027, slice 5 Part B. Item N27-S5-02 (F-169, owner ruling N27-2: "a Show hidden view and Unhide, reversible and audited (ids only), plus a confirmation on Clear history. Nothing is deleted").
- **Revision:** 2 (applies review R01, `.alveara/reviews/ALV-N027/ALV-N027_S5_ADDENDUM_03_REVIEW_R01.md`, CHANGES REQUIRED: Down no longer depends on audit history; see §9)
- **Status:** PROPOSED for independent review (revision 2). **No Part B implementation before approval** (this also holds F-134 and Q-5bx, which stay in Part B).
- **Session:** CC-20261123-q4vn
- **Base:** `main` at f28c20c
- **Migration:** **yes, one** (a trigger change only; no table or column change). This is an exception to the brief's "slice 5 has no migration", made because the verify-first report found Unhide impossible under the current trigger. The owner has directed that it be proposed rather than dropped.
- **Permission change:** none

## 1. Why a migration is needed

`TR_Notifications_Guard` (migration `20261023035521_AddNotificationCenter`, unchanged since) refuses, with error 51199, any update after which a previously set `DeletedAtUtc` is null or different:

> "A read time and a deleted time are set once and never change."

Unhide must clear `DeletedAtUtc`, so the application cannot do it today. Nothing else needs changing: `TR_Notifications_NoDelete` (INSTEAD OF DELETE, error 51200) and `CK_Notifications_Times` (`DeletedAtUtc IS NULL OR (ReadAtUtc IS NOT NULL AND DeletedAtUtc >= ReadAtUtc)`) already give the right rules for hidden entries.

## 2. Meaning of the states (unchanged)

- `DeletedAtUtc` is **visibility state in the recipient's own list**, never physical deletion. Null means shown. A value means hidden from the recipient's own lists and counts since that time. The column keeps its name; renaming it would be an unrelated schema change.
- `ReadAtUtc` is set once and never changes. Unhiding does not make a notice unread.
- Only a **read** notice can be hidden, and only by its recipient. This is enforced by the service and by `CK_Notifications_Times`.
- Physical deletion stays impossible (`TR_Notifications_NoDelete` is kept unchanged).

## 3. The migration (`ReversibleNotificationVisibility`)

**Up** re-creates `TR_Notifications_Guard` with the same first rule, which refuses any change to `RecipientUserId`, `Kind`, `Priority`, `CreatedAtUtc`, `MessageId`, `RelatedPatientId`, `RelatedDocumentId`, `RelatedOtherDocumentId` and `SourceKey`. Its second rule becomes:

- `ReadAtUtc`: once set, never cleared or changed (unchanged).
- `DeletedAtUtc` may change only in these two ways:
  - **hide:** null → a value (the value must satisfy `CK_Notifications_Times`, so the notice must already be read)
  - **unhide:** a value → null
- Changing a set `DeletedAtUtc` to a *different* value directly (value → other value) is refused. Re-hiding after an unhide goes null → value again.

```sql
IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
           WHERE (d.[ReadAtUtc] IS NOT NULL AND (i.[ReadAtUtc] IS NULL OR i.[ReadAtUtc] <> d.[ReadAtUtc]))
              OR (d.[DeletedAtUtc] IS NOT NULL AND i.[DeletedAtUtc] IS NOT NULL AND i.[DeletedAtUtc] <> d.[DeletedAtUtc]))
    THROW 51199, 'A read time is set once; a notification is hidden or shown again, never re-dated.', 1;
```

`TR_Notifications_NoDelete`, every check constraint and every index stay exactly as they are.

**Down** re-creates the **original** `TR_Notifications_Guard` text from migration `20261023035521`, exactly, and **unconditionally**.
- It does not query audit history or any notification row. It refuses nothing.
- It leaves every notification row and every audit row untouched.

**Why this is safe:** the original trigger constrains only *future* updates. A row whose `DeletedAtUtc` is currently null is valid under the original schema, whatever its past hides and unhides. A currently hidden row is valid too. Rolling back the application version also removes the Unhide operation, so the restored trigger again refuses any later value → null or re-dating change, as before.

**Ledger:** the migration and its Up/Down tests go into `.alveara/PROGRAM_REGRESSION_LEDGER.md` as an ALV-N028 obligation.

## 4. Contracts

### 4.1 The hidden list (read)

- **Route:** `GET api/notifications?status=hidden&page=&pageSize=`, a new value of the existing `status` parameter (today `unread` or `history`).
- **Who:** any signed-in user, **own entries only** (the existing `Own(userId)` base, but with `DeletedAtUtc IS NOT NULL` instead of `IS NULL`).
- **Order:** newest hidden first (`DeletedAtUtc` descending), then `CreatedAtUtc` descending, then `Id`.
- **Response:** the existing `NotificationPage` of `NotificationView`, plus **one additive field** `HiddenAtUtc` (`DateTimeOffset?`). It is null in the unread and history lists and set in the hidden list.
- **Content:** the same metadata as today. Kind, priority, times, the message id, the sender's name for a message notice, and whether there is a patient link. Never a subject, body, patient name, patient id or file name (the existing rule of `NotificationService`).
- **Counts:** the bell summary and the unread and history lists still exclude hidden entries.
- **Invalid status:** any other `status` value still gets 400 `invalid_status`. The message names `unread`, `history` or `hidden`.

### 4.2 Unhide (write)

- **Route:** `POST api/notifications/{id}/unhide`, with `[RequireCsrfToken]` and a signed-in user. No permission, like Hide.
- **Effect:** one conditional statement:
  `UPDATE Notifications SET DeletedAtUtc = NULL WHERE Id = @id AND RecipientUserId = @caller AND DeletedAtUtc IS NOT NULL`
  The entry returns to the caller's history list. It stays read.
- **Response:** `NotificationResult(Changed)`: 1 when it was unhidden, 0 when it was already shown.

### 4.3 Hide and Clear history

- **Hide** (`DELETE api/notifications/{id}`) is unchanged in effect: a conditional update sets `DeletedAtUtc` on one **read**, shown, own entry. An unread entry is refused 409 `notification_unread` (unchanged). The new part is the audit (§5).
- **Clear history** (`DELETE api/notifications/history`) is unchanged: a **bulk soft-hide** of every read, shown entry of the caller's own, in one transaction, audited `NotificationsCleared` with the count only. It never touches unread entries and never deletes anything.
- **Client:** Clear history requires the **shared confirmation dialog** (`ConfirmDialog`, an A4 surface) before the request is sent. The dialog says the notices move to "Hidden" and can be shown again, and that nothing is deleted. Cancelling sends nothing. The form inventory gets the row deliberately.

## 5. Audit (identifiers only)

| Action | EventType | EntityType | Entity id (`TargetUserAccountId`) | Actor | Details (fixed text) |
|---|---|---|---|---|---|
| Hide one | `NotificationHidden` (new) | `Notification` | the notification id | the caller | "A notification was hidden from the person's own list." |
| Unhide one | `NotificationUnhidden` (new) | `Notification` | the notification id | the caller | "A notification was shown again in the person's own list." |
| Clear history | `NotificationsCleared` (existing) | `Notification` | the caller's user id | the caller | "{n} read notification(s) removed from the person's own list." (unchanged) |

- An audit entry is written **only when the statement changed a row** (`changed > 0`), in the same transaction as the change. Each operation is a transaction: the conditional update plus the audit insert.
- No names, notification text, subject, body, patient id or file name ever enter `Details`. A test scans the audit rows for a planted subject, body and patient id, extending the existing `No_audit_entry_and_no_log_line_holds_…` test.
- The administrator's metadata history (`GET api/admin/notifications/history`, ViewNotificationAuditHistory) is unchanged. It shows the current `DeletedAtUtc`; the hide and unhide history is in the audit log.

## 6. Ownership, idempotency and concurrency

| Case | Outcome |
|---|---|
| Another person's notification id (hide or unhide) | 404 `notification_not_found`, the same as a missing id (existing `RequireOwnAsync`) |
| Hide an unread notice | 409 `notification_unread`; nothing changes |
| Hide an already hidden notice | 200, `Changed = 0`; no audit |
| Unhide a shown notice | 200, `Changed = 0`; no audit |
| Unhide a hidden notice | 200, `Changed = 1`; one `NotificationUnhidden` audit |
| Hide and unhide of the same notice at the same moment | each statement is a single conditional update, so the final state is whichever ran last. Each that changed a row writes exactly one audit entry; neither fails. |
| Two unhides at once | exactly one changes the row and audits; the other is `Changed = 0` |
| Clear history while an unhide runs | the bulk statement and the single update are each atomic. The unhidden entry is either re-hidden by the clear (and counted) or left shown; never partly changed. |

## 7. Tests

**Migration:**
- Up: hide, unhide, then re-hide succeed. Re-dating a hidden entry directly is refused (51199). Clearing `ReadAtUtc` is refused. Changing any other column is refused. Physical delete is refused (51200). An unread hide is refused (`CK_Notifications_Times`).
- Down (unconditional) restores the original trigger text. Checked by reading the trigger definition back from `sys.sql_modules` and comparing it with the original migration text.
- After Down, a row that was hidden, unhidden and is now shown stays as it is. A row still hidden stays as it is. No notification or audit row changes (row checksums before and after).
- After Down, the original rule applies again: clearing a set `DeletedAtUtc` is refused (51199), and physical delete is still refused (51200).
- `NotificationSchemaTests` lines 322-323 currently assert "hidden can never be cleared". They are adapted to the new rule and listed before editing.

**Service/API:**
- the hidden list (own only, order, content)
- unhide (own only, idempotent, audited, CSRF)
- hide is audited
- the concurrency cases above
- the audit-content scan

**Client:**
- the Hidden view and Unhide
- the Clear history confirmation (confirm sends, cancel sends nothing)
- the guard and allowlist row

**Walkthrough** (`notifications`):
- hide, show hidden, unhide
- Clear history asks first
- the database still refuses deletion

## 8. Stop conditions

- The migration needs anything beyond the trigger body.
- A permission changes.
- Any audit entry would need a name or content.
- Clear history would need to delete or touch unread entries.
- The Down path would need anything beyond re-creating the original trigger text.

## 9. History

**Revision 1** (943c464), reviewed in R01, CHANGES REQUIRED. Revision 1 proposed that Down refuse while any `NotificationUnhidden` audit row exists, on the grounds that the old rule could not describe that history. The reviewer found this unjustified: rollback would depend on application audit history, while the original trigger only constrains future updates and every current row is valid under it.

**Revision 2:**
- Removes the audit-dependent refusal and its test.
- States that Down re-creates the original trigger unconditionally and leaves rows and audit history untouched.
- Adds the read-back and unchanged-rows tests.

Everything else is retained exactly as reviewed in R01: the Up rules, the physical-delete trigger, owner scoping, transactional audit writes, the idempotency cases, the hidden-list contract and the Clear history confirmation.
