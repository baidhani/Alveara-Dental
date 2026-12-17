# ALV-N028 preflight G5 - U-086 (cancelled SQL command logged as a fault)

Session CC-20261123-q4vn, 2026-12-11. Decision OD-8.

## Change
`SafeExceptionHandlingMiddleware.IsClientAbort` also accepts, anywhere in the exception chain, a `SqlException` with
error number 0 and severity class <= 11 (SqlClient's "Operation cancelled by user"), still only while the request's own
abort token is cancelled. Any other SQL error, or the same exception without an aborted request, stays `SqlError` / 500.

## Test
`ObservabilityClassificationTests.A_sql_command_cancelled_with_the_request_is_a_client_abort_and_a_real_sql_fault_is_not`
uses real SqlClient exceptions from master: `WAITFOR DELAY` cancelled through its token (number 0) and `SELECT 1/0`
(number 8134). Cancelled + aborted -> abort (also when wrapped); fault + aborted -> not abort; cancelled without abort -> not abort.

## Results
- ObservabilityClassificationTests + FrameworkLoggingPhiSafetyTests: 12/12 (4 s).
- Negative control (`IsSqlCancellation` forced false): new test fails at line 81 (Assert.True); restored, rebuild clean.

## Limit
The original 7 log lines (U-085 run 2) were not retained; the cause is shown by reproduction, not by those lines.
