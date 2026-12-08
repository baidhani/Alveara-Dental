# ALV-N027 owner walkthrough start-attempt-4 commit verification and next review R41

**Decision: ACCEPT the local evidence commit `367e83bd5628978215f5b3462616868e71262022` as matching R40.** Proceed to prepare an uncommitted guide correction draft for D1, D2 and G1. Findings are a separate later review. No push, checkpoint, package closure or product edit is authorized by this record.

## Commit verified

- `367e83b` contains exactly 27 paths: 16 start-attempt-4 evidence files, ten R29–R38 review records, and `PROGRESS.md`. No guide, findings, product or unrelated path was included. Local main is nine commits ahead of `origin/main`.
- The committed `ATTEMPT_NOTE.md` SHA-256 is `4d9f8d1aae144f030a68bd4ecae7b419cdd69dcd044a73c2a76ff61f322c077c`; all 15 evidence rows match both their source-file and committed-blob hashes and CRLF counts. The committed `PROGRESS.md` SHA-256 is `add41d19d81179317e5e5ee59c37fe4066477759b7375b11c0ade6be61d0ce06`.
- All ten committed R29–R38 review records are byte-identical to their immutable originals. The working tree still shows only the execution-plan edit, untracked `Test-Data/` and ALV-N013 document.

## Next review boundary

1. Draft the guide corrections with an exact diff, without staging or committing. **D1:** provide an eligible ordinary colleague before asking the owner to send a message; the Deployment Administrator is excluded by design. **D2:** create the task on Ann's patient Follow-ups tab, explicitly select the signed-in Practice Owner as Responsible person, then verify it in My follow-ups. **G1:** save practice information before looking for Date format; then proceed with G1–G5. Keep G6 N/A unless a PDF is actually opened. Preserve the 30 step IDs and observation-sheet mapping, and explain any precondition moved to a different step.
2. Separately draft the findings inventory. Distinguish product presentation issues (editable selects using the affected class, billing wording, Staff-row divider with cause unknown) from the owner's layout and menu enhancement requests. Combine the two menu observations (#5/#8) as one design issue. Keep the Deployment Administrator messaging and pre-configuration Date format behavior as design questions, not newly proven defects. The first-pass D1, D2 and G1 guide errors belong in the evidence and guide correction, not as product failures. Show the exact proposed U-entries and verify unused numbers before editing the findings table.

BR-7 and the owner walkthrough evidence are recorded, but ALV-N027 remains open. The package-level handoff, status and ZIP, deferred-regression record, remaining findings decisions and final owner review are separate work.
