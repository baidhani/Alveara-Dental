# ALV-N027 owner walkthrough fresh start Go R33

**Decision: GO for one fresh start from zero using the scripts committed in `6913e9d2607bdfb5453cbe5038dc115395d8b1c2`.** This Go includes the start script's build, throwaway database creation and migrations, API supervisor and client launch. It does not authorize the agent to issue, view, relay or log a setup token; perform the owner's browser walkthrough; retry a failed start; push; checkpoint; or commit run evidence without separate review.

## Commit and current state checked

- `6913e9d` has exactly the 15 paths R32 approved. The nine probe-file rows in committed `FIX_NOTE.md` match their source and committed-blob hashes, including CRLF normalization and preserved bare CR bytes. The note hashes to `d354528af2b5e7191da32b7eccf10337d93042e67409464b35ad6349b7ab0264`. The committed `PROGRESS.md`, supervisor, start script, guide and R28 hashes equal R32's reviewed values.
- The working tree has only the three unrelated entries: the execution-plan edit, ALV-N013 document and untracked `Test-Data/`. No supervisor or guide change is pending.
- A read-only SQL query returned residue `1 0 0` for `AlveraTest_`, `AlveraWalk_` and `AlveraChain`. The previous owner session's child folder is absent; no `AlveraWalk_owner_*` database files were found; no listener was found on ports 5072 or 5173. The shared `owner-walkthrough` parent folder may remain and is not an active session.

## Authorized sequence and stop boundary

1. Repeat the full R25 prechecks immediately before launch: HEAD and exact tree entries; all 72 `Test-Data/` paths and hashes against the frozen inventory; residue exactly `1 0 0`; no active owner session or owner database files; and ports 5072 and 5173 free. If any check fails, do not launch. Preserve the complete check output.
2. Invoke the committed `Start-OwnerWalkthrough.ps1` **once**, using the reviewed outer PowerShell `-Command` wrapper with `Set-Location -LiteralPath` and literal `$LASTEXITCODE`, not `-File`. Preserve the wrapper's actual exit status and complete output. Do not infer success from `Ready` alone if the wrapper has not returned.
3. If the wrapper returns 0 and the script says Ready, check the exact new session file, throwaway `AlveraWalk_owner_<id>` database and files, Setup-mode status response, loopback API and client response, residue `1 1 0`, ports and process records, and unchanged repository tree and `Test-Data/`. Report the session-file path and stop. The owner alone runs `Show-OwnerSetupToken.ps1` privately under guide §1.4 and proceeds through setup.
4. After the owner reports completing A2, perform read-only checks of `api-supervisor.log` for an **observed** child exit 75 followed by a restart, and of `/api/setup/status` for Normal mode. Report what is actually observed. Do not describe the real restart as proven merely because the fake-child probe passed.

If launch, wrapper exit, setup mode, restart, or any isolation check fails, preserve the session and evidence, report the exact state and stop for a new decision. Do not retry or run teardown on your own beyond any cleanup the committed start script itself performs on its own failure path. Keep token, password, MFA secret and other owner credentials out of logs and review records. ALV-N027 remains open.
