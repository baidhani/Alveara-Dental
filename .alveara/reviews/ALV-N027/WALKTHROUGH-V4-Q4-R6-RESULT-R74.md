# ALV-N027 — V4 Q4-r6 result review (R74)

Date: 2026-12-08

## Decision

**Q4-r6 passed and is closed.** The R6 inventory self-filter worked in this discovery run. This proves the reviewed discovery and boundary path for the observed state, subject to the explicit snapshot visibility limit. It is not a V4 matrix result or BR-7 evidence.

## Evidence independently checked

All 13 reported Q4-r6 evidence files and driver records match their supplied SHA-256 hashes. `q4-results.txt` says before gate PASS, discovery PASS, after gate PASS, process classification rc 0 and Q4 PASS. The driver exit record says exit 0 after six seconds.

`list.log` contains exactly the ten titles in the pinned `expected-titles.txt`, all under `[chromium] › slice2-matrix-real-backend.spec.ts`, followed by `Total: 10 tests in 1 file` and exit 0. Both gate files show 13 passing checks. Both inventory statuses say exit 0, six lines and zero malformed lines. The before and after inventories are byte-identical; `procs-new.txt` contains only `classification rc=0`. The discovery output folder has zero entries. Unlike the failed first Q4, neither inventory includes its own PowerShell query process.

The process inventories are snapshots; they do not establish that no short-lived process existed between them. The gates and snapshots observed no leftover service, database, browser or Vite activity. The failed first Q4 and its evidence remain separate. No probe was run in this review.

At review time, the R6 source and manifest hashes still match R72, the `v4-test5` output folder is absent, repository HEAD is `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b` and raw `git diff -- src` SHA-256 is `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`.
