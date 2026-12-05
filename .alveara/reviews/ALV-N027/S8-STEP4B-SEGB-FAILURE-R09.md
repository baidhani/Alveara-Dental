# ALV-N027 Slice 8 Step 4b Segment B failure review R09

Status: APPROVED for the two test-only edits and a fresh Segment B run. Step 4b is not approved for commit.

## Evidence and finding

- The saved `S4B-B2-BillingDocumentTemplateVersionServiceTests.txt` reports 7/8, zero skipped, exit 1. `A_document_with_an_unknown_template_version_is_refused_not_rebuilt_with_the_current_one` expected `document_template_unsupported` and received `document_content_changed` at line 130.
- The test constructs a stored version-5 document to represent an unknown version. Step 4b makes 5 supported; the document therefore reaches its content-hash check. The existing refusal assertion remains valid for a truly unsupported version.
- The separate preview test's comment says current version 4, but its assertion uses `CurrentTemplateVersion` and passed.
- Segment A is reported as 194/194 with residue `1 0 0`; Segment B stopped after its first passing class and this failure. Preserve both segments' outputs as they ran.

## Decision

Change only `BillingDocumentTemplateVersionServiceTests.cs`: set `storedVersion: 6` in the unknown-version test, update its nearby comment to explain that 5 is supported, and correct the preview test's stale version-4 comment to version 5. Keep both refusal assertions and every other test assertion unchanged. This is Step 4b expected test maintenance missed in the assertion inventory, not a new unassigned finding: the test was valid on the unchanged baseline and became stale only when this step deliberately made version 5 supported. Record the inventory gap and failed B2 attempt in Step 4b evidence, without a new U-row.

Build the test project again and save its full output so the edited test is in the DLL. Then rerun Segment B's eight classes, one at a time, with new output names; retain the original failed B2 file. A 15-minute segment cap and 5-minute class caps apply. Check residue before and after (expected `1 0 0`), working-tree scope, and skips. Stop on any unexpected failure, cap breach, changed old template or pin, missing output, or residue change. Segment A need not be rerun because the correction touches only B2's test file.

This approval does not cover a Step 4b commit, push, or checkpoint.
