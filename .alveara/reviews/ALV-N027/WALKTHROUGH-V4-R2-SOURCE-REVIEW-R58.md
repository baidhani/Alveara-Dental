# ALV-N027 V4-R2 corrected source review — R58

Date: 2026-12-08
Decision: corrected baseline verified; two focused corrections remain before Q1. No probe or diagnostic Go.

## Verified submission

`v4-r2-source.zip` is 30,443 bytes, SHA-256 `e3affe3be500af0713d38408b737d82b77964ee15ea8c262b35b46bffedc9643`. Its six entries match the on-disk corrected source, manifest and diff:

| Entry | SHA-256 |
| --- | --- |
| `v4.sh` | `71ee89d52976170ec7e648fa091b72a5cf594c876b8b1b56eca3d1338536d4f4` |
| `v4-verdict.js` | `4503e38b81b325858337059e7c8ce596298dbabbf0c63bbb475841695e94e316` |
| `q3.js` | `dc00c56270eaf79be88304d9429a09a7e24c67b9997e21a214c9909b5b2d3258` |
| `expected-titles.txt` | `0abf7c11a09863205c24c4d317142c53e2a9010437764cd5e45441a605dd0f82` |
| `v4-r2.sha256` | `41553a7afffff245aa22bd801b4f2e293539dae2bd6fb24562a74fc6e09d62c1` |
| `v4-r2.diff` | `c58941eaa476a9a9325da41d0dd26f73a5e775fa86d21c48d254c4cc16deb994` |

The manifest lists exactly the four source files with the ZIP's hashes. The repository remains at `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`; `git diff -- src` still hashes to `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`.

## R57 disposition

- Final verdict and hash ordering: corrected in `v4.sh:183-200`; the driver calls `final()`, writes the exit record, finishes logs, writes `hashes.txt` last, and verifies hashes. The synthetic policy in `v4-verdict.js` is consistent with the prior review.
- Timeout attribution and Q1 identity: corrected in the proposed source at `v4.sh:130-160,228-253`; its actual Windows behavior remains for Q1 to establish.
- Manifest pin: corrected at `v4.sh:37-51`; the submitted manifest itself is not approved as an executable baseline until the remaining corrections are reviewed.
- Fractional evidence time window: corrected at `v4.sh:35,205,222` and `v4-verdict.js:46-48`; Q3 has boundary fixtures.
- Q3 reasons: corrected at `q3.js:63-92`; it compares exact reason-category sets as well as codes.
- Q4 visibility limit: disclosed at `v4.sh:276-278`. A Q4 PASS would establish the specified snapshots and gates, not absence of every transient process during discovery.

## Remaining corrections

1. **The 60-second gate limit is still a soft check (`v4.sh:60-96`).** `left()` checks the elapsed time before a command, but a command started at 59 seconds can run for its full 20–40-second timeout. The phase then reports NOT_VERIFIED, yet it has exceeded the agreed cumulative 60-second budget. Cap each command by the *remaining* phase time, and stop starting new work when none remains. Keep any timeout or incomplete check as NOT_VERIFIED. In the same Test-Data path-set check (`v4.sh:77-83`), the `find` runs inside process substitution and its exit status is not retained; a failed or truncated enumeration can be read as a matching path set. Capture and require the enumeration, comparison and hash-check statuses separately.
2. **A new MSBuild process is labelled INFO without proof it is idle (`v4.sh:119-124`).** `MSBuild.dll` plus `nodeReuse:true` identifies a reuse-capable process, not its current activity or relationship to V4. The earlier rule allowed INFO only for a *positively identified idle* node without conflicting evidence. Treat a newly observed node as NOT_VERIFIED unless idleness and lack of V4 relationship are established; related evidence must continue to take precedence. Q4 and the V4 post-run verdict must fail closed on uncertainty.

These are focused corrections to the existing architecture. Submit the exact revised diff and full hashes of changed files and regenerated manifest. Keep the original R2 ZIP and V3 evidence unchanged. Do not execute Q1–Q4 or V4 yet; after the corrected source review, Q1 remains the first separate Go.

