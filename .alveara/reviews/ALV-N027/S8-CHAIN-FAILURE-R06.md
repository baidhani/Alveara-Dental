# ALV-N027 slice 8 chain failure review R06

Date: 2026-12-05  
Decision: APPROVE the specified test-only repair and inventory search. Choose a full revised campaign, subject to a new code review, manifest review, freeze and separate Go. No rerun, push, checkpoint or closure is approved here.

## Evidence checked

- Frozen tree remains `ab6ae04`; no repository edit followed the stop. The campaign progress and saved logs record P1–P8 passing, 28 backend classes at 339/339, W1–W9 at 100/100, and a valid F-157 record with 39 calls and slowest 75 ms. The chain stopped at 2,577 seconds, within the 65-minute campaign cap.
- Read the chain's `evidence.json` at `C:\.alvera-data\Test-Data\Temp\chain-output\65a5ee6f66ce44aa99ec437b6715403d`: stage 0, FRESH, exit 1, PASS 42, FAIL 1, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 1. Case 3.13 failed on its heading locator; 3.14 was blocked. K1–K4 did not run.
- The repository has two displayed ISO expectations in `chain/stage-3.spec.ts` at lines 197 and 211. The `chain/stage-1.spec.ts` line 171 ISO date-of-birth absence check has become vacuous after the display conversion. The ISO clock, API, URL, input and fixture values inspected in the report remain data.
- The chain config already has `trace: "retain-on-failure"`, and a trace was retained automatically for 3.13. The agent did not request or enable extra capture. Preserve this existing artifact and disclose it; do not interpret the frozen no-diagnostic rule as authority to change the config.

## Authorized preparation

1. Change only the three cited chain assertions to MDY: 3.13 day heading, 3.13 week heading, and 1.10's signed-out date-of-birth absence check. Preserve their locator, element and underlying day. No product code change.
2. Before proposing a run, inventory every Playwright spec directory named by every client Playwright config, including `e2e/` and `chain/`. Search literal and variable-built display assertions, including negative assertions; distinguish ISO data, clocks, inputs and URLs from displayed text. Report any additional candidate before changing it.
3. Show the exact diff and a revision-5 manifest for review. The original failed campaign and chain evidence stay intact. The revised freeze must name the new test-only tree, adjust P2 and all exact pins as needed, and record this stopped attempt. Address the chain config's automatic failure trace explicitly in the manifest's diagnostic rule.

## Rerun scope decision

Use a **full** revised campaign, option (a), so the final closure can cite one complete passing campaign on the new frozen tree. The earlier 339/339 and 100/100 remain valid evidence of the stopped attempt and are not recast as results on the new tree. A new full run requires its own Go after the revision-5 freeze. Keep the nine walkthroughs, chain, client checks, caps, residue and `Test-Data/` protections unless a later review specifically changes them.
