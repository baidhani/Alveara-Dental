# ALV-N027 owner walkthrough path fix and stopped attempt commit review R21

**Decision: APPROVE the local 14-path commit after the one exact note correction below.** This review does not authorize another start, a setup token, push, or checkpoint. The first start remains a stopped, failed attempt.

## Verified

- The staged index contains exactly 14 proposed paths: two corrected scripts, seven files in `start-attempt-1/`, four immutable R17–R20 review copies, and `PROGRESS.md`. The execution-plan edit, ALV-N013 document, and `Test-Data/` are unstaged.
- The staged script blobs match R20: `OwnerWalkthroughSession.ps1` `a4a5955868da74afb836d5588389f581a2d4edae22afcc5b5eba4b49bc32788b`; `Start-OwnerWalkthrough.ps1` `02ecb77bbf7d28083872cf68e2e52b927ebc456ece84cc0886272716ce974e6a`.
- The staged R17–R20 review hashes equal their immutable sources. The staged `PROGRESS.md` is `f71d30e1c3fe0f73682c4344a46033e8ab2737c426c74bf5ffb37b9bd75ec87a` and correctly records the failed first attempt and the need for a new Go.
- All six evidence working copies are byte-identical to their saved scratchpad sources. `start.log`, `start.exit.txt`, and `check-pathinside.log` differ from their staged blobs only by CRLF-to-LF normalization; the other three equal their staged blobs byte-for-byte. The note retains source hashes. The failed attempt is accurately called executed and stopped, and corrects the implementation agent's initial wrong diagnosis.

## Required note correction

`ATTEMPT_NOTE.md`, under “The fix,” says the read-only `check-pathinside.ps1` “creates, reads and starts nothing.” The check script calls `[IO.File]::ReadAllText($src)` to extract `Test-PathInside` from the shared script. Replace that phrase with: **“It reads the shared script to extract only `Test-PathInside`; it creates no files, database, folders or processes.”** No other evidence content needs changing for this approval.

After that edit, restage the note, confirm the staged path set is still exactly the same 14 paths, and record the note's new staged SHA-256. Commit only those paths with the proposed message. Check all committed-blob hashes and exclusions after the commit. Preserve source logs and the line-ending disclosure. R21 itself is outside this 14-path proposal and can be carried in a later reviewed commit.

The next environment start needs a separate explicit Go after this corrected commit has been verified and the R18 prechecks are repeated.
