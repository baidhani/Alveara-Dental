# ALV-N027 owner walkthrough attempt-2 evidence commit review R24

**Decision: APPROVE the local 20-path attempt-2 evidence and correction commit after the two note corrections below.** No third environment start, token issuance, push, or checkpoint is authorized by this review.

## Verified

- The staged index contains exactly 20 paths: the 16-file `start-attempt-2/` folder, immutable R21–R23 review copies, and one appended `PROGRESS.md` correction entry. No product or walkthrough script changed. The execution-plan edit, ALV-N013 document, and `Test-Data/` are not staged.
- All 15 copied evidence inputs are byte-identical to their saved `walk-start2/` sources. The staged blobs that differ do so only by CRLF-to-LF normalization; the others are exact. The staged review records equal the reviewer originals. Staged `PROGRESS.md` SHA-256 is `fb9edc44ab4099e16926185d676cae75c4608b5113e03e5d132d53b999554ea3`.
- `exitprobe-7.log` shows the child received literal `exit $LASTEXITCODE` and the wrapper returned 7; `exitprobe-0.log` shows 0; the double-quoted negative control shows the outer shell substituted `exit 0` and the wrapper incorrectly returned 0 after a probe exit of 7. The exact proposed single-quoted `-Command` wrapper is recorded in the note. These are scratchpad probes, not a product start.
- The note correctly keeps attempt 2 stopped, says the script body did not run, supersedes the cause statement in the committed attempt-1 note without editing it, and keeps the independently found `-like` defect and R20 fix separate. The appended `PROGRESS.md` entry likewise corrects the earlier cause without rewriting that entry.

## Required note corrections

1. The note associates P1–P5 with the valid `[bracket]` folder. The saved launch log shows **P4–P5** used that folder; P1–P3 were other successful controls. Change that parenthetical to P4–P5.
2. The note abbreviates all three exit-probe source SHA-256 values and says their full hashes are “in the commit record,” which does not yet exist as a repository file. Put the **full source hash and staged-blob hash** of each exit-probe log in the note. For durable provenance, add a staged-blob SHA-256 column for the other copied evidence files as well; the note itself is recorded separately by its post-commit blob hash. Keep the existing source hashes and the CRLF normalization disclosure.

Restage only `ATTEMPT_NOTE.md`, verify the path set remains the same 20 paths, and record its new staged hash. Commit those paths with the proposed message. After the commit, verify all blob hashes and the three excluded working-tree entries. R24 can be carried in a later reviewed commit.

The first two failed attempts remain separate immutable records. A third start requires a fresh explicit Go after this commit is checked and the full prechecks are repeated. The owner token script remains owner-only.
