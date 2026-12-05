# ALV-N027 slice 8 print amendment 02 — review R02

- Date: 2026-12-05
- Drafts reviewed: amendment 02 revision 2 (`0a42ae7477a913efe14a27242dda722a95adc787b5df2095f135aa10ec200b9f`) and implementation plan revision 4 (`97d4f6a2900f553cf40c0feffcf45acec73d13e672622bc218388f86cd453577`)
- Decision: **Amendment 02 approved. Plan revision 4 needs one worktree-boundary correction before approval. Step 4a code and runs remain on hold.**

The revised A6 resolves R01's impossible sequence. Clone A keeps only old and legacy-variant rows for Up → Down → Up. Clone B inserts new-version rows and proves the 51316 Down refusal. Clone C tests the injected-fault rollback. The new predicates retain the old predicate verbatim and allow only the exact new code in the second branch. The single additional migration is limited to three issue-version CHECKs; financial version 5 still requires no database migration. The reviewed migration sources contain no 51316 use yet.

The plan's Step 4a says it gets its own commit and the tree rule permits only the step's own files. The working tree already has partial Step 4b work: `PrintDates.cs`, five new template folders, manifest and project-file additions, and prescription builder/version edits. The plan must say how these exact changes are preserved and isolated before Step 4a coding, tests and commit. Require an explicit file inventory and hashes before parking them, a checked 4a-only working tree (plus the two long-standing unrelated files), and a way to restore the partial 4b work after 4a is accepted. Do not accidentally stage, stash, reset or alter the two unrelated files. The p3 issue-version constant must not be active in a 4a-only test tree before the migration is accepted.

In the 4a code review, show the clone fixture's cleanup path, including failure during setup; do not rely on an untested assumption that xUnit disposal always runs after partial construction. Check residue before and after the test set. Keep the diagnostic installed-definition capture and its review before pinning. No Step 4a build, run, commit, push or checkpoint is approved by this review.
