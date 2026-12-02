# ALV-N027 slice 5, Part A: messaging - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-01
- **Design:** Addendum 02 (`docs/design/ALV-N027_S5_ADDENDUM_02_MESSAGING_READ_CONTRACTS.md`), approved in review R01 (`.alveara/reviews/ALV-N027/ALV-N027_S5_ADDENDUM_02_REVIEW_R01.md`)
- **Base:** 5bc3896 (product identical to 1f6dabe)
- **Items:** N27-S5-03 (F-140), S5-04 (F-141), S5-05 (F-142), S5-06 (Q-5bw), S5-07 (Q-5by)
- **Owner Part A clarifications (2026-12-01):** all nine applied; see §3.

## 1. Changes

**Server (within the R01 boundary: two additive fields and their read projections):**
- `NotificationViews.cs`: `MessageView.SenderUserId`, and `MessageListItem.Recipients` (`IReadOnlyList<MessageRecipientView>`).
- `MessageService.ViewAsync`: passes `m.SenderUserId`. Every caller of `ViewAsync` is a participant read (get, thread, send result, replay).
- `MessageService.ListAsync`:
  - **Inbox:** the queries are unchanged, and `Recipients` is `[]` on the server.
  - **Sent:** one recipient query and one notification query, both limited to the page's message ids, plus one `ResolveAsync` call for all senders and recipients. No per-message or per-recipient query.
  - `RecipientCount` and `ReadCount` are derived from the same rows and keep their meaning.
  - Order is by name (ordinal, ignoring case), then by `UserId`.
- There is no change to send, replay, any write contract, permissions, audit, participant or not-found behaviour, the meaning of "read", or the database.

**Client:**
- `notificationsApi.ts`: the two fields.
- `ComposeMessage.tsx`:
  - The chosen recipients are shown by name under "Selected", each with Remove. The id is used only as a key and in the request.
  - A reply pre-fills the original sender unless the message is one's own.
  - The pre-fill follows the current reply target only: a new target removes the previous pre-filled person.
  - Once the person has changed the selection, a later pre-fill never overwrites it.
  - A server `recipient_unavailable` refusal is shown beside To.
- `MessagesPage.tsx`:
  - The Sent row shows "to A, B, C +k · read by X, Y +j", or "read by nobody yet" (`messagePresentation.ts`).
  - The thread articles carry `data-mine` and a mine/theirs class: a conversation layout, with sender ("You" for one's own) and time on each.
  - A late answer for a message opened earlier is ignored (request counter).
  - Opening another message closes the reply.
- `Notifications.css`: the conversation layout, using theme tokens only.

## 2. Tests

**Backend:** new `MessageReadContractTests` (8 tests):
- `SenderUserId` on get, thread, the send result and the replay, for the sender and for a recipient; non-participant 404 on get and thread unchanged
- Sent recipients in name-then-id order, including a case-insensitive tie broken by id; read times; counts equal to the derived values
- Inbox `recipients: []` from the server, with no other recipient's id anywhere in the row
- a disabled recipient is named
- Mark all read counts as read
- 25 recipients: `Recipients.Count == RecipientCount == 25`, no duplicate ids, all present, Inbox still `[]`
- Q-5bw: an empty or whitespace subject is stored as null
- Q-5by: exactly one `MessageReceived` notice per recipient, none for the sender

**Client:**
- `ComposeMessage.test.tsx` (8 tests):
  - the pre-fill is by name, with no GUID in the form text
  - a reply to one's own message has no pre-fill
  - Remove, then send to another person: the request carries only that person and not the sender
  - a new target replaces the pre-fill
  - a later pre-fill keeps the person's own selection and drops the earlier pre-fill
  - a reopened reply starts from its own target
  - the refusal is shown beside To with the typed text kept
  - accessibility
- `MessagesPage.test.tsx` (6 tests): the Sent row "first 3, +k" and readers with no GUID; "read by nobody yet"; the Inbox row names the sender only; list failure with Retry; the thread conversation (data-mine, You, time, plain text, the read line) with accessibility; a late answer for the earlier message never replaces the current one, and Reply is addressed to the new sender.
- `messagePresentation.test.ts` (5 tests).

**Negative controls** (planted, run, and restored byte-identically):

| Planted defect | Result |
|---|---|
| late-answer guard removed | the stale-answer test fails |
| pre-fill allowed to overwrite the person's selection | the overwrite test fails |

**Walkthrough:** a new "SLICE 5 PART A" scenario in `notifications-real-backend.spec.ts`.
- **Hard checks:** delivery, counts and reading.
- **Soft checks before the change:**
  - the Sent API and row names (with no id as text)
  - the Inbox `[]`
  - the Reply pre-fill and its successful send to the sender
  - the thread marking
- After the change, every check was made hard.

## 3. Owner clarifications applied

1. The existing classes `NotificationApiTests`, `MessageUnreadFilterTests` and `NotificationPermissionTests` ran with the new class. Their assertions are unchanged; no adaptation was needed.
2. One bounded recipient query for the page's ids only (§1).
3. The Inbox `[]` comes from the server; the backend test reads the raw response.
4. The remove test sends to another person and proves the sender id is absent. No zero-recipient send is treated as a success.
5. The reply target changing or closing clears the previous pre-fill. The late-answer test proves the wrong sender can't be pre-filled.
6. Ids are never visible text (GUID checks in compose, the Sent row and the walkthrough).
7. The person's own selection survives a later pre-fill.
8. The 25-recipient test proves `RecipientCount == 25`, no duplicates, and Inbox `[]`.
9. Pre-change business checks were hard and presentation checks soft; after the change, all are hard.

## 4. Runs (one at a time)

| Run | Tree | Result | Duration |
|---|---|---|---|
| Backend `NotificationApiTests` + `MessageUnreadFilterTests` + `NotificationPermissionTests` | before | 36/36 | 177 s |
| `notifications` walkthrough with the new scenario | before | 11 existing passed; the new test failed only its 10 soft checks | 99 s |
| Backend: the three classes + `MessageReadContractTests` | after | 43/44 (36 existing passed; 1 failure was the new test's own fixture: two staff profiles with one display name violate `IX_StaffProfiles_DisplayName`, so the tie was rebuilt as a display name against another account's username) | 195 s |
| `MessageReadContractTests` (fixed fixture) | after | 8/8 | 66 s |
| Client notifications tests + presentation guard | after | 33/33 | 5 s |
| `notifications` walkthrough | after | 12/12 | 65 s |
| `slice2-matrix` walkthrough | after | 10/10 | 123 s |
| Full client unit run | after | **2674/2676**: the 2 failures are U-054 (`MfaEnrollmentRequired.test.tsx`). Not a green suite. | 221 s |
| Build | after | ok | 8 s |
| Mocked Playwright | after | 191 passed, 33 skipped | 25 s |
| `notifications` walkthrough with every Part A check hard | after | 12/12 | 68 s |
| Residue | | AlveraTest_ 1 (2026-11-16 leftover); AlveraWalk_ 0; AlveraRestore_ 0 | |

**Stop conditions (R01):** not reached.
