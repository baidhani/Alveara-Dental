# ALV-N027 slice 8 Step 4a draft code — review R01

- Date: 2026-12-05
- Decision: **GO for `dotnet ef migrations add PrintIssueVersions` only, using the Step 1 EF command pattern. Show the generated diff and final migration body before any test run.**

I read the drafted migration body, live-model constants and new test class. The frozen Up SQL widens only the three named CHECKs; Down checks for new-version rows and throws 51316 before dropping anything. The old predicate is retained verbatim in each new expression, with an exact new-code branch. The test class is listed in `RealMigrationInventory` as a clone-based class that calls the real migrator; it does **not** need `[RealMigrations]`, because `SafetyTestBase` deliberately gives inventory classes of this kind a template clone and the test calls `IMigrator` itself. The test fixture has cleanup on failed initialisation and at ordinary disposal.

The EF scaffolding command builds the API project and is authorised as code generation, not as a Step 4a test run. After generation, replace the scaffolded migration body with the frozen draft and show the complete generated migration, Designer, model snapshot and file list. Check that no unrelated schema operation appeared and no partial Step 4b path returned to the working tree. Keep the stash and scratch copies untouched.

Before the diagnostic run, tighten clone C's injected-fault test so it rolls back and verifies from a fresh connection after the fault. Its current `SqlAsync("IF @@TRANCOUNT > 0 ROLLBACK ...")` opens a new context/connection and therefore cannot roll back the connection that executed the faulty batch; relying on context disposal obscures that proof. Also extract the 51316 `SqlException` recursively for the exact-message assertion, as the existing numeric helper does, rather than casting only one inner-exception level. Show these test edits with the generated diff.

The first migration-test run with placeholder installed-definition pins may be authorised separately as an expected diagnostic failure. It must not be described as a passing run. No test run, database migration outside disposable test clones, Step 4a commit, Step 4b work, push or checkpoint is approved here.
