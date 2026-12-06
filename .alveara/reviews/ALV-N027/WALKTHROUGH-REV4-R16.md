# ALV-N027 owner walkthrough guide and launcher review R16

**Decision: R15's three blockers are resolved. HOLD the commit proposal for two precise wording corrections below.** The scripts were parsed without execution. No database, API, browser server, token, or teardown was run. This review does not authorize starting the owner environment.

**Reviewed working-copy SHA-256:**

| File | SHA-256 |
|---|---|
| Guide revision 4 | `57ff65f8d107013193a3850135fa348835df44e855a4f1e6180a826c8aba6dbc` |
| `OwnerWalkthroughSession.ps1` | `7546a2f1cc3aac2dbea034afef6a109f7943d524abfe89f9e31efff40554e97e` |
| `Start-OwnerWalkthrough.ps1` | `4e3e7fc8728ed92d5599ec2b25629741280dc72763b91f9091c94f798b86a74b` |
| `Show-OwnerSetupToken.ps1` | `aef4c0d9140e637a2d796817dbd3f0dd76b38c683dbd0350928479cf1abdfbdc` |
| `Stop-OwnerWalkthrough.ps1` (unchanged) | `14dade878be0fd5824c6e0548ebd44334c6d65db87ea0cfa0c86954ee3d88013` |

## R15 resolution

1. `OwnerWalkthroughSession.ps1` now returns before the folder deletion when either expected database file remains on disk. The session folder and `session.json` remain for recovery.
2. `Start-OwnerWalkthrough.ps1` now protects the initial folder and session-file writes with a separate `try/catch`. It tracks whether this run created the exact session folder and checks its path and contents for reparse points before deleting it on a first-stage failure. The database and processes start only after the session file exists.
3. `Show-OwnerSetupToken.ps1` and the guide now make token privacy an owner-side procedure. The agent must not invoke that script. The script no longer claims that `[Console]::WriteLine` prevents transcript or tool capture, and it accurately describes showing the installer output.

The guide has 30 steps and 30 observation rows; their identifiers match exactly, once each and in order. All four PowerShell files parse with zero errors. Parsing does not prove start, stop, or token behavior.

## Required wording edits before the commit proposal

1. `Show-OwnerSetupToken.ps1:9` and guide `§1.4` say the standard-stream check **catches piping**. `[Console]::IsOutputRedirected` reports standard-stream redirection, not whether PowerShell is consuming script output in a pipeline; it can remain false for captured PowerShell output. Say only that the check may reject redirected or non-console launches. The owner-only direct invocation remains the actual boundary.
2. `Start-OwnerWalkthrough.ps1` first-stage catch says “nothing else was created” when `$rootCreated` is false. `New-Item -Force $WalkParent` may have created the shared parent before failure. Say “this run created no session folder, database, or process”; do not claim it created nothing at all. In the guide, use the same limited description of the first-stage cleanup.

These are wording changes; no new functional path is requested. Show the exact edits and hashes in the commit proposal. Keep the two unrelated files, the OneDrive checkpoint, and the 72 `Test-Data/` artifacts untouched. The owner environment and token still require a separate Go.
