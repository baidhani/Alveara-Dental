# ALV-N027 — Q5 result and R11 draft Go (R88)

Date: 2026-12-08

## Q5 decision

**Q5 passed for the observed incremental build.** The R10 driver exited 0 after 11 seconds; `q5-results.txt` says Q5 PASS. Baseline inventory, before gate, build exit, after gate and process classification all passed. The build exited 0 in 3 seconds, reported 0 warnings and 0 errors, and its timeout log is empty. The gates report the pinned HEAD, 15-entry tree, application diff, runner, ledger and matrix configuration, database residue `1 0 0`, and free ports before and after. No process or database cleanup was performed.

I independently rehashed all 12 files in `v4-probes/Q5` against `v4-probes-Q5.hashes.txt` (SHA-256 `30800849e4dacbe8969860aec60d2735d3a47fb553e0096e21a5a0ab9b6ecf51`): 12 matched, 0 mismatched. The saved driver exit record and `q5-results.txt` agree. The before and after process inventories have the same SHA-256 `396ad1ab4f30f5f00401322d072057e5a917c183f9d997abb65ca3c6002ab453`; `procs-new.txt` reports classification 0.

**Limit of this pass:** seven `dotnet.exe` processes running `MSBuild.dll /nodeReuse:true` were already present about 43 seconds before Q5. Their origin is unknown; their recorded identities were unchanged across Q5. The build log shows a short 2.40-second build and does not establish that compilation occurred. Q5 therefore demonstrates that this invocation left no *newly observed* MSBuild or compiler-server process in this environment. It does not prove what a build that compiles would leave behind, nor that the pre-existing nodes were idle or unrelated to all other work. Process inventories are snapshots, not containment.

## Baseline policy for the next V4 proposal

Do not stop or delete the pre-existing nodes. In a V4 run, keep a pre-run inventory with PID and creation time. A process present before the run with the same identity after the run is baseline, not newly attributed residue; disclose it, including unknown provenance. A new MSBuild or compiler-server process, a changed identity, an unavailable inventory or missing required metadata must prevent a clean boundary verdict under the existing classification policy. Do not label baseline nodes as positively idle, proven unrelated, or evidence that `-nr:false` prevents all reuse. The post-run verdict must still report any new or uncertain process, and V4 must not claim process containment.

## R11 source draft Go

**GO to draft R11 source and a new independent manifest only.** In the `run)` path, if `procs-before.txt` is unusable (`pb != 0`), set `pre.status` to NOT_VERIFIED with the saved inventory status and prevent discovery and X. Continue the existing bounded after gate, after inventory, process classification, verdict and final evidence path. A failed baseline inventory must never produce an overall PASS. Preserve the ordinary path when the inventory is usable. Keep the R10 ledger, runner, application diff, HEAD and 15-entry tree pins; keep `v4-test5-r7` as the fresh output directory and preserve all prior evidence.

Submit the exact R10-to-R11 diff, all four source hashes, new manifest hash, source ZIP, non-executing syntax checks, and a static explanation of both `pb=0` and `pb!=0` paths. No probe, build, V4 run, application staging or commit, or BR-7 is authorized by this drafting Go. A V4 run still needs focused R11 source review and a separate Go; Q5 PASS does not supply either authorization.
