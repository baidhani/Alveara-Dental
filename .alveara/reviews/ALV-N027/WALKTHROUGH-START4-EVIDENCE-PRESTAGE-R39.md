# ALV-N027 owner walkthrough start-attempt-4 evidence pre-stage review R39

**Decision: ACCEPT the 27-path proposal for staging after one `PROGRESS.md` wording correction; HOLD the commit until the final staged index and hashes are reviewed.** This review does not authorize guide edits, findings numbering, product changes, push or checkpoint.

## Files reviewed

- `start-attempt-4/` contains exactly 16 files: `ATTEMPT_NOTE.md` plus 15 copied records. The note's working-copy SHA-256 is `4d9f8d1aae144f030a68bd4ecae7b419cdd69dcd044a73c2a76ff61f322c077c`.
- All 15 copied files are byte-identical to their named scratchpad sources under `walk-start4/` and `walk-stop2/`. All 15 table rows were independently checked: source SHA-256, CRLF-pair count, bare-CR count and the predicted LF-normalized stored-blob SHA-256 match the file bytes. Nine files contain CRLF pairs; none has a bare CR. Verify these predictions against the real staged blobs before committing.
- The ten proposed R29–R38 review records in `.alveara/reviews/ALV-N027/` are byte-identical to the immutable originals. They are distinct from the earlier slice-8 closure R29 already in the repository.
- The note distinguishes the original nine-point owner chat message from the agent-prepared transcription of the later rechecks. It keeps G6 N/A, identifies observed API exit 75 and Normal-mode restart from the log/status record, and leaves guide corrections and findings numbering undecided. The Staff-row divider is recorded as an observation with no assigned cause.
- Current Git status shows the evidence folder and ten review records untracked, `PROGRESS.md` unchanged, and the three expected unrelated entries. No path is staged.

## Correction before staging

The proposed `PROGRESS.md` line says “D1, D2 and G1 failed in the first pass because of guide errors.” This can be read as a product-behavior failure. State instead that **the first-pass steps could not be completed as written and their intended product behavior was not tested then**; the owner later reported the focused rechecks passing. Also say explicitly that R1–R4 and G1–G5 are owner-reported passes, G6 is N/A, and the R1–R5 sheet is an agent transcription rather than a line-by-line owner-completed form.

After that wording correction, stage only the 16 evidence files, the ten R29–R38 records, and `PROGRESS.md` with one session-tagged entry: **27 paths exactly**. Show the exact staged paths, the final `PROGRESS.md` addition and SHA-256, the staged evidence-note hash, and a check of all 15 staged blob hashes against the table. Stop on any mismatch or unrelated path. A commit needs a separate review.
