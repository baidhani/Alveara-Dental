# ALV-N027 U-097–U-099 V3 revision 4 review — R53

Date: 2026-12-07
Decision: revised-spec lint approved; exit-code probes and V3 held.

## Material reviewed

- Working-tree revision-4 diff: SHA-256 `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`.
- `v3.sh`: SHA-256 `042dfd65778b4c37f3bb3b6ca099309f397bf47d2a454d5008253baef1ef04bc`.
- `v3-test5-run.ps1`: SHA-256 `9699e7540830fb98ca3036225c10d97b2311182aa33c97c75637b5e7f13cb757`.
- The saved revision-3 spec lint log reports exit 0, with no warnings or errors. It predates the revision-4 assertion.
- Repository HEAD is `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`; `git status --short` lists the 13 expected entries.

## Review

The revision-4 assertion records rendered owner-note line counts and requires wrapping in at least one narrow viewport. The driver now treats the before and after boundary checks, runner status, exact `1 passed` summary and temporary-config removal as gates. The revised spec needs a new lint check because it changed after the recorded pass.

The proposed exit-code probe does not test the wrapper tail. In `v3-test5-run.ps1`, probe mode builds `& { exit N }; exit $LASTEXITCODE`. PowerShell's `exit N` ends the child PowerShell process before `exit $LASTEXITCODE` can execute. A harmless direct check of `& { exit 7 }; Write-Output AFTER; exit 0` returned 7 and did not print `AFTER`. Thus an agreeing 7/0 probe could leave the actual `$LASTEXITCODE` forwarding untested.

## Decision and next action

1. Approved once: `npx oxlint e2e/slice2-matrix-real-backend.spec.ts` on the revision-4 working copy. Save its full output and exit code. Stop on failure.
2. Revise probe mode to run a command that **returns** with a native-process exit code, then execute the same final `exit $LASTEXITCODE` as normal mode. For example, use `cmd.exe /c exit /b N` as the child action. Show the exact revised helper and driver diff and hashes before running either probe.
3. The exit-7 and exit-0 probes are held pending that review. The diagnostic browser run V3 remains held pending successful, separately reviewed probes. No commit, BR-7 rerun or product change is approved by this review.

