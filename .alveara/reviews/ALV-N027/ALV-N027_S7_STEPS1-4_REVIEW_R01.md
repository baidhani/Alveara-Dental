# ALV-N027 slice 7 steps 1–4 — review R01

- Date: 2026-12-04
- Reviewed: uncommitted migration, duplicate diagnostic, cleanup script and `BaselineNameKeyMigrationTests` on top of `11128fa`
- Decision: **One correction required before the focused runs.** No product or database change was run in this review.

## Finding

`ReportBaselineDuplicateCheck.Sql` and the script's byte-identical report query use `STRING_AGG(CONVERT(nvarchar(36), [b].[Id]), N',')`. SQL Server returns `nvarchar(4000)` for an `nvarchar(36)` input. At 109 UUIDs in one duplicate group, the comma-separated result exceeds 4,000 characters and the diagnostic fails instead of listing the baseline ids. This violates Amendment 01 A2's diagnostic contract. The existing 21-group test has only two ids per group and cannot catch it.

Change both query copies to cast the `STRING_AGG` expression to `nvarchar(max)` (for example `CONVERT(nvarchar(max), [b].[Id])`) and keep the query parity test. Add a boundary case with at least 109 baselines in one duplicate group and assert that the diagnostic and report-only script return all ids in cleanup order. Seed efficiently so the focused class stays within its five-minute run limit; update the estimate if needed.

The migration's 51315 first statement, unfiltered unique index, schema rollback, clone-only delete guard and two-trigger transaction match the reviewed direction on static inspection. This review does not claim that they pass the real migrator tests.

Once the query copies and boundary test are corrected, the three proposed focused runs are approved, one at a time, under the unexplained-failure and per-run time stops. No new Go is needed for that narrow correction. Commit steps 1–4 locally only after the runs pass and the cleanup clone is disposed. Push and checkpoint remain separate decisions.
