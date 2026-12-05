# ALV-N027 slice 8 Step 4 isolation plan — review R03

- Date: 2026-12-05
- Draft reviewed: implementation plan revision 4, SHA-256 `182a678883dd376b97de26425e234dea3cc2237c10a75f67f88dc95c777ea758`
- Decision: **CHANGES REQUIRED to the plan before isolation or Step 4a code.** Amendment 02 remains approved.

The ten-file inventory lists four modified and six new partial Step 4b files with hashes. Copying them outside the repository and using an explicit-path, untracked-inclusive stash is a sound isolation approach. `TestDatabaseFixture` also has an `InitializeAsync` catch that cleans failed setup and a `DisposeAsync` database drop; verify the 4a test class uses that path.

Two precise corrections are needed:

1. The 4a tree-check allowlist omits the three model files that must change with the CHECKs: `Data/PrescriptionWorkflowModel.cs`, `Data/TreatmentPlanRevisionModel.cs`, and `Data/DataExportHistoryModel.cs`. Add these exact paths. Do not broaden the allowlist beyond the files actually required.
2. Record the new stash object's identity when the ten paths are parked, and restore that exact stash after 4a is accepted. A generic `git stash pop` can pop a different entry if another stash is created or one already exists. Verify the targeted entry's contents are the ten inventoried paths, then check all ten hashes after restoration. Keep the scratchpad copies until the hash check passes.

Retain the explicit exclusion and before/after hashes for the two unrelated files. After these plan edits, return the revised hash for review. No stash, Step 4a code, build, run, commit, push or checkpoint is approved by this review.
