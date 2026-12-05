# ALV-N027 Slice 8 Step 4b restore completion review R07

Status: Restore accepted. APPROVED to write Step 4b print code and tests for review. No build or run authorized by this note.

## State checked

- All ten restored Step 4b working files have SHA-256 hashes exactly matching the inventory in implementation-plan revision 4. The three files with CRLF changes were restored to their original bytes.
- Git status shows the ten parked Step 4b paths and the same two unrelated files. The unrelated files retain their recorded hashes (`fb76a6a2…` and `ceec76fa…`).
- The stash list is empty. Step 4a remains committed at `4b25a92`; nothing was pushed.

## Step 4b code boundary

Complete the builders and their tests under implementation-plan revision 4 and Amendment 01/02: select print style from each document's recorded version; issue p3, treatment-plan-copy v3, clinical-record-copy v2 and financial version 5; preserve old-version reprints and the data-export package's ISO dates. Use the five new pinned template entries without changing an old template or its manifest hash. Cover all Appendix B printed date fields under MDY, YMD and DMY, old-version rendered text, issue/reprint version selection, and financial version-5 content and hash. Keep U-094 and U-095 outside this step.

Before any build or test run, show the exact changed-file list, the version-selection and date-input code, the template/manifest diff, and the planned focused run set with estimates and stop rules. If any necessary change exceeds the approved print scope, stop and seek review. Keep the two unrelated files out of every Step 4b commit.

This note does not authorize a build, test run, commit, push, or checkpoint.
