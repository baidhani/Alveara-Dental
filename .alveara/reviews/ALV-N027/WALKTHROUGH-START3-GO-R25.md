# ALV-N027 owner walkthrough third start Go R25

**Decision: GO for one third start attempt using the unchanged committed owner walkthrough scripts at `7c5d6042eec1157c71b9bea524d5a653ae8a7f25`.** R18 and R22 were consumed by the two separately recorded failed starts. This Go authorizes only starting the throwaway environment and the script's own failure cleanup. It does not authorize the agent to issue or view a setup token, push, checkpoint, or touch AlveraDev, Dev-Data, OneDrive, or the 72 `Test-Data/` artifacts.

## Commit and launch verification

The commit contains exactly the 20 reviewed paths and no product or walkthrough-script change from `cf1c796`. The corrected attempt-2 note's committed SHA-256 is `ecea5c70c8bbc8fee48cface67d792ec176c3b20477846ea3e155d7e937e2c15`; its table gives the full source and stored-blob hashes for all 15 evidence inputs, and the committed blobs agree. `PROGRESS.md` and the R21–R23 review copies match the staged values reviewed in R24. The working tree shows only the three pre-existing excluded entries. R24 remains outside the repository for a later reviewed commit.

The approved launch is the exact Windows PowerShell 5.1 outer-shell form demonstrated by the harmless exit probes:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command 'Set-Location -LiteralPath ''C:\Users\firas\Documents\AI-Project-[Alveara-Dental]''; & ''.\scripts\Start-OwnerWalkthrough.ps1''; exit $LASTEXITCODE'
```

The outer single quotes preserve the child’s literal `$LASTEXITCODE`. The saved probes from a folder containing `[Alveara-Dental]` show wrapper exits 7 and 0 for scripts that exit 7 and 0; the double-quoted negative control returned the wrong code and must not be used. Do not use `powershell.exe -File` for this path.

## Attempt boundary

1. Repeat the full prechecks before the run: HEAD `7c5d604`, exactly the three expected working-tree entries, all 72 `Test-Data/` paths and hashes matching the frozen inventory, residue `1 0 0`, no owner session folder or `AlveraWalk_owner_*` database files, and ports 5072 and 5173 free. Save the results. Any difference stops the attempt before launch.
2. Use the approved wrapper **once** and save its full non-secret output, actual wrapper exit status, and duration in a fresh `walk-start3/` scratchpad folder. Do not retry automatically.
3. On success, check and report the exact session-file path, the product API's `mode: setup` response, the client URL, residue `1 1 0`, recorded processes and ports, and unchanged repository tree and 72-file inventory. Stop there. The owner issues the setup token privately under guide §1.4; the agent must never invoke or capture that script.
4. On failure, report the exit code, script cleanup result, and exact database, file, session-folder, process, port, tree, and `Test-Data/` residue. Preserve any session file and all logs. No further attempt or manual cleanup is authorized without review.

The attempt-1 and attempt-2 records remain immutable. The owner walkthrough and final stop remain later steps.
