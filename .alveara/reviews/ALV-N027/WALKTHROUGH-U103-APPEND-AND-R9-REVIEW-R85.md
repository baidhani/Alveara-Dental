# ALV-N027 — U-103 append and R9 driver review (R85)

Date: 2026-12-08

## U-103 append

**Accepted as an unstaged ledger edit.** I independently verified that `docs/stabilization/UNASSIGNED_FINDINGS.md` now has SHA-256 `9dffef6ca84bd1e7814581cdd004276c669d1248c837ed9e975134c6d7cf8233`. Its first 106,918 bytes are byte-identical to the saved pre-append copy, and its remaining 1,689 bytes are byte-identical to the R83-approved U-103 row (SHA-256 `459ad1c4788ba35bd174c9eb711d2be4c1d0aa7115687ff65c657b2d55594864`). The earlier rows are unchanged. No staging or commit is approved here.

## R9 source

**R84 correction accepted statically.** In Q5, `Set-Location -LiteralPath '$API_DIR_WIN' -ErrorAction Stop` precedes `dotnet build`. A location failure is now terminating rather than the default nonterminating error. The specific exit code has not been demonstrated in this environment; Q5 must reject any nonzero build result. The R8-to-R9 diff changes only the header, source/manifest paths and that location command.

I independently verified the submitted R9 ZIP (SHA-256 `9adf0ded09c77ea6ffb24ccf8eb4e6a537ed0815d96c280eea896538625c9514`), its four source entries, the R9 manifest (SHA-256 `0bfa1fed2a66fde7a638f1d0dad23d8c2f8d80d7d56a06038257e4e204fd9b28`), and `v4.sh` (SHA-256 `12e72aca9a740ae21f5347436b0b853876df1cb0e75624cebfb6a8e3283dcee4`). The reported syntax parses are clean. No driver, probe or build was executed for this review.

## Tree-pin decision

**GO to draft R10 source and manifest only.** The approved U-103 append added ` M docs/stabilization/UNASSIGNED_FINDINGS.md`; a read-only `git status --short` shows 15 entries and HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`. R9 still expects 14, so Q5 must not run against it.

For R10, add that exact ledger status line to `ALLOWED` (15 entries), and pin the complete ledger SHA-256 `9dffef6ca84bd1e7814581cdd004276c669d1248c837ed9e975134c6d7cf8233` in the common integrity gate. Check it in the before, before-X and after gate phases. A mismatch must fail the gate; an unreadable or timed-out hash must be NOT_VERIFIED. Either outcome prevents a Q5 or V4 PASS, and a failed before gate prevents launch. Keep the current HEAD, application `src` diff, runner and matrix-config pins. The ledger is outside `src`, so it does not change the approved `src` diff hash.

Prepare a new immutable R10 source folder, four-file manifest, exact R9-to-R10 diff and full hashes. Non-executing syntax parsing and hashing are allowed. Preserve R7–R9 and all prior evidence. No Q5, Q1–Q4, V4, build, browser run, BR-7, staging or commit is authorized by this decision. Q5 will require focused source review and then a separate Go.
