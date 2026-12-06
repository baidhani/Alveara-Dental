# ALV-N027 slice 8 — K2 supplemental Go R25

Date: 2026-12-05
Decision: **Go for one K2-only supplemental run** under the frozen plan in local commit `b1698a2`. The result must be reviewed separately; this Go does not close slice 8.

## Preconditions verified before this Go

- HEAD `b1698a2`. Its diff from `336a4a5` is exactly `docs/design/ALV-N027_S8_K2_SUPPLEMENTAL_PLAN.md` and `PROGRESS.md`.
- The committed plan blob has SHA-256 `65de8c7e82ade2487a764d3746e41d2806e9741f367f3dc3f46d11918631f0c3`, matching the R24-reviewed revision 2.
- `git diff --name-only 239a417 HEAD -- src scripts` is empty. The working tree has exactly the two unrelated files, untracked `Test-Data/`, and the uncommitted closure draft. The draft hashes to `d643a642988cbf7bec2383a61b46f1790c134d1f5d7666f977b5227bd36086b4`.
- The plan's unique `s8-k2-supplemental` scratch output folder does not yet exist.

## Authorized execution

Run the frozen plan's P1–P6 checks before the run. If any fails, do not start K2. Otherwise run `npx vitest run` **once** from the specified upper-case `C:` client path, saving its full output, exit code and wall time. Enforce the 300-second cap. Run P1, P2 and P4–P6 after it and save those checks. Do not retry or enable extra diagnostic capture.

Evaluate the result exactly as §4 of the frozen plan states: 2801/2801 exit 0 is green; 2800/2801 with one exact U-054 signature or 2799/2801 with both exact U-054 signatures, each exit 1, is accepted but **not green**. U-072, another failure, any signature/count/skip/todo drift, an unexpected exit code, cap breach or state-check failure stops the attempt. Preserve the full output even on a stop.

Campaign 3 remains permanently stopped at K2. The new K2 run is its own supplemental record. Report its result for review before any evidence commit or closure decision. No push, checkpoint or archive is authorized.
