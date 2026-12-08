# ALV-N027 U-097 through U-099 and BR-7 decision R47

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Reviewed proposal SHA-256: `55812c3bdea77f7f1046d2b158546e3468d72b2e78b9e2cb6a7626ea34ef1fa0`.
- Decision: correct U-097, U-098 and U-099 in ALV-N027, then obtain final-tree BR-7 proof. Prepare an exact diff and focused verification plan for review before running. No code execution, commit, BR-7 run, push, checkpoint, package approval, or completion is authorised by this record.

## Finding decisions

1. **U-097 — correct.** F-019 is explicitly mapped to N27-S2-08. The shared `.alv-form-field__input:read-only:not(:disabled)` selector applies the dashed read-only styling to editable selects using that class. Keep the read-only signal for actual read-only inputs and the disabled state for disabled selects. Show the exact CSS and test diff. The existing `FormField.test.tsx` pins the selector text; updating it is necessary, but an additional string assertion that mirrors the selector is insufficient as behavioral proof. Include a browser-level computed-style check on an enabled editable select and an actual read-only input, preferably on the affected Register patient surface.
2. **U-098 — choose option A.** On Billing settings, show no default "Nothing has been changed in this visit." status before an action. Continue to show meaningful success or failure status after an action. Update the existing page test to cover both initial absence and an action result. Preserve the loading and load-error states.
3. **U-099 — correct, with cause still provisional until observed in a browser.** The source shows `.alv-config-panel__actions { display: flex }` applied directly to a `<td>` in `ConfigEntityPanel.tsx`; this plausibly explains the stepped border. The class also occurs on a `<td>` in `BackupLists.tsx` and on a `<div>` in `StaffMemberDialogs.tsx`. The code proposal must account for all three uses rather than changing shared CSS as if only Staff used it. Keep table cells as table cells and preserve their action layout. Verify the Staff divider alignment in a browser, including the wrapped Practice Owner note, and check the Backup list and temporary-password panel action layout. Do not claim a component structure assertion alone proves visual alignment. The existing BR-7 matrix test 5 opens the Practice tab and Add location form; it does not prove the Staff row divider.

## BR-7 and acceptance map

Choose a new final-tree BR-7 run after the corrections. The prior 207-second run remains valid historical evidence for `eb7439a`, but `src/` edits make it insufficient as the final-tree proof required by brief section 12. The brief's "once, never per slice" rule describes the planned final breadth run, not a prohibition on revalidating a corrected final candidate. Prepare a revised frozen manifest and obtain a separate Go; preserve both run records and do not merge their verdicts. Focused verification for the three changed surfaces precedes the new breadth run. The estimate is based on 207 seconds for the prior run, with normal variability and a proposed cap to be reviewed.

The five-criterion acceptance map is a draft. Criterion 1 remains open until the corrections and seven uncited IDs are traced to actual proof or stated unproven. Criterion 5 remains open until R05 cases are mapped case by case; do not claim the ALV-N028 chain fulfills N027's focused coverage. Criteria 2 through 4 require exact citations before being marked passed. `acceptance.passed` stays 0 until the independent package review.

Next submission: an exact source/test diff for U-097 through U-099, the impact search for all action-class uses, and a focused test plan with measured or estimated times. Do not run the tests or change package status before that diff review. This R47 record may be copied byte-unchanged in a later reviewed commit.
