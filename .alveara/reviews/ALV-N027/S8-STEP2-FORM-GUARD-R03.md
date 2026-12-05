# ALV-N027 slice 8 Step 2 form guard — review R03

- Date: 2026-12-04
- Reviewed output: `K-full.txt`, 2795/2798; `S2R2-U`, 19/19
- Tree: local `main` at `9b4b2e0`, uncommitted Step 2 code
- Decision: **GO for the narrow form-inventory and allowlist correction, then the focused guard and one full client-suite rerun. Keep the failed full-suite output. No Step 2 commit is approved yet.**

The two MFA failures match the frozen U-054 signatures at lines 68 and 89. The third failure is the A4 form-presentation guard correctly finding the new `DateFormatPanel.tsx` unclassified. `VisitWorkflowPanel.tsx`, its sibling on the Practice screen, is inventory row 47 with `INL`/settings disposition. The new date-format form has the same own-save settings shape and belongs inline on that screen.

## Authorized correction

1. Add inventory row `47b` for the Date format settings form, Practice configuration → Practice, `DateFormatPanel.tsx`, three radio choices, ALWAYS (settings), **INLINE settings (keep)**, with a slice 8 Step 2 note.
2. Add exactly one allowlist entry for `src/pages/configuration/DateFormatPanel.tsx`, disposition `INL`, rows `["47b"]`, note `settings`. The guard's row parser accepts a numbered row with one lowercase suffix. Do not weaken the guard or move the form to a side panel.
3. Run `formPresentationGuard.test.ts` alone, saving full output, then run the full client unit suite once under a fresh 10-minute segment cap and the original 5-minute per-run cap. Keep the earlier K-full file unchanged. Only the two exact U-054 signatures may be classified as known; the suite is **not green** if they recur. Any other failure stops the step.

No other product or test change is authorized by this ruling. No push or checkpoint is authorized.
