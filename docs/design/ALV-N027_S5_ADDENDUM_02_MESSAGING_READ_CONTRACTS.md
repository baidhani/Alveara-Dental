# ALV-N027 Slice 5 – Addendum 02: Messaging read contracts

- **Story:** ALV-N027, slice 5 Part A (messaging). Items N27-S5-03 (F-140) and N27-S5-05 (F-142, owner ruling N27-3).
- **Revision:** 1
- **Status:** PROPOSED for independent review. No Part A code before approval. F-141 and the Q-5bw / Q-5by tests need no contract change, but Part A stays together until this review returns.
- **Session:** CC-20261123-q4vn
- **Base:** `main` at f28c20c (verify-first report accepted by the owner on 2026-12-01)
- **Migration:** none
- **Permission change:** none

## 1. Why

- **F-140:** Reply cannot pre-fill To with the original sender, because `MessageView` (`src/Alveara.Api/Architecture/Notifications/NotificationViews.cs:32`) carries the sender's name but not their user id.
- **F-142:** the Sent list shows only "to N, read by M" (`MessagesPage.tsx:60`), because `MessageListItem` (`NotificationViews.cs:37`) carries counts only.

Both need a new field on an existing read contract.

## 2. Contract changes (additive)

### 2.1 `MessageView`: add `SenderUserId`

```csharp
public sealed record MessageView(Guid Id, Guid ThreadId, Guid? InReplyToMessageId, string SenderName, bool IsFromMe, string? Subject, string Body, string Priority,
    DateTimeOffset SentAtUtc, bool HasPatientLink, IReadOnlyList<MessageRecipientView> Recipients, DateTimeOffset? MyReadAtUtc, Guid SenderUserId);
```

- **Value:** `Message.SenderUserId`, from the message row already loaded.
- **Disclosure:** `MessageView` is returned only to participants (the sender or a named recipient). This is enforced today by `IsParticipantAsync` (`MessageService.cs:190`) on `GET api/messages/{id}`, by the participant filter on `GET api/messages/threads/{threadId}` (`:135`), and on send and replay. A non-participant gets the same 404 as a missing message. Nothing changes there.
- **Client use (F-140):**
  - Reply pre-fills To with `SenderUserId` (shown by `SenderName`) when the replier is not the sender (`IsFromMe == false`).
  - When `IsFromMe` is true, nothing is pre-filled.
  - The person can remove or change the pre-filled recipient.
  - There is no Reply all.
  - If the sender's account is disabled, the send is refused as today (`MessageService.cs:78-80`, `recipient_unavailable`), shown beside the To field. The pre-fill does not bypass that rule.

### 2.2 `MessageListItem`: add `Recipients`, for the Sent box only

```csharp
public sealed record MessageListItem(Guid Id, Guid ThreadId, string SenderName, bool IsFromMe, string? Subject, string Priority, DateTimeOffset SentAtUtc,
    int RecipientCount, int ReadCount, bool IsUnread, IReadOnlyList<MessageRecipientView> Recipients);
```

- **Element type:** the existing `MessageRecipientView(Guid UserId, string Name, DateTimeOffset? ReadAtUtc)`, unchanged (`NotificationViews.cs:35`). Its fields:
  - `UserId`: the recipient's account id, from `MessageRecipients.RecipientUserId`
  - `Name`: the recipient named by the shared actor-name rule (§2.4)
  - `ReadAtUtc`: the recipient's read time as defined in §3, or null
- **Filled only when the list is the Sent box** (`box=sent`, all rows `IsFromMe == true`). **For the Inbox it is always an empty list.** An Inbox response never names other recipients or carries read times. This matches the existing rule that read receipts are shown to the sender only (`MessageView` remarks; `ViewAsync`, `MessageService.cs:214`).
- **Ordering:** deterministic. By `Name` (ordinal, ignoring case), then by `UserId`. This is the same order the thread view uses (`:215`), with the id as the tie-breaker.
- **Size:** at most 25 per message. `MessageService.MaxRecipients = 25` is enforced at send (`:52`), so the list is never longer, and paging of the Sent list is unchanged.
- **Duplicates:** impossible. Recipient ids are de-duplicated at send (`:50`, `.Distinct()`), and `MessageRecipients` is keyed `(MessageId, RecipientUserId)`.
- **Query cost:** one extra query per page (recipient rows of the page's message ids), plus one name-resolution call. The read times come from the `Notifications` rows that `ReadCount` already queries (`:167`).

### 2.3 `RecipientCount` and `ReadCount`: kept unchanged

Both stay, with exactly the same values for both boxes. For the Sent box:
- `RecipientCount == Recipients.Count`
- `ReadCount == Recipients.Count(r => r.ReadAtUtc != null)`

A test asserts both equalities. Existing consumers keep working.

### 2.4 Naming, including disabled and missing accounts

`Name` uses `ClinicalNames.ResolveAsync` / `ClinicalNames.Name`, as everywhere else in messaging:
1. the linked staff profile's display name
2. otherwise the username, or "Deployment Administrator" for that account kind
3. otherwise, for an id with no account, the shared fallback "Staff member"

- **Disabled account:** named as above. Disabling does not remove the account. The read state stays as recorded.
- **Missing account:** cannot arise through the application, because accounts are never deleted. If it happens through direct database changes, the shared fallback applies and the row still appears.

## 3. What "read" means (unchanged, disclosed)

A recipient's `ReadAtUtc` is the `ReadAtUtc` of **their own `MessageReceived` notification** for that message (`Notifications` with `MessageId` and `RecipientUserId`). It is set:
- when the recipient opens the message or its thread (`MarkReadAsync`, `MessageService.cs:194`, audited once as `MessageRead`, ids only); **or**
- when the recipient uses **Mark all read** or marks that notice read on the notifications page (`NotificationService.MarkAllReadAsync` / `MarkReadAsync`, not audited). **That counts as read even if the message itself was never opened.**

This addendum does not change that meaning. The Sent row says "read", the same word the thread view already uses (`MessagesPage.tsx:108`). Hiding a read notice (Hide / Clear history) does not change its read time.

## 4. Presentation (client)

A Sent row shows, after the subject and time:
- **Recipients:** the first 3 names in DTO order, then "+k" when there are more (k = total − 3). For example: "to Ana, Ben, Cy +2".
- **Readers:** "read by" and the first 3 names of recipients with a read time (in DTO order), then "+j" when there are more. "read by nobody yet" when there are none. "read by everyone" is not used; names stay explicit.
- The names are plain text, with no links.
- The thread view's existing per-recipient line (`MessagesPage.tsx:108`) is unchanged.

## 5. Audit, transaction and idempotency

- **Audit:** no new audit event. Read endpoints record nothing new (`MarkReadAsync` already records `MessageRead` with ids only).
- **Transaction / idempotency:** both changes are read-only projections. Send, replay and the request hash are unchanged.

## 6. Tests

**Backend (`NotificationApiTests` / a new `MessageReadContractTests`):**
- `SenderUserId` equals the sender in the views returned to the sender and to a recipient
- a non-participant still gets 404
- the Sent list carries `Recipients` in the defined order, with read times matching the notifications
- `RecipientCount` and `ReadCount` equal the derived values
- the Inbox list carries an empty `Recipients` for every row (also when the caller is one of several recipients)
- a disabled recipient is still named
- Mark all read by a recipient makes them "read" in the sender's Sent row (documents §3)
- 25 recipients come back in a full list
- the existing tests for subject-optional (Q-5bw) and one notice per recipient (Q-5by) are added as separate tests

**Client:**
- Reply pre-fills the original sender; a reply to one's own message pre-fills nothing; the pre-fill can be removed
- the Sent row shows the first 3 then "+k", the readers likewise, and "read by nobody yet"
- the Inbox shows no recipient names
- the conversation layout (F-141)

**Walkthrough:** the notifications spec. Reply pre-fill, the Sent row names and readers, and the thread layout.

## 7. Stop conditions

- The change needs anything beyond the two additive fields and their projections.
- Any permission or participant rule changes.
- The Inbox would need recipient data.
- An existing authorization or not-found expectation changes.
