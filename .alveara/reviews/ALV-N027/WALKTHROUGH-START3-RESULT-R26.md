# ALV-N027 owner walkthrough third-start result review R26

**Decision: the throwaway environment is ready for the owner's private setup-token step.** Do not start another environment. The agent must not run, capture, or view `Show-OwnerSetupToken.ps1` or its output. The owner follows guide §1.4 in a PowerShell window they open themselves, without a transcript or screen recording, then uses a fresh private browser window for the walkthrough.

## Verified read-only

- The saved `walk-start3/prechecks.txt` reports HEAD `7c5d604`, the expected three excluded working-tree entries, all 72 `Test-Data/` files matching, residue `1 0 0`, no owner session folder or owner database files, and ports 5072 and 5173 free. The first three precheck attempts were tooling/quoting failures; the fourth passed before the start. The agent reports one use of the R25 wrapper after that pass.
- `start.log` contains the build, migration completion, API Setup-mode line, and `Ready` with session file `C:\.alvera-data\Test-Data\Temp\owner-walkthrough\8a503a5b\session.json`. I independently read the session file: state `running`, database `AlveraWalk_owner_8a503a5b`, recorded API PID 24868 and client PID 16004; it contains session metadata, no token field.
- Independent localhost checks returned `{"mode":"setup","setupAvailable":true}` from `http://127.0.0.1:5072/api/setup/status` and HTTP 200 from `http://localhost:5173/setup`. The listeners were `127.0.0.1:5072` PID 24868 and `[::1]:5173` PID 40632. A read-only SQL query returned residue `1 1 0` with exit 0. The agent's saved after-start check reports the same DB name, two DB files under `C:\.alvera-data\Test-Data\Database`, unchanged HEAD/tree, and 72 matching `Test-Data/` files.

## Wrapper status limit

The saved `start.exit.txt` contains the start time only, and the output file has no final wrapper exit line. The PowerShell launcher process recorded as parent of the API and client is no longer present, while the API/client processes are running; their inherited output handles appear to keep the outer output capture open. The log is locked by another process and could not be hashed during this review. **Do not report a wrapper exit code or call the launcher completed on that basis.** The live Setup-mode checks and the `Ready` line support the narrower result: the environment is running and ready for owner setup. Preserve the output; assess the final exit and log hash after the environment is stopped. Do not terminate the wrapper or child services now merely to obtain an exit line.

The owner alone runs, in a new private PowerShell window:

```powershell
Set-Location -LiteralPath 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]'
.\scripts\Show-OwnerSetupToken.ps1 -SessionFile 'C:\.alvera-data\Test-Data\Temp\owner-walkthrough\8a503a5b\session.json'
```

The owner then opens `http://localhost:5173/setup` in a fresh private browser window. No token, password, MFA secret, QR code, one-time code, or recovery code belongs in chat, logs, screenshots, or the observation sheet. The owner walkthrough and final stop remain separate steps; ALV-N027 is still open. OneDrive sync and the 72-artifact archive remain deferred.
