# ALV-N030-C02 R03: acceptance evidence (review R02, required correction R02-01)

| R02-01 item | Proof | Where | Result |
|---|---|---|---|
| 1. Deduplication of `(MfaEnrollmentRequiredRefusal, session id)` that is safe under concurrency and across processes | `GateRefusalAudit.RecordOncePerSessionAsync`:<br>- one transaction;<br>- a SQL Server `sp_getapplock` on `alveara.gate-refusal:{eventType}:{key}`, which is exclusive, transaction-owned and waits at most 5 s;<br>- an existence check using `READCOMMITTEDLOCK`;<br>- an insert only when no row exists.<br>The lock lives in the database server, so it serialises every API process sharing the database | `src/Alveara.Api/Architecture/Identity/GateRefusalAudit.cs` | implemented |
| 2. An audit failure never opens the request | With the session's lock held by another connection, the request still answers 403 `mfa_enrollment_required`, `mfa_enrollment_gate_audit_failed LockTimeoutException` is logged, and no second row appears | `MfaEnrollmentGateTests.R02_01_when_the_audit_lock_cannot_be_had_...` | pass (run 4) |
| 3. A concurrent same-session test: all requests refused, exactly one row | 10 rounds × 8 requests released together, each round with a new session; all 403; +1 row per round; no failure log | `MfaEnrollmentGateTests.R02_01_concurrent_requests_of_one_gated_session_...` | pass (run 4). The negative control fails on the old code (6 rows) (run 3) |
| 4. The sequential S49 checks and the five-action inventory test are kept | unchanged and run in full | `MfaEnrollmentGateTests` | pass (run 4) |
| 5. The password gate has the same race | Confirmed: the identical check-then-insert code. Fixed by the same narrowly scoped helper, as the review allows, so no separate finding was recorded. It has the same 10 × 8 test | `PasswordChangeGate.cs`, `PasswordChangeGateTests.R02_01_concurrent_requests_of_one_forced_session_...` | pass (run 4). The negative control fails on the old code (4 rows) (run 3) |
| Constraint: audit immutability is not weakened and no broad uniqueness rule is added | No migration, no index, no update or delete of audit rows; the lock is scoped to one (event type, key) | `AuditLogImmutabilityTests` | pass (run 4) |

The Stage 2 acceptance accepted at R02 (S39, S49 to S52) carries forward: S49 was re-run in full here, and S52 by code-equivalence.
