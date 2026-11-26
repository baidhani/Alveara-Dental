# ALV-N030-C02 R03: test results (R02-01 correction)

All runs were focused, and each stayed under the owner's 5-minute rule. The final evidence is run 4, on content equal to `71e4673`; it was made on the working tree that was then committed unchanged, with only `PROGRESS.md` and `EXECUTION_STATUS.json` added.

| # | Command | Result | Time |
|---|---|---|---|
| 1 | `dotnet test src/Alveara.Api.Tests --filter "MfaEnrollmentGateTests\|PasswordChangeGateTests\|AuditLogImmutabilityTests"` (first run) | 19/20. The new lock-held test failed in its own setup, before reaching the product: it composed EF `SingleAsync` over a `DECLARE ... EXEC sp_getapplock` batch (`InvalidOperationException`: non-composable SQL). This was a test fault; the test now reads the result with `ToListAsync().Single()`, and the product (which uses a raw command) is unchanged. Both concurrent tests passed | 1 m 36 s of tests |
| 2 | the lock-held test alone, after the fix | 1/1 passed | 29 s of tests; 45 s with the build |
| 3 | **Negative control:** both concurrent tests against the **old** gate code (the two gate files temporarily restored from `737dbff`, then put back; the restore was confirmed with `git diff --stat`) | **2/2 failed, as expected.** One session wrote 6 refusal rows at the MFA gate (expected 1) and 4 at the password gate (expected 1). This shows the tests detect the race | 28 s of tests; 83 s with the build |
| 4 | **Final:** run 1's filter again, on the fixed code | **20/20 passed**: `MfaEnrollmentGateTests` (all, including the two new R02-01 tests), `PasswordChangeGateTests` (all, including the new concurrent test), `AuditLogImmutabilityTests` | 1 m 45 s of tests; 2 m 45 s with the build |
| 5 | `dotnet build` of the API and test projects | 0 errors. Warnings unchanged at the 40 pre-existing ones; none is in a touched file | in runs 2 and 4 |

**What the concurrent tests do:** each gate gets 10 rounds, each round with a new session. In every round, 8 protected requests from that session are released together. The tests check:
- every response is 403 with the gate's code;
- each round adds exactly one refusal row, so 10 rows in total;
- no audit-failure log is written.

**Not re-run (review R02, focused re-review boundary):**
- the client (vitest, `tsc`, lint) and the real-browser S52/S14/C01 walkthroughs, because no client, enrolment, confirmation, setup, recovery or routing code changed (`CHANGED_FILES.md`);
- migration tests, because there is no migration.

The accepted R02 results stand: `.alveara/handoffs/ALV-N030-C02/R02-evidence/TEST_RESULTS.md`.

**Databases:** none was left behind. The only ones present are `AlveraDev` (untouched), `AlveraManualN030` and the older `AlveraTest_b62446e8...`, all disclosed at R02.
