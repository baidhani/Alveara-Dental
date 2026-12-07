# ALV-N027 owner walkthrough stop, restart probe, and guide review R28

**Decision: ACCEPT the clean stop and the focused supervisor-loop probe. HOLD the fresh start and commit until the output-pipe design, final scripts, guide wording, and interrupted-session evidence are reviewed.** No token or new database is authorized under this review.

## Stop and residue

The approved `Stop-OwnerWalkthrough.ps1` ran once against session `8a503a5b`, exit 0 in 3 seconds. Its log reports the recorded client process tree stopped, the already-gone API process, the exact owner database dropped, the session folder deleted, and residue `1 0 0`. The saved pre-stop record matches the session and the server's two database-file paths. I independently queried SQL Server after the stop: residue `1 0 0` with exit 0. The exact session folder and both owner database files are absent, and no process listens on ports 5072 or 5173. The saved after-stop record reports HEAD `7c5d604`, the expected unrelated entries plus the uncommitted supervisor drafts, and all 72 `Test-Data/` files unchanged. The data-protection key file was in the deleted throwaway folder and was not copied.

The third start's wrapper wrote its final exit 0 only after the client was stopped, 18,850 seconds after launch. Its final `start.log` SHA-256 is `ea89ad2d4bad853de05097fd77624f9eecda4bb772e4094d25bb24d925221d7c`; `start.exit.txt` is `e87c190a113f27b7a83b1eb61b2486ea94ae92afa4310ee14951362320cc5f9a`. This establishes the inherited output-handle problem; it does not change the earlier live Setup-mode verification. The product API's exit code after the owner's setup was not captured.

## Supervisor and probe

`Watch-OwnerWalkApi.ps1` working-copy SHA-256 `5f5be30255ab7d9cb00f00ca860b2460c3f4683ab30717134ee004ca42df9e74` factors the restart logic into `Invoke-WalkSupervisorLoop`. The probe script extracts that function by AST from the working file and supplies fake `powershell.exe` children, a stub port check, and an in-memory log. Its SHA-256 is `4687be683f21d5f7d3127ee3cf2f7e503b78e297ce423b0d37781b75a46d449f`; log SHA-256 `ea4c2f98d9daa5b7f157b866c09e7c09be1a255fc76d94aab7beb3ee5bc36beb`. The four cases pass: 75→0 restarts once; exit 3 does not restart; four 75 exits respect a three-restart cap; and a busy-port stub prevents restart. I inspected the probe and log. This proves the loop under fakes, not the real API wiring or its observed exit 75.

The uncommitted `Start-OwnerWalkthrough.ps1` SHA-256 `7e5d5e999805ec4bc893f9b6145cfccfe6302f990e1853c5a64b41422c72d06a` launches the supervisor with `-Command` and records it as the session API process. Both changed scripts parse with zero errors. The unchanged token and stop scripts need no source change for this design.

## Remaining corrections before a fresh-start Go

1. **Output handles:** Show a concrete script diff and a harmless long-lived-child probe proving the start wrapper returns its exit status promptly while the child remains alive. The current `ProcessStartInfo` calls leave the API supervisor and client with inherited output handles, so the wrapper cannot finish until teardown. If output is redirected, specify its destination and avoid saving token, password, patient, or other sensitive application output in repository evidence. Do not add an unreviewed capture path.
2. **Guide timeout:** Revision 5's A2 says the sign-in page opens “within about a minute.” `SetupPage.tsx` polls for up to 120 seconds (`RESTART_GIVE_UP_MS = 120_000`) before showing “DentalKeep did not come back.” State that the page redirects automatically when the API returns, with a limit of up to two minutes, rather than promising about one minute. The A2/A3 correction from “Go to sign in” to automatic redirect otherwise matches the UI source. Keep the 30 step IDs and sheet rows in one-to-one order.
3. **Interrupted-session evidence:** Preserve the third start's final log and exit, pre/after checks, the stop record, and any owner-observed interruption without secrets or a copied data-protection key. Do not mark A3 onward as passed. Keep this evidence separate from the proposed supervisor fix, and show the exact commit paths and hashes before committing.

The next real start must be separately authorized after the final code/guide review, a clean stop record, and the evidence/fix commits. It must later demonstrate the supervisor's observed exit 75 and the API returning in Normal mode after owner setup. ALV-N027 remains open; the OneDrive sync and `Test-Data/` archive remain deferred.
