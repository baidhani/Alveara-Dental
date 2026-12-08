# ALV-N027 owner walkthrough session d5230084 stop Go R37

**Decision: GO for one stop of the exact throwaway session `d5230084`, using the unchanged `Stop-OwnerWalkthrough.ps1` and the reviewed `-Command` wrapper.** No retry, manual cleanup, product edit, evidence commit, findings-number assignment, push or checkpoint is authorized here.

## Evidence reviewed before teardown

- The preserved first-pass file `original-sheet.md` hashes to `80509dd7029c4dfbfbd4ebd985f92e296bb0e4aee15db3dd60074185766c0551`. It is presented as a verbatim copy of the owner's nine-point chat message; the owner did not complete a per-step Pass/Fail sheet. Do not recast the initial nine observations as nine passed or failed walkthrough steps.
- The separate `recheck-sheet.md` hashes to `536ae9427edc54c5bb01efaa31d96b8a7f48f654f1ef8f0070ccd58c58313425`. It is an **agent-prepared transcription** of the owner's reported rechecks, not a form authored line by line by the owner. It records R1–R4 and R5-G1–G5 as owner-reported passes, R5-G6 as N/A because no PDF was opened, and the new Staff-row divider observation (#10). Its G1–G5 details say “As in the guide”; do not present that as field-by-field independent proof. Preserve both files byte-for-byte and this provenance distinction in the evidence note.
- Read-only checks of the throwaway database found 3 accounts, 1 practice-settings row, 1 message and 1 follow-up. These support that the setup actions occurred, without proving the owner's visual observations. The API answers Normal mode. The supervisor log records an observed child exit 75, restart 1 of 3, and a second child start.
- At this review, `session.json` hashes to `0eb096e4edf3878ec3a3877f70d0c7ab04f8987eaee95896c6d78faeeff10bfc`; `api-supervisor.log` hashes to `a1cf4e51db9d9f15433396bb52ab5aa3e0e0508342d431cdf5b657fa6ef080d2`. Recompute hashes at the actual pre-stop copy, as the log may change. The stop script's reviewed hash is `14dade878be0fd5824c6e0548ebd44334c6d65db87ea0cfa0c86954ee3d88013`.

## One-time stop sequence

1. Repeat R36's read-only prechecks immediately before invoking the script: HEAD `6913e9d`; only the three expected unrelated working-tree entries; all 72 `Test-Data/` paths and hashes; exact running session and recorded database files and processes; stop-script hash. Save full check output.
2. Save byte-identical copies of the complete `session.json` and `api-supervisor.log` outside the session folder, with source and copy SHA-256 values. Preserve the start-4 wrapper output and exit record already in the scratchpad. Do not copy `Keys/`, storage, clinical data or credentials.
3. Run `Stop-OwnerWalkthrough.ps1` **once** for `d5230084` with `powershell.exe -Command`, `Set-Location -LiteralPath`, and literal `$LASTEXITCODE`; never `-File`. Save full output and wrapper exit status.
4. Afterward check the recorded supervisor, API and client are gone; ports 5072 and 5173 free; exact database, its two files and exact session child folder absent; SQL residue `1 0 0`; HEAD, working tree and 72-file inventory unchanged. If anything fails, report precisely what remains. Do not retry or manually clean up.

The new Staff-row divider issue is an owner-observed presentation symptom; its cause has not been diagnosed. Drafting guide corrections, classifying and numbering findings, and committing start-4 evidence each require separate review. ALV-N027 remains open.
