# ALV-N027 slice 8 Step 1 code — review R01

- Date: 2026-12-04
- Tree reviewed: local `main` at `1a3ab27`, with uncommitted Step 1 code and tests
- Decision: **GO for the Step 1 run set, approximately 12 minutes, one run at a time with full saved output and the plan's stop rules. Do not commit Step 1 until its results are reviewed.**

## Code review and rulings

1. **Route correction approved.** `ConfigurationController` has `[Route("api/config")]`; its new `[HttpPut("practice/date-format")]` therefore exposes `PUT /api/config/practice/date-format`. This is consistent with the existing practice routes. The approved amendment and implementation plan mistakenly say `/api/configuration/practice/date-format`. Correct those exact path references in the Step 1 record/commit, citing this review; do not change the controller prefix or add a second route. Pin the actual path in the HTTP test.
2. **No-op before version check approved.** Once the code is valid and the practice row exists, an unchanged value may return the current view without a write or audit, even when `rowVersion` is stale or absent. A change still requires the current version. This lets a successful request be retried safely. Record this ordering in the Step 1 evidence and contract correction.
3. **Third test class approved.** `PracticeDateFormatCheckTextTests` is a focused, database-free proof of the R03 normaliser condition. It is in addition to the two planned new classes.

The migration has its own frozen CHECK literal. The model holds a separate expression. The tests compare them with the installed constraint, exercise direct SQL on a case-insensitive database, and include negative checks for changed predicates and Boolean grouping. The build has been reported as clean apart from a pre-existing warning; the saved Step 1 build output will verify that report.

## Authorized runs

Run the stated Step 1 set in order: build; `PracticeDateFormatMigrationTests`; `PracticeDateFormatCheckTextTests`; `PracticeDateFormatTests`; `RealMigrationInventoryTests`; `PracticeConfigurationServiceTests`; `VisitWorkflowSettingsTests`; `ConfigurationApiTests`; `PracticeTimeZoneSessionTests`; `AuthControllerPermissionMatrixTests`; `UserPreferencesApiTests`; EF model check. Save each complete output. The 12-minute set is approved; the per-run and residue stop rules remain. Stop on an unexplained failure, including a constraint-text mismatch. No push or checkpoint is authorized.
