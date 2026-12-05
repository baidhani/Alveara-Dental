# ALV-N027 Slice 8 Step 4b focused-results review R10

Status: Focused results accepted for evidence preparation. Step 4b is not approved for commit yet.

## Results inspected

- Segment A's ten saved class outputs each report exit 0, zero failures and zero skips: 194/194 in total. The added field-specific prescription and financial date assertions are present in the test source and were in the passing build.
- The Segment B rerun's eight saved class outputs each report exit 0, zero failures and zero skips: 64/64 in total. `BillingDocumentTemplateVersionServiceTests` passes 8/8 after its test-only unknown-version change from 5 to 6.
- The original B2 attempt remains saved as a 7/8 failure with the expected `document_template_unsupported` versus actual `document_content_changed` mismatch. The earlier B1 pass and pre-fix build are also saved. No other failure was found in the inspected class summaries.
- The reported segment caps and database residue are consistent with the run summaries, but residue is reported by the agent rather than embedded in each class output. State that evidence limit accurately.

## Evidence-note and comment directions

- Correct the two remaining stale comments in `BillingDocumentTemplateVersionServiceTests.cs` at approximately lines 171 and 193 from current version 4 to current version 5. This is comment-only; keep the assertions unchanged. No rerun is needed solely for those comments. Include the comment edit in the final diff inventory.
- The first B1 and failed B2 output files were renamed to `S4B-B1-run1-…` and `S4B-B2-failed-…` before the rerun used the original short names. Keep their current bytes and filenames fixed. The evidence note must map original attempt to current filename, give each committed-blob hash, and disclose the rename; do not describe the original files as remaining at their original paths.
- `S4B-0-code-diff.txt` predates R08's field-specific assertions and R09's test correction. Label it as the pre-run code snapshot. List the later test-only edits explicitly; if a final diff is saved, give it a distinct filename rather than overwriting S4B-0.
- Record the B2 stop and R09's test-only repair as a Step 4b test-inventory gap, with no new U-finding. Keep both build outputs and both B2 outcomes. Make committed-blob hashes primary in the proposed commit evidence.
- Keep the two unrelated files outside the Step 4b commit proposal. The full client suite and walkthroughs belong to later Slice 8 verification; do not claim they ran here.

Prepare the Step 4b evidence note, exact changed-file list and local commit proposal for review. This note does not authorize the commit, push, checkpoint, or further run.
