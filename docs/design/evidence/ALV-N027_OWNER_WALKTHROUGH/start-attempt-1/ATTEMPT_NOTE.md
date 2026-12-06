# ALV-N027 owner walkthrough: start attempt 1 (STOPPED, failed in preflight)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-06 (attempt at 01:19 local)
- **Authority:** start Go R18 (`000ff048…1135`), one start only. Failure review R19 (`d9ba8b8b…f536`): stop, no retry. Path-fix review R20 (`b970d366…d4e3`).
- **Script run:** `scripts/Start-OwnerWalkthrough.ps1` as committed in `84e3913` (committed-blob SHA-256 `fc1e9fda8ab52b3f62191514828cc21437f72830ea1d5a208bd3489f332054c3`, revision 4 with the R16 wording).
- **Result:** **failed, exit code 1, after 0 s. Nothing was created. No setup token was issued.** This attempt is kept as a stopped attempt; it is not a pass and not "unexecuted".

## What ran

1. **Prechecks (R18 item 1), all as required** (`prechecks.txt`): HEAD `84e3913`; the three expected working-tree entries; the 72 `Test-Data/` files matching the frozen inventory; residue `1 0 0`; ports 5072 and 5173 free.
2. **The start, once:** `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-OwnerWalkthrough.ps1`, all output to `start.log`; exit code in `start.exit.txt`.
3. **After the failure, read-only** (`after-failure.txt`): no `AlveraWalk_*` database (residue `1 0 0`); no folder `C:\.alvera-data\Test-Data\Temp\owner-walkthrough`; no `AlveraWalk_owner_*` database file; ports 5072 and 5173 free; HEAD and tree unchanged; the 72 `Test-Data/` files unchanged. Nothing was retried or cleaned up by hand.

## Cause (as R19 found it)

- The script **did run**. It loaded `DevEnvironment.ps1` and `OwnerWalkthroughSession.ps1`, then reached its preflight refusals.
- At line 42, `if ($full -like "$([IO.Path]::GetFullPath($RepoRoot))*")` used `-like`, which treats the repository path's `[Alveara-Dental]` as wildcard syntax. PowerShell threw "The specified wildcard character pattern is not valid: …AI-Project-[Alveara-Dental]…". The line-41 Dev-Data check had the same form.
- That preflight runs **before** the session folder, the database or any process is created, and outside the failure handler. So the throw ended the script with exit 1, and there was nothing for a cleanup to remove. The after-failure checks confirm this.

## Correction of the agent's earlier explanation

The agent's first report said the failure was the launch method (`-File` with a bracketed path) and that "the script itself never ran". **Both statements were wrong.** The error came from the script's own `-like` check (R19), and changing only the launch command would have failed again the same way.

## The fix (accepted in R20; not yet started)

- `scripts/OwnerWalkthroughSession.ps1`: new `Test-PathInside`, an ordinal, case-insensitive comparison of canonical full paths that accepts the root itself or a path under `root + '\'`, and rejects a sibling sharing the prefix. No wildcard syntax.
- `scripts/Start-OwnerWalkthrough.ps1`: both containment checks (Dev-Data, repository) use it.
- **Read-only check** (`check-pathinside.ps1`, `check-pathinside.log`): it defines only `Test-PathInside`, taken from the working copy by AST, and runs 13 string cases. It reads the shared script to extract only `Test-PathInside`; it creates no files, database, folders or processes. Result: 13/13 pass, exit 0; the old `-like` form reproduces the R19 error.
- **What this does not show:** that a full start succeeds. A corrected start needs a new Go after the fix is committed and checked, with the R18 prechecks repeated.

## Files

| File | What | Source SHA-256 |
|---|---|---|
| `prechecks.txt` | R18 prechecks before the attempt | `bfc55e1f0bf68860ccf24c3ca4e8673bdcc35141bc3611f77cf8f1a8d2774402` |
| `start.log` | the start's full output (UTF-8 with BOM; 10 CR bytes) | `387d5ad068d23f908baf669b6b772725607d5190ba8e5155a81600a295800171` |
| `start.exit.txt` | exit code 1, 0 s (UTF-8 with BOM; 1 CR byte) | `c70a55a748f8fed0e52d1fa4d8031de31cd69b5deebcdec2a1a1a36a46f76d2f` |
| `after-failure.txt` | the residue checks after the failure | `dbbfb45374f21d97132ad4fc46bbf9949d8691313ec55990cc00fcda5ddf8401` |
| `check-pathinside.ps1` | the R19 read-only check | `8e580686a8cb3df75e1eae202af1f5dd110dc88f91362af84d755abb9138701b` |
| `check-pathinside.log` | its output (UTF-8 with BOM; 16 CR bytes) | `2c53220b69bacb3ae6cbd5ddee87cdbfeba821cf6290696b45d7b2cbda49af21` |

- Copies are byte-identical to the sources in the agent's scratchpad (`walk-start\`, `r19\`).
- The three files with CR bytes are stored LF-normalised in git (`core.autocrlf=true`). Their source hashes above are kept; the committed-blob hashes are in the commit record.
- No secret, password, token or patient data is in any file.
