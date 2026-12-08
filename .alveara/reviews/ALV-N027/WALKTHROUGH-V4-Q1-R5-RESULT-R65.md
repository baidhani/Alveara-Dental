# ALV-N027 — V4 Q1-r5 result review (R65)

Date: 2026-12-08

## Decision

**Q1-r5 passed and is closed.** This establishes the tested GNU timeout behavior and scoped process outcome for the R5 driver in this Windows/Git Bash environment. It does not establish Q2–Q4, V4 or BR-7 results, nor general descendant-process containment.

## Evidence independently checked

All 12 reported Q1-r5 evidence files match their supplied SHA-256 hashes. `q1-results.txt` has eight PASS checks and `Q1 PASS`; the separate driver exit record says exit 0 after 11 seconds. `V4.log` records the approved R5 manifest hash and four source files verified.

The five-second `Start-Sleep 30` control returned raw 124 after a counted five seconds. Its stderr file has exactly `timeout: sending signal KILL to command 'powershell'`, with no other line. The saved timeout status is `TIMEOUT`. The identified child was PID 31544, start `2026-12-08T06:34:27.1785223Z`, and the probe reports that identity gone afterward. The sentinel was PID 40136, start `2026-12-08T06:34:25.5973759Z`, and the probe reports the same identity alive before and after the timeout case. A later read-only check found PID 40136 absent; the review did not stop it.

The plain exit-137 control returned 137 with no timeout diagnostic and was saved as `EXIT 137`. The final `x.status` contains that later classification; `x.status.timeout` preserves the earlier `TIMEOUT`. The after-gate file reports all 13 checks passing in two seconds, including HEAD, the 13 expected working-tree entries, source diff, all 72 Test-Data files, database visibility and residue, and free ports 5072 and 5173.

No probe or cleanup was run in this review. The failed first Q1 remains a separate immutable record.
