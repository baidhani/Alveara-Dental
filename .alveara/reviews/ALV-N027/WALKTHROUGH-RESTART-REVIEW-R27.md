# ALV-N027 owner walkthrough interruption and restart proposal review R27

**Decisions:**

1. **GO to stop the current throwaway session once** with the unchanged committed `Stop-OwnerWalkthrough.ps1`, targeting only `C:\.alvera-data\Test-Data\Temp\owner-walkthrough\8a503a5b\session.json`. The stop script's validated teardown may stop the recorded client process tree and drop exactly `AlveraWalk_owner_8a503a5b` and its session folder. No manual or broader cleanup is authorized.
2. **GO to draft the guide correction** and prepare a scratchpad-only fake-child restart probe. A harmless probe may run if it invokes no product API, token script, database, or live port, and writes only to its scratchpad. Show the exact probe code and log; a copied simulation alone is not proof that the production supervisor wiring works.
3. **HOLD the supervisor code, guide, commit, and fresh start for further review.** No fresh database or setup token is authorized now.

## Read-only checks supporting the stop

The live session file still identifies `AlveraWalk_owner_8a503a5b`, API PID 24868 (`dotnet`), and client PID 16004 (`cmd`). A read-only process check found API PID 24868 gone; client PID 16004 is present with the recorded start time `2026-12-06T12:24:16.4141140-06:00`, and its descendant Node process listens on `[::1]:5173`. Nothing listens on port 5072. SQL Server lists exactly the named owner database and its two recorded files under `C:\.alvera-data\Test-Data\Database`. The session file still says `running`, which is stale now that the API is down. `Stop-OwnerWalkthrough.ps1` is unchanged from its reviewed SHA-256 `14dade878be0fd5824c6e0548ebd44334c6d65db87ea0cfa0c86954ee3d88013`.

Before stopping, recheck the session file, recorded process identities, SQL Server's database-file list, and owner observations. Preserve any partial observation sheet without token, password, MFA code, QR, recovery code, or screenshot of secrets. The owner walkthrough was interrupted; do not mark unvisited steps as passed. Run the stop script once and save its full non-secret output and exit code. Afterwards verify the exact database, both files and session folder are gone, ports 5072/5173 free, residue `1 0 0`, and the repository tree and 72 `Test-Data/` files unchanged. If validation or teardown fails, preserve the session file and stop for review; do not delete by hand.

## Supervisor and launch review points

Product source `StartupModeMiddleware.cs` sets `Environment.ExitCode` to `StartupModeState.RestartRequestedExitCode` (75) and stops the host after the setup response. This supports the supervisor design, but the first live API's exit code was not captured. Describe the cause as consistent with that code and the observed API shutdown, not as a measured exit-75 result.

The uncommitted `Watch-OwnerWalkApi.ps1` (working-copy SHA-256 `d3ac1ac5eb558e18acc6af896aaf5b5663b72cd9456adcb3445f14727b58db59`) runs the product API as a child and restarts on exit 75, capped at three restarts. The uncommitted `Start-OwnerWalkthrough.ps1` (SHA-256 `7e5d5e999805ec4bc893f9b6145cfccfe6302f990e1853c5a64b41422c72d06a`) records the supervisor as the session process. Both parse by the implementation agent's report; no runtime proof exists yet. The owner token and stop scripts remain unchanged.

Before a fresh-start Go, review a probe that exercises the same restart loop, the revised guide, and the final script diff. Resolve the inherited output-pipe issue or explicitly design how a start wrapper reports a result while long-running children stay alive; do not add an unreviewed output-capture path. Then commit the interrupted-session evidence and reviewed fix separately from any later start. A successful fresh start must later show the API's observed exit 75 and restart into Normal mode after owner setup, while keeping the token private.

The OneDrive sync check and `Test-Data/` archive remain deferred; ALV-N027 remains open.
