# ALV-N027 R02: demo evidence (owner walkthrough)

The brief (section 12) requires one owner walkthrough at the end, on a throwaway database (never AlveraDev), with a step-by-step guide.

## Guide and scripts
- Guide: `docs/design/ALV-N027_OWNER_WALKTHROUGH_GUIDE.md` (revision 6, `1b0083e`).
- Scripts: `scripts/Start-OwnerWalkthrough.ps1`, `Stop-OwnerWalkthrough.ps1`, `Show-OwnerSetupToken.ps1` (run only by the owner), `Watch-OwnerWalkApi.ps1` (supervisor fix `6913e9d`).

## Start attempts (evidence `docs/design/evidence/ALV-N027_OWNER_WALKTHROUGH/`)
| Attempt | Commit | Outcome |
|---|---|---|
| 1 | `cf1c796` | stopped; path-containment fix (R19) |
| 2 | `7c5d604` | stopped; attempt-1 cause corrected |
| 3 | `df8db91` | interrupted at A2; clean stop |
| 4 | `367e83b` | started (session `d5230084`); the API exited with code 75 once after setup and the supervisor restarted it; the owner completed the first pass (9 points; three were guide errors, rechecks passed); clean stop, residue 1 0 0 |

## Owner results
- **First pass (2026-12-06):** the owner's original message is kept verbatim in `start-attempt-4/sheets/original-sheet.md`. The owner kept no per-step Pass/Fail sheet.
- **Rechecks R1-R5 (2026-12-07):** "all done and working as expected", G6 N/A, one new note (Staff row divider, U-099). Agent-transcribed from the owner's chat report (`start-attempt-4/sheets/recheck-sheet.md`); not an independently verified per-step form (R37).
- **Findings raised:** U-097 to U-102 (`1b0083e`); U-103 from the V4 diagnostic.
- **Fixes:** `35f475b` (U-097, U-098, U-099, U-103 Staff).
- **Owner recheck of the fixes (2026-12-08; R01 record, unchanged in R02):** throwaway session `5b3b61d4` on code `52b3daf`, with a step-by-step guide for U-097, U-098, U-099 and U-103. The owner reported every step passed ("everything else passed and working as expected"). The owner's one note, that the four built-in payment methods cannot be edited, is by design (`docs/BILLING_LEDGER.md:25`). Teardown by `Stop-OwnerWalkthrough.ps1`: both processes confirmed gone, database `AlveraWalk_owner_5b3b61d4` dropped, session folder deleted, residue 1 0 0. Recorded in `0c4cff2` (R134). **No evidence folder** exists for this session; the record is the owner's chat report plus the stop-script output, transcribed into the findings ledger and PROGRESS.

## Not covered
- AlveraDev and Dev-Data were never used.
- The agent never ran or saw the setup-token script.

## R02
No new owner walkthrough. The U-091 change (DK) was proven by a component test only; `DK` is the design direction approved in R137; it has not been seen rendered.
