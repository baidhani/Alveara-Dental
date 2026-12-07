# ALV-N027 owner walkthrough: API supervisor and output-handle fix (probes)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-06
- **Authority:** R27 (`05bb1ac9…80a5`: draft the guide, scratchpad-only fake-child probe); R28 (`58c7e4d0…bab1`: output-handle fix and probe, guide two-minute wording).
- **Why:** start attempt 3 (`../start-attempt-3/`): after setup the product API stops so its supervisor starts it again in Normal mode (exit code 75, `StartupModeMiddleware.cs`); the walkthrough had no supervisor. Separately, the children inherited the start wrapper's output handle, so the wrapper only returned at teardown.

## The change

- `scripts/Watch-OwnerWalkApi.ps1` (new): runs the product API as its child (`New-WalkApiStartInfo`, same settings); `Invoke-WalkSupervisorLoop` restarts it on exit 75 once port 5072 is free (up to 30 s), at most 3 restarts; any other exit ends the supervisor with that code. Logs times, process ids and exit codes only, to `<session>\api-supervisor.log`.
- `scripts/Start-OwnerWalkthrough.ps1`: starts that supervisor (with `-Command` + `Set-Location -LiteralPath` + `&`, never `-File`) and records it as the session's API process, so the stop script's `taskkill /T` stops supervisor and API. The supervisor and the client dev server are started through ShellExecute in hidden windows (`UseShellExecute = $true`, `WindowStyle = Hidden`), so they inherit no output handle from the start script; their console output is shown nowhere and saved nowhere.
- `docs/design/ALV-N027_OWNER_WALKTHROUGH_GUIDE.md` revision 5: §1.1 supervisor, launch and output-handle bullets; A2/A3: "restarting", then the sign-in page opens by itself when the API answers, the page waits up to two minutes (`RESTART_GIVE_UP_MS = 120_000`), otherwise "DentalKeep did not come back"; in this A2 submit-and-restart flow there is no "Go to sign in" link (`SetupPage.tsx` renders that link only in its separate `completed` and `error` states). 30 steps and 30 sheet rows unchanged.
- `Stop-OwnerWalkthrough.ps1` and `Show-OwnerSetupToken.ps1` are unchanged.

## Probes (scratchpad only; no product API, database, token script or live port)

1. **Restart loop** (`restart-probe/`): `probe-supervisor.ps1` extracts `Invoke-WalkSupervisorLoop` by AST from the working copy of `Watch-OwnerWalkApi.ps1` (SHA-256 `5f5be302…9e74`) and drives it with fake `powershell -Command "exit N"` children and a stub port check. 4/4 pass: 75→0 restarts once and returns 0; 3 is not restarted; 75×4 stops at the 3-restart cap (returns 1); a busy port prevents the restart (returns 1).
2. **Output handles** (`handle-probe/`): `run-handle-probe.ps1` runs the real wrapper form (`powershell.exe -Command '...; & ''.\fakestart.ps1''; exit $LASTEXITCODE' *> log`) against `probe-[Alveara-Dental]\fakestart.ps1`, which starts one long-lived fake child (`Start-Sleep 300`) and exits 7.
   - `shell` (the fix): the wrapper **returned after ~1 s with exit 7**, fake child alive.
   - `inherit` (the old form): the wrapper **did not return within 30 s**, fake child alive; it returned (exit 7) only after the fake child was stopped.
   - Cleanup: the runner requested `Stop-Process` for only the two fake children it recorded (pids in `child-*.pid`). It logged no check after the stop; the two ids were not running when R29 was reviewed.

## Not shown

- The real API wiring: a fresh start must later show, in `api-supervisor.log`, an observed exit 75 after the owner's setup and the API answering again in Normal mode.

## Files

| File | Source SHA-256 | Stored-blob SHA-256 | CRLF pairs in source | Bare CR bytes in source |
|---|---|---|---|---|
| `restart-probe/probe-supervisor.ps1` | `4687be683f21d5f7d3127ee3cf2f7e503b78e297ce423b0d37781b75a46d449f` | `4687be683f21d5f7d3127ee3cf2f7e503b78e297ce423b0d37781b75a46d449f` | 0 | 0 |
| `restart-probe/probe-supervisor.log` | `ea4c2f98d9daa5b7f157b866c09e7c09be1a255fc76d94aab7beb3ee5bc36beb` | `e954734565bf0894e62a009470a2ce876300012f11d51339d192f8d4d79ff7db` | 31 | 0 |
| `handle-probe/run-handle-probe.ps1` | `934737a5d5788a5be3a3d00231725be65bed1b66c71ab2cc98a4d02df8049ac8` | `934737a5d5788a5be3a3d00231725be65bed1b66c71ab2cc98a4d02df8049ac8` | 0 | 0 |
| `handle-probe/probe-[Alveara-Dental]/fakestart.ps1` | `0541ebfe794b4742fd49b3e6d74a51f55bef2d3ed40d0fca59775e73e6bfb486` | `0541ebfe794b4742fd49b3e6d74a51f55bef2d3ed40d0fca59775e73e6bfb486` | 0 | 0 |
| `handle-probe/handle-probe.log` | `af334f9299fbff31cb986ccce9da53aa4fe8d2412ad65172e1ddda50729386d2` | `ef86bc28dbf76b45543c4c3136d4ac1f19523907cbec31b6750ea959d020e529` | 6 | 0 |
| `handle-probe/wrapper-shell.log` | `a26c93cef620207da7aeff4f25d49e0daf3cbccbc61b9dd4aa9372be987ba184` | `a26c93cef620207da7aeff4f25d49e0daf3cbccbc61b9dd4aa9372be987ba184` | 0 | 1 |
| `handle-probe/wrapper-inherit.log` | `ba6a27cc37618bd65b82ee8c10e7358d05f63c78c9594d78ea1bbc9371bbe7f1` | `ba6a27cc37618bd65b82ee8c10e7358d05f63c78c9594d78ea1bbc9371bbe7f1` | 0 | 1 |
| `handle-probe/child-shell.pid` | `d4c572a6e5576f6bb1541c02f652c27ffeb97c76d25fc65a38cd72329d1e87ee` | `942e81ef8d1a77eebc62bb8117e209834f717d65a89f53e23d0431c44a1d696c` | 1 | 0 |
| `handle-probe/child-inherit.pid` | `17a6de0b4b596fa368e8a495f09539bce1f30e42f30ba86d45a6ed09274ae4d5` | `3749f41f5f9e86cc610222cd33e137773bd87ceae3d1ff501de237fcf15d3171` | 1 | 0 |

- Copies are byte-identical to the agent's scratchpad sources (`walk-restart-probe\`, `walk-handle-probe\`).
- Line endings in git (`core.autocrlf=true`): CRLF pairs are stored normalised to LF, so files with CRLF pairs have a different stored-blob hash. The bare CR bytes in `wrapper-shell.log` and `wrapper-inherit.log` (a CR not followed by LF) are stored unchanged, so those two files keep their source hash. Files with neither are stored unchanged. This note itself is recorded by its post-commit blob hash.
