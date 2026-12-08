# ALV-N027 — V4 Q2 result review (R67)

Date: 2026-12-08

## Decision

**Q2 passed and is closed.** It demonstrates zero and nonzero child exit-code propagation through the R5 `x_launch` path. It also demonstrates that a synthetic exit-0 case with no matrix summary or evidence is rejected. It does not establish a real V4 pass.

## Evidence independently checked

All 22 reported Q2 evidence files, including the driver output and exit record, match their supplied SHA-256 hashes. The R5 manifest verification appears in `V4.log`. The driver exit record says exit 0 after two seconds. `q2-results.txt` has the two expected lines and `Q2 PASS`.

The exit-7 case logged child PID 7268, raw exit 7, empty timeout diagnostics, `EXIT 7`, and verdict exit 87. Its verdict reasons include runner exit 7, missing 10-pass summary and missing evidence. The exit-0 case logged child PID 23428, raw exit 0, empty timeout diagnostics, `EXIT 0`, and verdict exit 87. Its verdict reasons include missing 10-pass summary and missing evidence. Both verdict JSON files say `overall: FAIL`. The three status files in each synthetic case say PASS; Q2 deliberately does not execute the environment gates.

No probe was run in this review. Earlier source and probe evidence remains separate.
