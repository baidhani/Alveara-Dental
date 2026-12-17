# ALV-N028 G9 - stage 7 evidence (treatment plans, completion, target dates, booking)

Session CC-20261123-q4vn, 2026-12-12. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-07.spec.ts`, manifest steps S07.0010-S07.0180 (status BUILT), on Alice Anderson: dentist1 plans and completes, frontdesk1 books, admin revises the catalog fee. Plans: P1 "Restorative plan" (L3000 tooth 14 O, L4000 tooth 15), P2 "Second filling plan" (L3000 tooth 24 O, renamed "Upper left filling", withdrawn), P3 "Earlier care" (L2000, adopted), P4 "Exam plan" (L1000, L5000 tooth 38, L2000).

| Step | Source | What it proves |
|---|---|---|
| S07.0010 | 6.01 | L3000 on tooth 14 takes the catalog fee 180.00 |
| S07.0020 | 6.02 | adding L4000 (950.00) gives 1,130.00, shown on the plan card |
| S07.0030 | 6.03 | L3000 revised to 195.00: P1 keeps 180.00, a new plan takes 195.00 |
| S07.0040 | 6.04 | completing L3000 against a stage-5 FINALIZED encounter makes one 180.00 charge and records that encounter; adoption and an append-only amendment name it too; another patient's encounter is refused and completes nothing; the finalized encounter reads back identical (F-103, OD-06 as amended) |
| S07.0050 | 6.05 | the same idempotency key replays the same completion; a new key is refused `items_not_completable`; one charge |
| S07.0060 | 6.06 | withdrawing needs a reason; the item stays, marked withdrawn; the estimate drops |
| S07.0070 | Step 121 | the four plans render with actions; no diagnosis has an old reference to tie |
| S07.0080 | Step 122 | no adoptable completion -> no "Adopt earlier completions" button |
| S07.0090 | Steps 123-124 | rename needs a reason, makes revision 2 "Renamed"; compare gives Before/After titles |
| S07.0100 | Steps 125-127 | a blank target date stays unscheduled; book + unlink (reason required, recorded); plan withdrawal needs a reason; "Show withdrawn plans" lists it (F-188) |
| S07.0110 | Steps 128-131 | a decline needs a reason; answer, revision number and plan history agree |
| S07.0120 | Steps 136-138 | Daniel: plan and diagnosis forms explain why they are unavailable |
| S07.0130 | Steps 155a-155b | a target date taken off restores Unscheduled with history; revise needs a reason |
| S07.0140 | Steps 156-157 | each revision carries its reason |
| S07.0150 | Step 158 | the comparison names the rationale change; an answer with a blank "who gave this answer" is accepted |
| S07.0160 | Step 159 | a past target date is refused `past_target_date` and saves nothing until confirmed; then Overdue, not booked; the follow-up stays open; the patient copy shows "Plan reference: ALICE-EXAM-1" (F-221) |
| S07.0170 | Step 160 | no adopt button with nothing to adopt |
| S07.0180 | L1175 | a target date books nothing and creates no appointment; the follow-up stays open; booking from the item links a live appointment, which closes the follow-up (F-185) |

## Test-side decisions (logged assumptions)

1. **Legacy completion seed (test-only).** Adoption accepts only a procedure "completed the old way"; those routes answer 410. As in `e2e/completion-adoption-real-backend.spec.ts`, the test writes that one state row and its history event into the chain database (guarded to `AlveraChain_<32 hex>`). No product change.
2. **Follow-up timing left at the default.** The unscheduled-treatment pass runs every 300 s; the chain host's settings are not changed. S07.0160 and S07.0180 poll up to 330 s per transition, which makes a stages 0-7 run about 17 minutes.
3. **R05 "clearing a date needs a reason".** The product's schedule call carries no reason; clearing is recorded in the plan history. The reason requirement is proven on unlinking, withdrawing, declining, renaming and revising.
4. The L3000 catalog fee is 195.00 from stage 7 on (R05 6.03); later stages must expect that for new plans.

## Runs (partial, stages 0-7 in numeric order)

| Run | Id | Result |
|---|---|---|
| dev26 | 2b72581d | **122 PASS, 0 FAIL, exit 0** (16.7 min) |
| dev27 | 153bafd2 | **122 PASS, 0 FAIL, exit 0** (16.5 min) - confirmation with F-103/F-188/F-221/F-185 IN_PLACE |

No product change. No credentials or clock tokens in this file.
