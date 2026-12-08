# ALV-N027 U-097 through U-099 diff review R48

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Reviewed diff SHA-256: `b4a3ab1b38a1965c2ace6958a5bd53d48fb545c0ef02cd2ff93abbdac9301cfa`.
- Reviewed verification plan SHA-256: `14bbfd6c2342f69c6d84f424f062103e4d7d2e6393d609f7ea7dde06a2e14e96`.
- Decision: changes required before V1–V3. The proposed product direction is accepted, but the test proof and plan need the corrections below. No run, staging, commit, BR-7 freeze, push, or package approval is authorised by this record.

## Accepted direction

The nine-file `src/` diff excludes editable selects from the F-019 dashed read-only rule, removes Billing settings' default status while retaining its live region, and moves flex layout from table cells to child divs in both `ConfigEntityPanel` and `BackupLists`. `StaffMemberDialogs` uses the class on a div and can retain it. The new matrix checks cover an editable Practice select and Staff tab rows in six viewport/theme combinations. `git diff --check` reported no whitespace error. These are the right surfaces for U-097 through U-099.

## Required corrections

1. **Do not parse the one-time staff password response.** The matrix uses its `api(...)` helper for the new `POST /api/config/staff-members`. That helper calls `response.json()`, so the full 201 body, including `temporaryPassword`, is parsed into test memory even though the test never accesses `staff.body`. The plan's statement that the password is "not read" is inaccurate. Use a direct request path that checks the status without reading or recording the body, or state precisely what is parsed and prove no capture/logging path exists. Prefer the direct status-only request.
2. **Prove the wrapped owner-note case or narrow the claim.** Matrix setup creates an ordinary `Matrix Colleague`; it does not establish a Practice Owner staff row. The loop checks all rows present, but that alone does not prove the row with the long protected-owner note which the owner observed. R47 required that wrapped-note case. Add a controlled way to exercise it in a real browser, or submit an explicit reason it cannot be part of the matrix and a separate focused browser proof. Keep the cause provisional until browser evidence supports it.
3. **Assert the Billing live region after an action.** The revised `BillingSettingsPage.test.tsx` checks only that the initial `role="status"` is empty. An existing `findByText` check finds the success text somewhere on the page; make the assertion specifically against the status region after the add or toggle. Preserve the existing load-error test.
4. **Trim the duplicate CSS-string check.** Updating the existing selector-pinning test is enough for that narrow source contract. The added loop scanning the same stylesheet for `:read-only`/`dashed` selectors mirrors the implementation and does not establish browser behavior. The matrix computed-style assertions provide the meaningful test; remove the extra scan.
5. **Tighten the run plan.** There are six changed `.tsx` files and three `.css` files, not seven changed `.ts`/`.tsx` files. V3 should target matrix test 5 alone for focused browser diagnosis, rather than rerunning the entire ten-test matrix before the full BR-7 rerun. Give the exact supported filter invocation and fresh output folder. Retain the all-ten matrix only for the later frozen BR-7 run. Include a focused check of Backup history actions and the temporary-password panel layout, or disclose clearly which one remains unverified by V1–V3. Do not call matrix test 5 proof of Backup history.

After those edits, show the revised diff and plan with hashes. Then V1–V3 may be reviewed for a Go. The prior BR-7 result and this unrun diff remain separate. This R48 record may be copied byte-unchanged in a later reviewed commit.
