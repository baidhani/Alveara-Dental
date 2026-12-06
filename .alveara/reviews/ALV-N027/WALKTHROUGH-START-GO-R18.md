# ALV-N027 owner walkthrough environment start review R18

**Decision: GO for one start of the throwaway owner walkthrough environment using the committed `Start-OwnerWalkthrough.ps1` at `84e3913f41afd70bda41b8d0bcea11ca7f94e252`.** This authorizes only the environment start and its scripted failure cleanup. It does not authorize the agent to issue or view a setup token, run the owner’s browser walkthrough, push, checkpoint, alter AlveraDev, or archive `Test-Data/`.

## Commit verification

The commit contains exactly the ten paths approved in R17: the guide, four scripts, four R13–R16 review records, and `PROGRESS.md`. I checked each committed blob. The five guide/script hashes equal R17; the four review records equal their immutable sources; `PROGRESS.md` is `5622312c90783c872661b2a513a339dc7b841286ecae8c014d9f64e7f9cab28f` and states that the scripts were parsed but not executed. The working tree still has only the two pre-existing unrelated files and untracked `Test-Data/`. R17 remains outside the commit for a later record.

## Start boundary

1. Before the start, check HEAD `84e3913`, the expected working-tree entries, all 72 `Test-Data/` paths and hashes against the frozen inventory, residue `1 0 0`, and ports 5072 and 5173 free. Save results without capturing secrets. If any check differs, stop and report it; do not start.
2. Run `scripts/Start-OwnerWalkthrough.ps1` once. It must create only a new `AlveraWalk_owner_<8 hex>` database and its session under `C:\.alvera-data\Test-Data\Temp\owner-walkthrough\<id>`, leave the product API in Setup mode on loopback port 5072 and the client on 5173, and issue **no** setup token. Do not retry a failed start automatically.
3. After success, report the exact session-file path, the setup URL, the API Setup-mode result, residue `1 1 0`, and the unchanged repository tree and 72-file inventory. Do not run `Show-OwnerSetupToken.ps1` through agent tools or chat; the owner follows guide §1.4 in a private PowerShell window after receiving the session-file path.
4. If start fails, report its exit code, the script’s cleanup result, the exact database and session-folder residue, the port state, and any remaining process. Preserve any session file and stop for review. Do not delete residual resources by hand.

The owner’s observations and final stop remain separate steps. The OneDrive sync check and `Test-Data/` archive remain deferred.
