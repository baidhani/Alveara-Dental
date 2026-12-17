# ALV-N028 G9 - stage 11 evidence (recall, follow-ups, outside parties, notifications, messages)

Session CC-20261123-q4vn, 2026-12-13. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-11.spec.ts`, manifest steps S11.0010-S11.0120 (status BUILT), on Alice Anderson. The chain clock stays at 22:40 practice time on 2026-01-15 (from S09.0160). Every due time is computed from the chain clock, not the machine clock.

| Step | Source | What it proves |
|---|---|---|
| S11.0010 | 9.01 | the practice recall interval is saved; Alice's interval 0 is refused (400), 120 is saved and the screen shows "120 days" |
| S11.0020 | 9.02 | dentist1 creates a follow-up owned by hygienist1, due two days after the chain clock; it is in hygienist1's My follow-ups and in no one else's |
| S11.0030 | 9.03 | hygienist1 completes it with a note; Created and Completed events are kept across reload; completing again on the old version is refused |
| S11.0040 | 9.04 | work-queue filters by owner, closed status, due soon and combined give the exact task sets; an unknown status is 400 |
| S11.0050 | 9.05 | manager1 adds "Chain Dental Lab" (LabVendor) and "Dr Chain Periodontist" (ReferralProvider); both are listed; the same name with a different contact is 409 `party_exists` |
| S11.0060 | 9.06 | dentist1 creates a referral and a lab case ("Crown tooth 15", Zirconia, A2), each linking referral-letter.pdf from S10.0030; case history and Alice's timeline show both |
| S11.0070 | 9.07 | valid moves are accepted (referral to Completed; lab case through InProgress and Received and sent back with a note); Draft -> Completed is 409 `status_invalid` and not offered; a remake without a note is 400; each history holds the creation and every move |
| S11.0080 | 10.01 | a follow-up due two minutes before the chain clock gives exactly one followup.due delivery for hygienist1 (admin delivery history, by the task's source key); after another 60-second reminder pass there is still exactly one; hygienist1's unread count rises by one |
| S11.0090 | 10.02 | marking it read lowers the count on the very next request and stays read after reload |
| S11.0100 | 10.03 | dentist1's message to frontdesk1 linked to Alice: no list carries the patient id; the message opens on the API and on the screen; no clinical terms travel with it; no notification payload carries the subject |
| S11.0110 | 10.04 | the admin notification history lists recipient, status and time for each delivery, and no patient content (name, id, subject, body, task title) |
| S11.0120 | Step 114 | Alice's resolved alerts show who resolved each and why, on the API and in the collapsed "Resolved alerts" section on the screen; an urgent message to frontdesk1 raises an unread notice; opening each unread message through its inbox link clears every message notice |

## Differences from R05 (later approved decisions win)

1. **Outside cases are run by dentist1, not manager1 (PD-24).** The referral letter is a clinical document, which the Office Manager may not read. manager1 still adds the outside parties.
2. **"Exactly one notification" is checked through the admin delivery history, by the task's source key.** That is the place every delivery is recorded. The source key holds the task id without hyphens (`FollowUpEntities.ReminderSourceKey`).
3. **History order is not asserted.** Case and follow-up histories are ordered by time and then by a random id. Under the injected clock all moves share one instant, so their order varies between runs. That is U-123, now also recorded for `ExternalCaseService.Documents.cs:96`. The step checks that every move is present.
4. **The anticoagulant alert shows its latest resolution.** Stage 5 resolves it (dentist1), reopens it and resolves it again (hygienist1, "Stopped again, confirmed by phone"). The resolved list correctly shows the latest one.

## Runs (stages 0-11 in numeric order)

| Run | Id | Result |
|---|---|---|
| 45 | 3d1f2a52 | exit 2: the evidence builder refused F-134 in the S11.0090 title (not a tracked exception); title fixed |
| 46 | c1276f24 | S11.0070 failed: history includes the creation entry and its order varies (U-123); comparison made order-independent |
| 47 | 1b8f6f1b | S11.0080 failed: the test searched the source key for the id with hyphens; fixed |
| 48 | 6946a837 | S11.0120 failed: the test expected the first resolution of a reopened alert; fixed |
| 49 | 1ac86769 | S11.0120 failed: the resolved alerts sit in a collapsed section the test did not open; fixed |
| 50 | 7615edba | S11.0120 failed: the test skipped a message without an error when its link was not matched and hit the default 30 s limit; it now opens each unread message notice by id, waits for the message response, and fails naming any notice left |
| 51 | ff99e141 | PASS 172, FAIL 0, exit 0, 19.4 min |
| 52 | d9642f89 | PASS 172, FAIL 0, exit 0, 19.4 min (confirmation) |

All failures were in the test. No product change was made.

## Checks

- `node scripts/chain/ChainManifest.mjs --check-specs`: clean.
- The spec type-checks under strict TypeScript.
- This file holds no credentials or clock tokens.
