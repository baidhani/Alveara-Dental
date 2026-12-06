# ALV-N027 BR-7 results review R10

**Decision:** BR-7's one-attempt run satisfies the frozen manifest's recorded result rules. Prepare a separate evidence record and local commit proposal for review. This does not authorize that commit, a retry, push, checkpoint, owner walkthrough, or ALV-N027 closure.

**Tree and manifest:** frozen HEAD `eb7439ae9a68f6ede1bbffc7ed0db3f5e43075e0`; manifest revision 2 SHA-256 `015ed04f3b94d36689ab1edd861399b3dfb1797ee1340c975a959031c941155c`.

**Verified from saved output** in the external `br7-run` folder: B exited 0 in 13 s; M exited 0 in 28 s with 191 passed, 33 skipped, and an empty skip-identity diff; X exited 0 in 160 s with 10 passed and the final log line `exit code: 0`. `br7.progress` records P1–P8, the boundary checks, port 5173 free before X, and total 207 s. The progress record's boundary checks are agent-run checks; the post-run Git status independently still lists only the two unrelated paths and `Test-Data/`, and HEAD remains the frozen commit. The `Test-Data/` inventory was independently rehashed: 72 listed files, 72 actual files, no hash mismatches or extra paths.

**Matrix JSON checked directly:** all six `05-configuration/<vp>/<theme>/form-top-px` measurements exist and equal 59, within the declared viewport heights; all six `05-configuration-add-location/<vp>/<theme>` axe entries exist with `blocking = 0`; all 84 axe entries have `blocking = 0`; there is no skipped-branch key. The matrix folder contains 84 PNG screenshots plus the JSON. The saved B, M, X and P8 log hashes and JSON hash match the agent's reported prefixes.

**Evidence proposal:** preserve the full unedited logs, empty skip diff, matrix JSON, progress record, and the exact runner script used, if available. Record source and committed-blob hashes, the six F-020 values and six axe keys, 84 screenshot count and external location, boundary-check provenance, and any observed warnings without treating them as new failures. Keep the screenshots external under the frozen manifest unless the owner separately chooses to archive them. Scan proposed evidence for sensitive data before committing. Keep the deferred OneDrive sync and 72 `Test-Data/` artifacts untouched.

BR-7 is a frontend breadth result on this frozen tree. ALV-N027 still requires its distinct owner walkthrough, final package review, and package handoff/closure work.
