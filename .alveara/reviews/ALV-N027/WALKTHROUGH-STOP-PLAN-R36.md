# ALV-N027 owner walkthrough session d5230084 stop plan review R36

**Decision: ACCEPT the stop plan's sequence with the evidence additions below; HOLD the stop Go until the owner sheets and recheck results are supplied.** This review does not authorize running the stop script, editing product code, numbering findings, committing evidence, pushing or checkpointing.

## Read-only state checked

- HEAD is `6913e9d2607bdfb5453cbe5038dc115395d8b1c2`; the working tree has only the three expected excluded entries: the execution-plan edit, untracked ALV-N013 document and `Test-Data/`.
- `Stop-OwnerWalkthrough.ps1` hashes to the previously reviewed `14dade878be0fd5824c6e0548ebd44334c6d65db87ea0cfa0c86954ee3d88013`. Its validation checks the exact session, recorded processes and server-side database files before teardown; a failure leaves the remaining state for report.
- Session `d5230084` has `session.json` in state `running`, the exact `AlveraWalk_owner_d5230084` database and both named database files. SQL residue is `1 1 0`. The API status endpoint answers `{"mode":"normal","setupAvailable":false}`.
- The current `api-supervisor.log` records child PID 48980 starting, exiting with **observed code 75**, restart 1 of 3, and child PID 28876 starting. Coupled with the Normal-mode API answer, this is live evidence of the real restart, unlike the earlier fake-child probe. Preserve the complete metadata log byte-for-byte before stop; do not copy `Keys/` or other session data.

## Required additions before a stop Go

1. Present the owner's **original observation sheet** and separate **R1–R5 recheck sheet** as completed, unedited records. Keep credentials, token, MFA codes, recovery codes and screenshots containing them out. Identify steps not run or blocked without turning them into passes. The sheets have not yet been supplied for this review.
2. Before stop, save byte-identical copies of `session.json` and the complete `api-supervisor.log` outside the session folder, record source and copy hashes, and preserve the start-4 wrapper output and exit code from its scratchpad. The supervisor log records only metadata; avoid copying the session's data-protection `Keys/` or clinical/storage folders.
3. Repeat the exact HEAD, three-entry tree, all 72 `Test-Data/` path-and-hash check, exact session/database-file and stop-script-hash checks immediately before invocation. Use the reviewed `-Command`/`Set-Location -LiteralPath` wrapper once, never `-File`, and save its full output and exit code.
4. After stop, independently check the recorded supervisor, API and client processes are gone; ports 5072 and 5173 are free; the exact owner database, its two files and session folder are absent; SQL residue is `1 0 0`; and HEAD, working tree and 72-file inventory are unchanged. If a check or stop step fails, report exactly what remains and do no manual cleanup or retry.

The proposed start-4 evidence commit is a **later** review. Its claim about “#10” cannot be classified or numbered without the observation, impact and source/evidence. Draft guide corrections D1, D2 and G1 separately from product findings; show both owner sheets and the exact proposed finding entries before any commit. ALV-N027 remains open.
