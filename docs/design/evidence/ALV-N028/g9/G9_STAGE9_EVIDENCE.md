# ALV-N028 G9 - stage 9 evidence (billing)

Session CC-20261123-q4vn, 2026-12-12. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-09.spec.ts`, manifest steps S09.0010-S09.0170 (status BUILT). billing1 records payments, adjustments, documents and responsibility on Alice Anderson; admin keeps the catalog; manager1 reads; dentist1 completes procedures. Daniel Diaz (Carla Diaz's ward since S02.0110) gets his first encounter and an L1000 charge here.

| Step | Source | What it proves |
|---|---|---|
| S09.0010 | 7.01 | one L3000 charge of 180.00 (the plan fee from stage 7); the balance owed equals the last running balance, entries are numbered without gaps, `/billing/verification` is consistent |
| S09.0020 | 7.02 | a 50.00 cash payment (stored as -50.00) lowers the balance by 50.00; replaying the same key records nothing |
| S09.0030 | 7.03 | a payment larger than the balance is refused 400 beside the amount ("A payment cannot be more than the balance owed (N USD)") and the account is byte-for-byte unchanged |
| S09.0040 | 7.04 | a 30.00 payment is reversed: a reason is required (400), the reversal names the payment and the reason, the payment stays on the ledger, the balance returns; a second reversal is 409 `already_reversed` |
| S09.0050 | 7.05 | an adjustment without a reason is refused with "An adjustment needs a reason, so the history explains it." and nothing is recorded; -10.00 with a reason is on the ledger |
| S09.0060 | 7.06 | PUT and DELETE on ledger entries answer 404/405 and change nothing; the Account history table has no Edit or Delete button |
| S09.0070 | 7.07 | two concurrent payments on the same account version: one 200, one 409; exactly one entry recorded (the browser side stays with billing-real-backend and billing-ledger-real-backend, as the manifest maps it) |
| S09.0080 | 7.08 (F-114) | statement balance and line count equal the ledger; receipt for the 50.00 payment issued once; a second preview is 409 `receipt_exists` naming the receipt and issuing the old preview again creates nothing; a replacement preview names the receipt it replaces, needs a reason (400 without), gets the next receipt number, records the reason and supersedes the first; replacing the first again is 409 `receipt_replaced`; a statement cannot be a replacement; the statement CSV starts Practice / Patient,Alice Anderson / Statement / As of 2026-01-15 hh:mm (America/Chicago); the PDF is application/pdf |
| S09.0090 | 7.09 | Daniel's L1000 charge (75.00); his responsibility is Carla Diaz (RegisteredGuarantor); Carla's guarantor summary shows Daniel owing 75.00 and the total equals the accounts; payers are exactly Daniel (the patient) and Carla (registered guarantor), Carla by default; Brian as payer is 400 `payer_not_eligible`; Carla pays 75.00 and is named as payer (PD-18) |
| S09.0100 | 7.10 | L6000 added at 40.00, revise without a reason 400, revised to 45.00 with a reason, inactivated with a reason; both versions and both reasons kept; still in the list |
| S09.0110 | 7.11 | a second L6000 is 409 `procedure_exists`; the list count is unchanged |
| S09.0120 | Step 120 | manager1's Billing screen shows the ledger's balance and one row per entry; the account verifies |
| S09.0130 | Step 132 | billing1 opens Daniel's Billing screen (balance $0.00); billing1 changing the guarantor is 403 and the guarantor stays Carla |
| S09.0140 | Step 133-135 | Alice is responsible for herself (Self); her payers start with the patient and every other one has a PD-18 relationship; Daniel's Billing screen names Carla Diaz |
| S09.0150 | Step 139-146 | responsibility needs a party (400); Carla recorded as responsible for Alice with a reason becomes an eligible and default payer; Carla pays 20.00; its receipt gets the next number (PD-17); Alice recorded as responsible again; the history keeps both reasons; Carla stays eligible for earlier payments |
| S09.0160 | L726 (F-118) | the chain clock is advanced to 22:40 practice time on 2026-01-15 (UTC already the 16th); L5000 on tooth 38 completed then; the timeline gives `sourcePerformedOn` 2026-01-15 and "Completed procedure performed 2026-01-15"; the Timeline screen shows the 15th in the practice date format and never the 16th; a second statement's CSV has the L5000 line and the balance at head and foot; Cash is a payment method |
| S09.0170 | L141 | T9999 "Time test" at 55.00 placed on a new plan for Daniel; inactivating needs a reason (400) and a usage confirmation (409 `usage_confirmation_required`); with both it is inactive, stays in the list, keeps the reason in its history, and the plan keeps the item |

## Differences from R05 text (documented, not loosened)

- **7.01, 7.02 and 7.04 balances.** R05's literal balances (180.00, 130.00, back to 180.00) assume an account holding only the filling. In the accumulated chain Alice also has the other stage 7 charges. The steps assert the 180.00 charge and that every balance moves by the exact amount from the balance found at the start of the stage.
- **7.03.** R05 allows either rule ("credit or refusal"). The product refuses. The step asserts the refusal and that nothing changes.
- **7.04.** The reversed payment is a separate 30.00 payment. This keeps the 50.00 payment unreversed so it can carry the receipt in 7.08, because a reversed payment has no receipt.
- **F-118.** The clock is moved instead of back-dating, because the product refuses a performed time earlier than the plan's creation (a correct rule). **Stages 10-14 run with the chain clock at 22:40 on 2026-01-15** and must book future days.

## Runs (partial, stages 0-9 in numeric order)

| Run | Id | Result | Cause (all test-side; no product change) |
|---|---|---|---|
| dev31 | 12e9c549 | FAIL S09.0020, rest of stage 9 skipped | a payment is a negative ledger amount |
| dev32 | a3d75624 | FAIL S09.0030 | an overpayment is refused, not held as credit |
| dev33 | afbf9621 | FAIL S09.0160 | a procedure cannot be dated before its plan; F-118 now moves the clock |
| dev34 | 6042007c | FAIL S09.0160 (screen only; the API date was already right) | the date is shown in the Timeline section |
| dev35 | 6028552a | FAIL S09.0170 | T9999 was added to a finished plan (`plan_finished`); a new plan is used |
| dev36 | 2e6f7db1 | **144 PASS, 0 FAIL, exit 0** (17.3 min) | - |
| dev37 | ec8346dc | **144 PASS, 0 FAIL, exit 0** (17.4 min) | confirmation with F-114 and F-118 IN_PLACE |

No product change. No credentials or clock tokens in this file.
