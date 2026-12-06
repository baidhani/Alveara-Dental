# ALV-N027 owner walkthrough guide and launcher review R14

**Decision:** HOLD. Revise the guide and both launcher scripts, then show the exact diffs for review. Do not start a database, issue a setup token, open the owner environment, run cleanup, or commit these drafts under this review.

**Reviewed:** guide revision 2 SHA-256 `1ae1cbf299cced844c7f7b4f71cf9d820fa8dd2958bf6e503903087f651912fc`; `Start-OwnerWalkthrough.ps1` SHA-256 `6642e9725b8f2b197022154376783538c51851ecf9ef836ab0fe06d1abcf0b1c`; `Stop-OwnerWalkthrough.ps1` SHA-256 `545de2b34ab7e5001bf43532363050b57118ea2eca44c78e8135d13cf5d724a9`. Parsing alone is not execution proof.

## Guide corrections

1. The revised first-run route correctly includes mandatory MFA and a separate Practice Owner. The observation sheet, however, lists `B3` twice: 30 distinct named steps but 31 sheet rows. Remove the duplicate and verify a one-to-one list of all steps.
2. On a fresh installation, **Add operatory** is disabled until an active location exists. `OperatoriesTab` sets `createDisabledReason` to “Create an active location on the Practice tab before adding operatories.” E1 currently only looks at the Location section; make it create one disposable active location before E2, or use another concrete non-owner record for the deactivate/reactivate check.
3. F3 remains too vague for a step-by-step owner guide: it does not name the measured-period control or how to select the baseline. Trace the actual UI and state the owner actions in order. Confirm where the F2 and F3 messages appear, or label their exact on-screen text as an observation rather than a guaranteed target.
4. Keep G6 optional with N/A, but do not count it as owner-verified print behaviour when marked N/A. The 30-step count and owner sheet must match after edits.

## Launcher corrections

1. **Token disclosure:** the start script captures the setup token into `$tokenOut` and then prints it with `Write-Host`. If the agent launches this script through a captured command tool, the token enters tool output and chat history. That contradicts the guide's no-secret-in-evidence claim. Design an owner-only handoff through an interactive local terminal or another method that never exposes the token to the agent's captured output, chat, files, or logs. Show the precise invocation path before running it. Do not issue a token during this review.
2. **Partial-start cleanup:** `$dbCreated` is set only after a compound `CREATE DATABASE; ALTER DATABASE ...` call returns. If CREATE succeeds but a later statement fails, cleanup can leave an `AlveraWalk_owner_` database behind. Make cleanup determine whether the exact named database was created and verify its file paths before dropping it. Do not print “Everything ... removed” when a process stop, DB drop, or folder delete failed; retain enough session information for recovery and report residue.
3. **Filesystem target:** `GetFullPath` normalizes syntax but does not prove a path's final target through junctions or symlinks. Before any recursive delete, validate that the resolved target stays inside the intended `Test-Data/Temp/owner-walkthrough/<id>` root, refuse reparse-point paths if needed, and refuse to reuse a pre-existing session folder. Apply this to both failure cleanup and the stop script.
4. **Process stop:** in the stop script, check `taskkill`'s exit status and confirm each recorded process is gone before dropping the database or deleting the session folder. On any failure, stop and preserve the session metadata for a safe retry or manual recovery. The initial process identity checks are useful, but are not a post-stop check.
5. Preserve the good safeguards already drafted: exact `AlveraWalk_owner_<id>` name, same throwaway connection settings for token CLI and API, explicit loopback binding, no test-support routes, setup-mode check, port refusal, recorded process identity, server-side DB-file comparison, and residue reporting.

Keep `AlveraDev`, `Dev-Data`, the OneDrive checkpoint, and the 72 `Test-Data/` artifacts untouched. The owner walkthrough still requires a separate Go after code and guide review.
