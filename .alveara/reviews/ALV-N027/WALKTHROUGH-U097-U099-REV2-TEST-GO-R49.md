# ALV-N027 U-097 through U-099 revision 2 test review R49

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Reviewed diff SHA-256: `da9f7ecd18a8fb582fcba2a4acc03f58b5d5cd9ddac024d33c550c6c35bcb1fe`.
- Reviewed verification plan SHA-256: `33b66e2bc371b95f8e047496d21f9fbbdece9fa1fd91671bfddd845b80fe630b`.
- Decision: Go for V1 and V2 on the current uncommitted diff, with results kept separate. V3 is held for the wrapper and test-claim corrections below. No commit, full BR-7 run, push, checkpoint, package approval, or completion is authorised.

## Revised diff

The ten-file diff keeps the product changes reviewed in R48. The staff-create calls now inspect only HTTP status rather than parsing the response containing a one-time password. `StaffMemberService.CreateAsync` allows an enabled Administrator to designate the first Practice Owner when no designation has existed; the matrix's throwaway database and test administrator fit that path. The Billing test checks the page's own polite status region after both add and stop actions. The redundant CSS-string scan is removed. The Backup history test checks the structural wrapper; the temporary-password panel remains a div. `git diff --check` found no whitespace error, and the ten V1 test paths exist.

## V1 and V2 Go

Run V1's exact ten-file Vitest command and V2's app TypeScript check and ESLint on the changed TSX files once each, recording commands, exit codes, counts, durations and output. The current diff has **seven** changed `.tsx` files and **three** changed `.css` files, not eight TS/TSX files as the plan says; list the seven paths explicitly for ESLint. Keep the existing unrelated working-tree entries out of the results and verify the working tree did not gain a tracked change. If a run fails, stop and report before editing or rerunning. No database or browser run is approved in this section.

## V3 remains held

1. The proposed outer `-Command` text uses double quotes; depending on the calling shell, `$LASTEXITCODE` can be expanded by the parent before the child runs, as the earlier owner-walkthrough probe demonstrated. Use the previously proven exit-code-preserving single-quoted wrapper form for the actual calling shell, and record both the child log's exit line and wrapper status.
2. The V3 log redirects into a fresh `<S>` folder before the runner starts. Redirection occurs first, so explicitly check that `<S>` is absent and then create `<S>` before launching; keep the runner's `-OutputDir` as a fresh child folder. The command in the plan still has a placeholder rather than a literal path. Show the exact invocation and the pre-run directory sequence.
3. The temporary config must be refused if it already exists, its exact content/hash recorded, and its removal guaranteed after a failed or successful run, with the final tree checked. Do not remove any other path.
4. The matrix currently requires the protected-owner note's top to be below the Edit button in **every** viewport and theme. The actual requirement is that the owner row and its note are present, the divider aligns, and the wrapped-note case is exercised. At a wide viewport the flex layout may place the note beside a button. Require wrap in at least one narrow viewport/theme, while preserving all-six row-alignment and table-cell checks, or justify a stricter layout requirement from the approved design.
5. Correct V2's file count in the plan, and distinguish the Backup history structure check from browser layout proof. The temporary-password panel is unchanged; its regression tests are part of V1.

After V1 and V2 results, submit the exact V3 command/config and any revised matrix assertion for review. V3 remains diagnostic and separate from the eventual frozen full BR-7 run. This R49 record may be copied byte-unchanged in a later reviewed commit.
