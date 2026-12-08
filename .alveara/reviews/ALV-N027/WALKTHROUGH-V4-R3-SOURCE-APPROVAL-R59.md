# ALV-N027 V4-R3 source review — R59

Date: 2026-12-08
Decision: approve the R3 source baseline and pinned manifest for the probe sequence. Q1 still requires its own Go; no probe or diagnostic execution is authorized by this review.

## Independently verified

- ZIP `v4-r3-source.zip`: 21,949 bytes, SHA-256 `681086374c84afd5956b73b5c4c59c0e3176262adb5277c1cd286c278c75cf24`.
- ZIP entries and on-disk `v4-plan-r3/` files match: `v4.sh` `489cc68d500f0cac48901607e48c2b1b42dd894803b86ae4abccf82c57486085`; `v4-verdict.js` `4503e38b81b325858337059e7c8ce596298dbabbf0c63bbb475841695e94e316`; `q3.js` `dc00c56270eaf79be88304d9429a09a7e24c67b9997e21a214c9909b5b2d3258`; `expected-titles.txt` `0abf7c11a09863205c24c4d317142c53e2a9010437764cd5e45441a605dd0f82`.
- The independent `v4-r3.sha256` manifest lists exactly those four hashes and is approved at SHA-256 `59b67390cfc71d54fc3141fe24db5d3e2e2cea22de79aebc45be3e7c90531554`. The R2-to-R3 diff hashes to `ba32ef4948a82ee3ea650c9515f37a79e5a5324359aee7587a6fd7ae5442950b`.
- Bash syntax parse of R3 `v4.sh` returned 0. This was a parse only; no probe function or diagnostic was invoked.
- Repository HEAD remains `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b` with the expected 13 entries. No Q1 or V4 run folder exists.

## R58 corrections

1. `gate()` now checks remaining phase time before each step and bounds each external command by the smaller of its command cap and remaining phase time. A timed-out or omitted check becomes NOT_VERIFIED; it cannot satisfy a gate. The Test-Data hash, listed paths, disk enumeration and comparison each have retained exit statuses. A mismatch is FAIL; an incomplete check is NOT_VERIFIED.
2. `classify_new()` no longer emits INFO for a new MSBuild process. V4-related evidence is tested first; a new `MSBuild.dll` process without proven relation or idleness is NOT_VERIFIED, which blocks Q4 and the V4 post-run boundary verdict.

The phase clock uses Bash whole-second `SECONDS`, so a command started in the last second may finish just beyond the nominal 60-second boundary. The gate records an overrun as NOT_VERIFIED and cannot pass it. This is a bounded timing precision limit, not evidence of a run. The timeout mechanism, process identity and sentinel protection still require Q1 observation.

## Next boundary

Q1 is the first probe and must have a separate Go quoting the full approved manifest hash. The proposed Q1 output folder must be fresh. Q1 must report the actual timeout status, child PID and start time, child termination, sentinel PID and start time before and after, plain exit-137 distinction, post-run gates, exit code and evidence hashes. If timeout attribution or process identity is ambiguous, stop and report; do not intervene manually or proceed to Q2. Q2–Q4, V4, any application commit and BR-7 remain held.

