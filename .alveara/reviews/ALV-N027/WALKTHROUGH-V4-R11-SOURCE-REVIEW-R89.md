# ALV-N027 — V4 R11 source review (R89)

Date: 2026-12-08

## Decision

**R11 source approved for consideration of a separate V4 Go.** This review does not launch V4. The new `run)` guard prevents discovery and X when the baseline process inventory is unusable. Q5's build path, the common gate, test discovery, timeout, verdict and evidence rules are unchanged from the reviewed R10 source.

I reviewed the actual R10-to-R11 diff and source without executing them. I independently verified the R11 ZIP SHA-256 `b3b8cd4269c61e3162ed94419acaf228d13a7252dfe4f274fdf0c47553b468b7`, its four entries, the independent manifest SHA-256 `e9aa1a33c600523eb666b11f167ec6cd610764a02d714cfc3b76c714e8eecb6f`, and `v4.sh` SHA-256 `dbedd1c9b8ec765d6c07ff460bf302a6400b33da9784d615d88dda279fc147a1`. The R10-to-R11 diff SHA-256 is `e0b34a167457736e579995d33aaf8bb1f84548b75c728456751524ecc4b809f3`. The other three source files match R10. The reported non-executing Bash and Node syntax checks exited zero; `v4.sh` has no CR bytes. `v4-test5-r7` was absent at review time.

## Failure-path assessment

- With `pb=0`, the new block is skipped and the previous gate/discovery/X path remains. Pre-existing processes with unchanged PID and creation time are baseline evidence, not newly attributed residue; their origin or idleness is not inferred.
- With `pb!=0`, `pre.status` becomes NOT_VERIFIED unless the before gate already returned FAIL. That FAIL precedence is accepted: both values prevent discovery and X, and both lead the verdict to a pre-gate failure (exit 80 when finalization completes). The bounded after gate, after inventory, classification, verdict and hash path still run.
- If the failed before inventory is empty, `finish()` treats that required evidence file as incomplete and exits 78 after writing the verdict, `driver.exit.txt` and hash list. This is an acceptable disclosed **finalization failure**, not a V4 pass and not a reason to add an R12 edit solely to force exit 80. Report both the pre-gate failure and finalization failure if this occurs.

Q5 passed on R10 for an incremental build, with seven pre-existing MSBuild nodes and no newly observed process. R11 does not alter Q5's build or classification paths, so that probe need not be repeated for this source-only `run)` guard. The Q5 limitation remains: a compiling build's process behavior is unproven. The previous Q1–Q4 results remain records of their earlier source revisions; none proves the R11 full run.

## Next authorization boundary

A V4 run requires its own Go. Before any such Go, recheck the full R11 manifest and source hashes, HEAD, the 15-entry tree, `src` diff, runner, ledger, config and Playwright pins, database and ports, and the absence of `v4-test5-r7`. The run must remain a diagnostic, preserve all output and stop after reporting its result. A pass cannot substitute for BR-7 evidence or authorize an application commit. No V4 execution, BR-7, staging or commit is authorized here.
