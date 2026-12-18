# ALV-N038 raw run logs: private, referenced by hash

Per the owner's closure order (2026-12-18), the raw walkthrough run logs are not published. The R02 log names local machine paths, the local test-database location, the generated test-database name and the loopback host address. The three R01 logs contain only the word "Done.". All four are kept in the owner's private backup, outside the repository, and are identified here by SHA-256 only.

| Log (original location in this folder tree) | SHA-256 | Size |
|---|---|---|
| `evidence-r02/walkthroughs/treatment-plans-complete/run-output.txt` | `8d6a062941c0a5d7691b70986d1207a906ce2355d288189cccec5627349cd39b` | 925 bytes |
| `evidence/walkthroughs/treatment-plans-complete/run-output.txt` | `e58bcd08a0871962a2982a93566b9acbab10fd2a8250eccbc5dae01275ce8717` | 10 bytes ("Done.") |
| `evidence/walkthroughs/treatment-plan-integrity/run-output.txt` | same as above | 10 bytes ("Done.") |
| `evidence/walkthroughs/treatment-plans/run-output.txt` | same as above | 10 bytes ("Done.") |

## Sanitized summary of the R02 log (2026-12-18)

- Walkthrough `playwright.treatment-plans-complete.config.ts`, serving mode `host`, browser chromium, database state `SetUp`, clock real, clock control off.
- `PASS client serving at start-up: 11 of 11 files match build 27e4b059c45b7d2b` (the client rebuilt after the R02 fix).
- A fresh test database was created for the run and dropped afterwards, its files with it.
- Playwright result (console): **13 passed (55.0 s)**; total runner time 1 min 24 s.
- The structured result is the committed `walkthroughs/treatment-plans-complete/treatment-plans-complete-evidence.json` (its `axe` keys are the AC-13 matrix in `../REVIEW-REQUEST-R02.md`).

The review requests R01 and R02 are preserved unchanged and still name `run-output.txt`; that name refers to the logs above.
