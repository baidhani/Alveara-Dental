# ALV-N027 owner walkthrough second start Go R22

**Decision: GO for one second start attempt using the committed `Start-OwnerWalkthrough.ps1` at `cf1c796c067bf0035df44c176f8bf043c5eed766`.** This is a new Go; R18 was consumed by the failed first attempt. It authorizes only starting the throwaway environment and the script's own verified failure cleanup. It does not authorize the agent to issue or view a setup token, run the owner's browser walkthrough, push, checkpoint, or touch AlveraDev, Dev-Data, OneDrive, or the 72 `Test-Data/` artifacts.

## Verification before the Go

The commit contains exactly the 14 R21 paths. I checked all committed blobs against the reviewed staged values: the two script fixes are `a4a5955868da74afb836d5588389f581a2d4edae22afcc5b5eba4b49bc32788b` and `02ecb77bbf7d28083872cf68e2e52b927ebc456ece84cc0886272716ce974e6a`; the corrected attempt note is `8a3b1a7001397367217ef05492089597d1fe8a2beae0492d355295957acdf853`. The other 11 blobs match R21's staged list, including the disclosed LF-normalized logs. The note no longer says the path-check script reads nothing. Git status shows only the two pre-existing unrelated files and untracked `Test-Data/`.

## Attempt boundary

1. Repeat R18's prechecks on HEAD `cf1c796`: exact expected working-tree entries, the frozen 72-file `Test-Data/` path-and-hash inventory, residue `1 0 0`, no owner session folder or owner database files, and ports 5072 and 5173 free. Save the results. If any check differs, stop without starting.
2. Start **once**, using the same `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-OwnerWalkthrough.ps1` invocation from the correct repository working directory. The first attempt reached the script's preflight; the committed path-containment fix is the intended changed variable. Save the full non-secret output, exit code, and time. Do not retry automatically.
3. On success, verify and report the exact session-file path, the product API's Setup-mode response, the client URL, residue `1 1 0`, the recorded processes and their ports, and the unchanged repository tree and 72-file inventory. Stop there. The **owner** runs `Show-OwnerSetupToken.ps1` directly in their own private PowerShell window under guide §1.4; the agent never invokes it or receives its output.
4. On failure, report the exit code and the script's cleanup result, plus exact database, file, session-folder, process, port, tree, and `Test-Data/` residue. Preserve any session file and logs; do not retry, delete residual resources by hand, or issue a token. Return for review.

The first failed attempt remains recorded separately in `start-attempt-1/`; the second attempt must have a fresh output folder. The owner observations and final stop remain separate steps. R21 itself remains outside the repository until a later reviewed commit.
