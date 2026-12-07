# ALV-N027 owner walkthrough: start attempt 3 (started; walkthrough INTERRUPTED at A2; stopped clean)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-06 (start 12:23:34 local; stop 17:37:41 local)
- **Authority:** start Go R25 (`7332c0cd…14fe`); result review R26 (`37575e6e…7e10`); stop Go R27 (`05bb1ac9…80a5`); stop and supervisor review R28 (`58c7e4d0…bab1`).
- **Scripts:** as committed in `7c5d604` (no supervisor). Launched once with the R25 `-Command` wrapper (outer single quotes), never `-File`.
- **Result:** the environment **started and reached Setup mode**. The owner's walkthrough was **interrupted at step A2**. **Steps A3 onward were not reached and are not passed.** The session was stopped once with the unchanged stop script, exit 0, residue `1 0 0`.

## What happened, in order

1. **Prechecks** (`prechecks.txt`, 12:23:23): HEAD `7c5d604`; the three expected working-tree entries; 72/72 `Test-Data/` files matching the inventory; residue `1 0 0`; no session folder or owner database file; ports 5072 and 5173 free. Three earlier precheck runs failed only on the agent's own `sqlcmd` quoting under Git Bash (SQL Server was running); they are kept as `prechecks-tooling-failure*.txt`. `checks-v1.sh` is the first, broken check script; two intermediate sed-edited versions were overwritten and are not kept; `checks.sh` is the final one, used for the passing prechecks and every later check.
2. **Start, once** (`start.log`): build, migrations, `Database AlveraWalk_owner_8a503a5b created`, `API on http://127.0.0.1:5072 in Setup mode`, `Ready. Session file: C:\.alvera-data\Test-Data\Temp\owner-walkthrough\8a503a5b\session.json`.
3. **After the start** (`after-start.txt`): `GET /api/setup/status` = `{"mode":"setup","setupAvailable":true}`; client HTTP 200 at `/setup`; residue `1 1 0`; API PID 24868 (`dotnet`), client PID 16004 (`cmd`), listener on 5173 `node` PID 40632; HEAD, tree and the 72 files unchanged.
4. **The owner's private token step and setup** (owner-observed, reported in chat; the agent did not run or see the token script): after submitting setup at A2, the page showed "DentalKeep is restarting…" and the server did not come back; a refresh still showed it offline.
5. **Agent read-only check:** API PID 24868 gone, port 5072 closed, `/api/setup/status` not answering; client still up. Product source: after setup, `StartupModeMiddleware.cs` sets `Environment.ExitCode = 75` and stops the host so that its supervisor starts it again; the walkthrough had no supervisor. **The API's exit code was not captured**; the cause is *consistent with* that code and the observed shutdown, not a measured exit 75.
6. **Stop, once** (`stop/`): pre-stop checks (`before-stop.txt`: stop-script SHA-256 `14dade87…8013` as reviewed; the server's two database files match the session; API gone, client running); `session.json.copy` (session metadata only, no token field); `stop.log`: client tree stopped, API already gone, database dropped, folder deleted, residue `1 0 0`; `stop.exit.txt`: exit 0 after 3 s; `after-stop.txt`: no owner database or files, no session folder, ports free, HEAD and the 72 files unchanged.
7. **The wrapper's exit:** `start.exit.txt` gained its final line only when the stop ended the client: `wrapper exit code 0 after 18850 s`. The children had inherited the wrapper's output handle (fixed separately, `supervisor-fix/`). The 0 is the start script's own exit code.

## Not copied

- The session folder's data-protection key file (`Keys/…xml`) was deleted with the throwaway folder and was never copied.
- No token, password, MFA secret, QR code, one-time code or recovery code is in any file. The owner kept no observation sheet in the session folder.

## Files

| File | What | Source SHA-256 | Stored-blob SHA-256 | CR bytes in source |
|---|---|---|---|---|
| `prechecks.txt` | passing prechecks | `c0e28703d083c72b88086d762e70e0e5b30c5ecb396e24ab7fcd4c84fda3f3db` | `c0e28703d083c72b88086d762e70e0e5b30c5ecb396e24ab7fcd4c84fda3f3db` | 0 |
| `prechecks-tooling-failure.txt` | precheck run 1 (tooling failure) | `bd0dea8c64a4b3aaa4330543075ca5b58f79d8d2bc28488bdc8763a39c07e640` | `99e0397f230be6e272d38d103afa7e8354a3f2f918578fd7d1d31981310d7226` | 6 |
| `prechecks-tooling-failure-2.txt` | precheck run 2 (tooling failure) | `3c9ff4fe70c0c6dc24aa2bcd2e0fc134659416150de14578f068b0fe14b20515` | `e6bbaa27ca70cab4dd8e47387cd310a61e49403760f081da5f21b25a801efe93` | 6 |
| `prechecks-tooling-failure-3.txt` | precheck run 3 (tooling failure) | `8363f0fb98e8c026406b7fe82e16a134b4a069bc4852325d176971d19ae2180f` | `85676e61f64260e2841e2d1756bc21ecb1c204ef3d627d62f98b3fb588ee029e` | 6 |
| `checks-v1.sh` | first (broken) check script | `6946bf92416ec877acfa73b300d05401d3bc0028d43c140c41dbcbf0628f572d` | `6946bf92416ec877acfa73b300d05401d3bc0028d43c140c41dbcbf0628f572d` | 0 |
| `checks.sh` | final check script | `973f815fe76c58a1973240eb8f9f937cc3d9f5fbeeaa1a8af85993793e530abb` | `973f815fe76c58a1973240eb8f9f937cc3d9f5fbeeaa1a8af85993793e530abb` | 0 |
| `start.log` | the start's full output | `ea89ad2d4bad853de05097fd77624f9eecda4bb772e4094d25bb24d925221d7c` | `ccde6af1b57af019ec04c89a863fcbadc62f1901ec21c36f559ba5cce87a2f05` | 18 |
| `start.exit.txt` | start time and final wrapper line | `e87c190a113f27b7a83b1eb61b2486ea94ae92afa4310ee14951362320cc5f9a` | `65733cc5920483d0a9831482776da5fb2a47eaea039a3051afede1b0765a5347` | 2 |
| `after-start.txt` | checks after the start | `53896b1c627c61427bf12766652cf6f42181f397d3c5dda882e3856eac4198c7` | `cb61d46966af4917116fb7883cd366fcde7f8a48fe97529756267eddb2b76d20` | 24 |
| `stop/before-stop.txt` | pre-stop checks | `8db821d29eb12162f6d9ffc71837d191ba108941adefef33a2642032b8976b2f` | `8db821d29eb12162f6d9ffc71837d191ba108941adefef33a2642032b8976b2f` | 0 |
| `stop/session.json.copy` | the session file before the stop | `3b6151459399a6c35a29c190b4f8a25ffa042b78caf75ad29c1d667121ec33d6` | `cec6b3536b39be9ca236b2d44d367d6357e1ee25d203f90b24f031e2c203d4e1` | 24 |
| `stop/stop.log` | the stop's full output | `91d5c67787448654a7db80924c95f8836c6580534f555df3f21542f5a11f8908` | `54c126f1b3fec2320442b1a538e69e738ccc09bd63e182669e3c54567658a100` | 5 |
| `stop/stop.exit.txt` | exit 0, 3 s | `a7ed688e209977107e4f68ef40e7a30d57ceee18a91f3636ad61c55835bafc95` | `9633aee29b8612e8c86cadc8f373514d83f6a6330f8f1d68d6a816b82762b8da` | 1 |
| `stop/after-stop.txt` | checks after the stop | `cf547cb154a8801d07ff6e7b56c60637396bffbfac7ae6283f70e6f922b54a7a` | `cf547cb154a8801d07ff6e7b56c60637396bffbfac7ae6283f70e6f922b54a7a` | 0 |

- Copies are byte-identical to the agent's scratchpad sources (`walk-start3\`, `walk-stop1\`).
- Files with CR bytes are stored LF-normalised in git (`core.autocrlf=true`); both hashes are in the table above; they are equal where the source has no CR byte. This note itself is recorded by its post-commit blob hash.
