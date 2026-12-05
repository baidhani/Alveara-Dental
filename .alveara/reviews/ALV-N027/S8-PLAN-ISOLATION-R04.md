# ALV-N027 slice 8 Step 4 isolation plan — review R04

- Date: 2026-12-05
- Draft reviewed: implementation plan revision 4, SHA-256 `87b6f42eff9e4e53a584866e9c645102c15d0ec3ea0cc383d79296cb0bde4fa6`
- Decision: **Plan revision 4 approved. GO for a local documents-only contract commit, then the specified isolation and preparation of Step 4a code for review. No Step 4a build or run yet.**

R03's two corrections are present. The Step 4a tree allowlist names the three actual CHECK model files and excludes `AlveraDbContext.cs`. The ten partial Step 4b files have explicit paths and hashes. The plan preserves copies outside the repository, stashes only those ten paths, records the created stash SHA, applies that exact stash after Step 4a acceptance, verifies all ten hashes, and drops the stash only after successful verification. The two unrelated files are excluded and checked before and after. `TestDatabaseFixture` has an initialization-failure cleanup catch and an ordinary `DisposeAsync` database drop; the 4a test class must be shown to use that path.

Commit approved Amendment 02 revision 2 and this approved plan revision with the relevant immutable review records and a tagged PROGRESS entry, locally only. Before stashing, verify each current partial file matches the inventory hash; after stashing, verify the new stash contains exactly the ten inventoried paths, record its SHA and message, verify the two unrelated files' hashes, and verify no partial Step 4b path remains in the 4a tree. If any check differs, stop and report without beginning 4a code.

Prepare and show Step 4a migration, model, inventory and test code under that isolated tree. Include the three clone paths, Down refusal, atomic-fault rollback and fixture cleanup evidence. The first installed-definition capture remains a separate diagnostic run requiring review before a pinned passing run. No build, test run, migration application outside the test clones, Step 4a commit, Step 4b work, push or checkpoint is approved here.
