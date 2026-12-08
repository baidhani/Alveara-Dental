# ALV-N027 — V4 Q4 failure review (R71)

Date: 2026-12-08

## Decision

**Q4 failed and is closed as a failed probe.** Discovery and both integrity-gate phases passed, but process classification returned 1 and the driver exited 85 after eight seconds. This is a diagnostic-infrastructure failure, not evidence that revision 4 application code failed. V4 execution, the application commit and BR-7 remain blocked. A narrow inventory correction may be prepared for static review; this decision does not authorize an edit to the product, Q4 retry or any other probe.

## Evidence independently checked

All 13 reported Q4 evidence files and driver records match the supplied SHA-256 hashes. `list.log` shows the exact ten titles in `expected-titles.txt`, all in the chromium project and `slice2-matrix-real-backend.spec.ts`, with `Total: 10 tests in 1 file` and exit 0. `discovery.status` is PASS. `gates-before.txt` and `gates-after.txt` each show 13 passing checks, including free ports and no walkthrough database. The isolated `discovery-out` folder was reported empty. The driver exit file says exit 85 after eight seconds.

Both process inventory commands reported exit 0 with seven well-formed entries. The only new entry in the after snapshot is PID 48276, a PowerShell process whose command line is the `Get-CimInstance Win32_Process` inventory query itself. It started during the after inventory and its command text contains `Alveara.ChainHost.exe`. The R5 `classify_new` rule checks for `Alveara` before the unrelated-tool rule, so it classified this entry `RESIDUE` and returned 1. A later read-only check found PID 48276 absent. Snapshot inventories cannot establish whether short-lived activity occurred between them; no service, browser, Vite or database activity was observed by the snapshots or gates.

## Narrow correction to prepare for review

Revise only the inventory command so it omits its **own live PowerShell PID** from the rows it emits. The exclusion must be based on the running inventory process's own `$PID`, before formatting the rows. Do not exclude every PowerShell process, every `Get-CimInstance` command, or every line mentioning Alveara; those could hide real residue. Preserve inventory command failure handling, required metadata checks, PID-plus-creation-time comparison and V4-related classification precedence.

Submit the exact R5-to-next-revision diff, full source and independent manifest hashes, and a fresh output-folder name such as `v4-probes/Q4-r6`. Reverify repository HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, application diff SHA-256 `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`, and preservation of Q1–Q4, V3 and source-set evidence. State which probe paths the inventory change affects. No Q4 rerun until the corrected source and manifest are reviewed and a separate Q4 Go is issued. Q1–Q3 results remain records of R5, not automatic validation of a changed R6 source.
