# ALV-N027 Slice 8 Step 4b commit review R11

Status: CONDITIONALLY APPROVED for one local Step 4b commit. Slice 8 remains open.

## Checks

- The Step 4b evidence folder has 25 files: 23 build/test outputs, the pre-run code diff, and the draft evidence note. Segment A outputs total 194/194 across ten classes; the Segment B rerun outputs total 64/64 across eight classes. Each passing class output reports exit 0 and zero skipped.
- The original B2 failure is retained under `S4B-B2-failed-BillingDocumentTemplateVersionServiceTests.txt`; its 7/8 result and error are disclosed. The first B1 pass and the unused pre-fix build are also retained under their renamed paths.
- The R09 test-only change uses unknown version 6, leaving both unsupported-version refusal assertions intact. The stale comments at approximately lines 171 and 193 were corrected after the rerun without changing assertions.
- The changed-file list is limited to Step 4b print code/tests/evidence plus the same two unrelated files, which must be excluded. No old template file is changed, and the five new template pins match their files.

## Required corrections before staging

1. In the evidence note's old-version reprint description, distinguish the constructed rows accurately. The p2, treatment-plan v2 and financial v4 tests copy a newly issued row with an old version; the clinical-record v1 test inserts a constructed row directly. Do not say every old-version test copies a real issued row.
2. In the commit proposal and PROGRESS entry, describe the evidence folder as **23 build/test outputs plus one pre-run code diff and one evidence note (25 files total)**. It is not 25 output files plus the diff and note. Keep the renamed original-attempt files fixed and include their current names and hashes.

These are documentation corrections only. They need no rerun. The note should retain its disclosures that the pre-run diff predates later test edits and the B2 stop was a test-inventory gap rather than a U-finding. It should also state that residue is agent-reported rather than embedded in every output, and that the client suite and walkthroughs have not run for Step 4b.

## Commit boundary

Stage explicit Step 4b paths only: the 29 code/test files, all 25 evidence-folder files, unchanged reviews R05–R11, and one tagged PROGRESS entry. Make the evidence note's committed-blob SHA-256 values primary, taken from staged blobs; verify them against the resulting commit. Check the exact committed file list, review-record hashes, both unrelated files' unchanged hashes, and the branch/remote state afterwards. Stop and report any mismatch. Do not push or checkpoint. Step 5 remains a separate review and run set.
