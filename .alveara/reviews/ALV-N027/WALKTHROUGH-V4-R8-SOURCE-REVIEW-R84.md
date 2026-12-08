# ALV-N027 — V4 R8 source review (R84)

Date: 2026-12-08

## Decision

**One focused correction required; Q5 and V4 remain blocked.** R8 fixes the missing `start.epoch` command and does not launch Q5's build when the baseline inventory fails. The build working directory is now named correctly, but failure to enter it is not a hard stop.

I independently verified `v4-r8-source.zip` at SHA-256 `e9cc3217e016407166679cf1ed075d7ac3dc85dbd7aaf37e4c3399ac43bdcf1c`. Its four source entries match the on-disk files and `v4-r8.sha256` (SHA-256 `04127fa82a198f2c50c1875e8eb27aeee01c48aa01ec99afd6ca4fcb2bb1cce0`). The changed `v4.sh` is SHA-256 `0fccb28e8bdc2fa91e210ce696b74aaf144c948f3cd3bb5ab7148dec1e7df680`; R7-to-R8 diff SHA-256 is `d50fe17c7aa47b5572f3065640bb11b0d963286c85fdb5658953380935a95e71`. The reported `bash -n` and two `node --check` parses exited zero. I did not execute a script, probe or build.

## Required correction

At `v4.sh` around line 320, Q5 forms a PowerShell command beginning `Set-Location -LiteralPath '$API_DIR_WIN'; & dotnet build ...`. With PowerShell's default nonterminating error behavior, a failed `Set-Location` can leave the command running and let the absolute-project build succeed from the wrong working directory. Make location failure terminate before `dotnet build`, for example by adding `-ErrorAction Stop` to `Set-Location`. Keep the literal-path handling, the absolute host project, the build flags, the 300-second bound and the current evidence paths. A failed location change must produce a nonzero build result and a Q5 failure, never PASS.

Prepare a new immutable source folder, manifest and exact R8-to-new-revision diff with full hashes and a non-executing syntax parse. Show statically how the location-failure path prevents the build. Preserve R7, R8 and all previous evidence. No Q5, Q1–Q4, V4, build, BR-7, application staging or commit is authorized here. Q5 will require a separate Go after source review.

The U-103 row decision is separate in R83.
