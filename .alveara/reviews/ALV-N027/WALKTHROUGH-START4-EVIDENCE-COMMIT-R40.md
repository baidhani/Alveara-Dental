# ALV-N027 owner walkthrough start-attempt-4 evidence commit review R40

**Decision: APPROVE the local evidence-only commit of the exact 27 paths currently staged.** This approval does not cover guide edits, findings numbering, product changes, push or checkpoint. ALV-N027 remains open.

## Staged boundary verified

- The index holds 27 paths: exactly 16 files under `docs/design/evidence/ALV-N027_OWNER_WALKTHROUGH/start-attempt-4/`, ten R29–R38 review records under `.alveara/reviews/ALV-N027/`, and one `PROGRESS.md` modification. The unrelated execution-plan edit, ALV-N013 document and `Test-Data/` remain outside the index. R39 itself is not staged, as proposed.
- The staged `ATTEMPT_NOTE.md` SHA-256 is `4d9f8d1aae144f030a68bd4ecae7b419cdd69dcd044a73c2a76ff61f322c077c`, equal to the reviewed working copy. All 15 table rows were independently checked against each working-copy source and staged blob: source hash, stored-blob hash, CRLF-pair count, bare-CR count and LF normalization all match. Nine files have CRLF pairs; none has a bare CR.
- All ten staged R29–R38 review records are byte-identical to their immutable originals. No other R29 record is included.
- The staged `PROGRESS.md` SHA-256 is `add41d19d81179317e5e5ee59c37fe4066477759b7375b11c0ade6be61d0ce06`, equal to its working copy. Its new entry is tagged `Session: CC-20261123-q4vn`. It says D1, D2 and G1 could not be completed as written in the first pass and their intended behavior was not tested then; R1–R4 and G1–G5 are owner-reported passes, G6 is N/A, and the recheck sheet is an agent transcription. It keeps guide corrections and findings numbering separate.
- The note preserves the observed real API exit 75 and Normal-mode restart, the original nine-point owner message and separate transcribed rechecks, and the clean stop without merging their evidence types. It does not assign a cause to the Staff-row divider observation.

Commit exactly the staged 27 paths, then verify the committed path set, all 15 evidence blob hashes, ten review hashes, the note hash and `PROGRESS.md` hash against the staged values. Confirm the three excluded entries remain uncommitted. Do not stage the guide or findings in this commit.
