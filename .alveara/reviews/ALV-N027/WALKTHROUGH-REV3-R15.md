# ALV-N027 owner walkthrough guide and launcher review R15

**Decision: HOLD.** Do not start the environment, issue a setup token, run teardown, or commit the drafts under this review. Revise the scripts and guide, then present the exact changes. Parsing was reported by the implementation agent; this review did not execute any of the scripts.

**Reviewed working-copy SHA-256:**

| File | SHA-256 |
|---|---|
| Guide revision 3 | `ed5dc11102c644560d07b7b1feb9304ef787622f227c3a71657f6ae642dbfc71` |
| `OwnerWalkthroughSession.ps1` | `4752c4e55987b90e9ba0cbc85b1ee50b1b4ba203ee84205f8f7b03b91f501120` |
| `Start-OwnerWalkthrough.ps1` | `f8bffce87c5eeca7b0a3e128090ee982ba8534e532f430429d5a296db901ad00` |
| `Show-OwnerSetupToken.ps1` | `d791b7c8af8642b838b79431c616f74686213deebbcdad6f721cf972842a81aa` |
| `Stop-OwnerWalkthrough.ps1` | `14dade878be0fd5824c6e0548ebd44334c6d65db87ea0cfa0c86954ee3d88013` |

## Correction to R14

R14 incorrectly said that B3 appeared twice in the observation sheet. The review's displayed line ranges overlapped at one line. The actual revision-2 guide had 30 distinct steps and 30 sheet rows, each ID once and in the same order. Revision 3 preserves that mapping. No B3 edit is required. R14 remains immutable; this record corrects that finding.

## Findings

1. **Preserve session metadata when database files remain.** `OwnerWalkthroughSession.ps1:192` adds a remaining-file error, but execution proceeds to the recursive folder removal at lines 194–204. A teardown can therefore return `Clean = false` after deleting `session.json`, contrary to the stated recovery rule. Return before the folder step whenever a database file remains. Report the files and keep the session folder and file intact.
2. **Cover the first folder and session-file writes with failure cleanup.** `Start-OwnerWalkthrough.ps1:52–61` creates the session folder and writes `session.json` before the `try` at line 64. A failure at line 54, 55 or 61 can leave a folder with no usable session file and bypass the claimed cleanup. Put this stage under a failure path that safely checks and removes only the exact newly created folder, or preserves a recoverable session file; report residue truthfully. Do not rely on `Invoke-WalkTeardown` with an unsaved session as if the metadata were already durable.
3. **Remove the token-capture guarantee that the code cannot prove.** `Show-OwnerSetupToken.ps1:7–13,21–24` says the redirection test excludes a captured tool and `[Console]::WriteLine` keeps the token out of transcripts and logs. The test checks standard-stream redirection and `ConsoleHost`; it does not establish who opened or is recording the console. The guide likewise claims the token is never in a log (`§1.4`). Retain the owner-only procedure, but state it as an operational requirement: the owner opens a private terminal, runs the token script directly, and does not enable a transcript or screen recording; the agent never invokes it. Remove the absolute claims about capture and transcripts. Do not issue a real token to validate this correction.

## Confirmed improvements

- The guide now has one-to-one step and sheet IDs. E1 creates an active location before E2; F1–F3 name the report controls and message locations; G6 remains optional and N/A is not counted as a pass.
- The start script no longer issues the token. The shared module derives the database name and folder paths from an eight-hex ID, compares database files against SQL Server before dropping, checks for reparse points before recursive deletion, and checks recorded process identities and port release.
- The owner token command uses the shared API settings and does not write the token to the session file. `SetupCommand.cs` writes the token and surrounding instructions to stdout; the token script captures that output in memory and displays it to the owner. This is acceptable only when the owner invokes it outside agent capture and logging.

The walkthrough still requires a separate owner Go after the revised guide and code are reviewed. `AlveraDev`, `Dev-Data`, the OneDrive checkpoint, and the 72 `Test-Data/` artifacts remain outside this work.
