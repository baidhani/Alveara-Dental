# ALV-N027 owner walkthrough first-start failure review R19

**Decision: STOP. No second start under R18.** The first attempt exited 1 before creating the session folder, database, API, or client. Fix and review the start script, commit the fix and stopped-attempt evidence, then obtain a new Go before another attempt. Do not run the proposed wrapper as a retry on the current code.

## Evidence checked

- HEAD `84e3913f41afd70bda41b8d0bcea11ca7f94e252`; `Start-OwnerWalkthrough.ps1` committed SHA-256 `fc1e9fda8ab52b3f62191514828cc21437f72830ea1d5a208bd3489f332054c3`.
- Saved prechecks: HEAD and expected three working-tree entries, all 72 `Test-Data/` files matching, residue `1 0 0`, ports 5072 and 5173 free.
- Saved `start.log` SHA-256 `387d5ad068d23f908baf669b6b772725607d5190ba8e5155a81600a295800171`: `The specified wildcard character pattern is not valid: AI-Project-[Alveara-Dental]`; exit 1 at zero reported seconds.
- Saved after-failure checks: no `AlveraWalk_*` database, no session folder or owner database files, ports free, same HEAD, tree and 72-file inventory; residue `1 0 0`. These are the agent's recorded checks, corroborated by the log and the code path; this review did not re-run the start.

## Cause and correction

The implementation agent attributed the error to invoking `powershell.exe -File`. The script **did execute into its preflight**. At `Start-OwnerWalkthrough.ps1:42`, it evaluates `$full -like "$([IO.Path]::GetFullPath($RepoRoot))*"`. The literal repository name contains `[Alveara-Dental]`, which `-like` parses as a wildcard character class; that pattern is invalid. A read-only evaluation of the same expression reproduces the exact exception. The check occurs before the script's first folder creation and outside its later `try`, explaining the absence of its own failure message. Switching to `Set-Location -LiteralPath` and `-Command` leaves this `-like` expression in place and would not fix it.

Replace the path-containment check with a non-wildcard comparison against the canonical root and its trailing directory separator. It must match the root itself or a child under `root + '\'`, case-insensitively, and reject a sibling with the same prefix. Apply the same approach to the adjacent Dev-Data check so both express path containment rather than string-prefix wildcard matching. Review the exact diff and a harmless, read-only check of the bracketed root and sibling cases. Do not create a database as part of that check.

Preserve the failed log and pre/after checks as a stopped attempt, without calling the script unexecuted. The owner token was not issued. The environment start needs a fresh, explicit Go after the corrected code and evidence are committed and verified. The OneDrive and `Test-Data/` archive decisions remain deferred.
