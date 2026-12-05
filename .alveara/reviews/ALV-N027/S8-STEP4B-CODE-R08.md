# ALV-N027 Slice 8 Step 4b code review R08

Status: CONDITIONALLY APPROVED for the build and focused run set after the test-only correction below. Step 4b is not approved for commit.

## Reviewed

- The actual Step 4b worktree and saved full diff show the intended builders, five new templates, five manifest entries, and tests. The five new template files hash to their manifest pins. No old template file appears in the changed-file list; the old manifest entries remain unchanged.
- `PrintDates` uses invariant culture and the recorded document version chooses the style. New issues record p3, treatment-plan-copy v3, clinical-record-copy v2, and financial version 5. The loader defaults to ISO for the data-export package and stand-alone readable record.
- The added `issuedDate` in the p2 prescription input may remain. The p2 template ignores it, the input is not the issued record, and the p2 rendered-text test checks ISO. Do not change p2's template.
- Inserting a copy of an issue with an old recorded version is acceptable as a focused test of the historical rendering/reprint path. Describe it as a constructed old-version row, not as an actual pre-upgrade issue.

## Required test correction before runs

The `PrintFormOnly(..., atLeast: N)` checks prove the overall date style but not the presence of every Appendix B date field. In particular, a version-5 financial statement could omit a line or service date yet still have three print-form dates from issued, produced and as-of.

Add test-only, field-specific assertions on the PDF input (or rendered text where the field is uniquely identifiable) for:

- Prescription p3 and p2: issued, produced, prescribed, date of birth, and the ended status date.
- Statement/receipt version 5 and historical version 4: issued, produced, `dates.line{n}`, `dates.service{n}`, `dates.asOf`, and `dates.received` as applicable. Use seeded distinct days so one field cannot satisfy another field's assertion.

Keep the existing rendered-text checks under MDY, YMD and DMY. The treatment-plan-copy test already pins each Appendix B input date, and the loader test compares all seeded record cells, so those need no matching expansion. Show the exact new assertions and changed-file list with the run results. Any product change prompted by this correction needs review before running.

## Run approval and stop rules

After the test-only correction, run the proposed build and focused classes sequentially, with full output saved under unique Step 4b evidence names. Segment A and Segment B may proceed under this one Go, provided Segment A has no failure or unexplained skip. Use a 15-minute cap per segment and a 5-minute cap per class; stop immediately on an unknown failure, cap breach, changed old template/pin, unexpected working-tree change, missing output, or database residue other than `1 0 0`. Check residue before and after each segment. Keep any failed output and report it before fixing or rerunning.

The uncompiled state is disclosed; the build is the first run. Record its warnings and result rather than silently repairing a failure. If the added assertions require a fixture redesign or materially change the run estimate, report that before starting.

This approval does not cover a commit, push, or checkpoint.
