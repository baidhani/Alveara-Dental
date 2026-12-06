# ALV-N027 BR-7 matrix test change review R03

**Decision:** Approved as a test-only correction to the fixed visual matrix. Prepare the local commit proposal with explicit paths. This review does not authorize a build, browser run, manifest freeze, or commit by itself.

**Reviewed:** working diff of `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts` on HEAD `4c971ad`; working-copy SHA-256 `174bf3dc4e8e4267169c1a9f5fcf950af0a3941bc01d4336f479014883c3465b`.

The diff changes only test 5. It replaces the optional `if (await add.count())` branch with `await expect(add).toBeVisible()` and keeps the existing form visibility, position, focus, axe/overflow, screenshot, and cancel checks. This makes F-020 mandatory for all six viewport/theme cells. `PracticeTab` renders `LocationPanel` on the default Practice tab; no Locations tab or product change is needed. `LocationPanel` supplies no `createDisabledReason`, and Playwright's click waits for the button to be actionable.

The working tree also contains the uncommitted BR-7 proposal, the two unrelated files, and `Test-Data/`. Keep those unrelated paths and `Test-Data/` outside the test-change commit. Update the proposal's matrix audit to describe the actual optional-branch weakness before proposing the commit. A later manifest must pin the committed test-only tree and identify the 33 mocked skips, including the four `server-states-real-backend` skips.
