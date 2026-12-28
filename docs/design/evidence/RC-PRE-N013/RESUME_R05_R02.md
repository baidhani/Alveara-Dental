Written for: the independent reviewer of RC-PRE-N013 (and the owner), who has read RESUME_R05_R01.md.

# RC-PRE-N013 R05 resume: final evidence manifest (R02) — VERIFIED EVIDENCE FOR REVIEW

Session CC-20261219-usk5, 2026-12-22. This is not a window verdict, a stage verdict or a release verdict. **The official R05 Window 2 verdict
(`20261222-105620-w2-a4e74819`) is still FAIL, stopped at W41**, unchanged. No product test, walkthrough, rehearsal, chain, window or closing check was
executed for this record. The only things run were evidence evaluation (frozen R05 and R04 `Evaluate-Stage2.mjs` over saved logs and reports, output to private
`work\`), the resume verifier, its synthetic self-test, and scratch controls on byte copies.

## Final manifest

| Item | Value |
|---|---|
| Path (private) | `<private-evidence-root>\RC-PRE-N013\r05-resume\manifest-final-R01.json` |
| SHA-256 | `83a8608fe8e866516ac5223624e8596a495f7710c53130218a47ac9795340896` |
| Config (private, new) | `resume-config-final.json` = R01 config + a `resume` section |
| Label in file | VERIFIED EVIDENCE FOR REVIEW; official R05 window 2 verdict stays FAIL at W41 |
| Verify | `verify --require-complete` against the original evidence: PASS, 135 covered, 0 owed |
| Preserved | `manifest-R01.json` (sha `8bd9f607…6ec905`, 131/4) still verifies PASS with the R01 config; `resume-config.json` unchanged |

Coverage: 135 planned, each `(window, step id)` exactly once (checked when built and again on verify).

| Evidence source | Run | Steps | Status |
|---|---|---|---|
| R04 official Window 1 (approved carry-forward) | `20261221-225159-w1-fdc1f361` | 34 | REUSE (carried) |
| R05 official Window 2 | `20261222-105620-w2-a4e74819` | 73 | REUSE (official) |
| R05 diagnostics | `20261222-121452-diag-w2-e9c6096b` | 24 (W42–W63, G, X) | REUSE (diagnostic) |
| R05 resume run, label `RESUME-not-a-window/1` | `20261222-145358-resume-w2-d7f1f775` | 4 (W41, build-identity-end, L2-end, S2) | FRESH |
| **Total** | | **135** = 131 reused + 4 fresh, 0 owed | |

Plan pins verified: original `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685`, R05 Window 2 `d164c0c30a7a774a6f9c42f8bf7f25bab9b37c8e3936785e6c5a81a8f371eb4b`.
R04 worktree at `77a17a55…` and R05 at `bd413ad5…` are both clean. The carry-forward check passes through the frozen R05 evaluator. 1,529 step-evidence files are hashed, plus 20 folder pins and the supporting records.

## The four fresh verdicts (re-evaluated by the frozen R05 evaluator)

| Step | Run window (UTC) | Frozen evaluator now | Bindings verified |
|---|---|---|---|
| W41 | 20:53:59.28–20:54:53.69 (54.4 s) | PASS: exit 0; Playwright 10 tests, 10 passed (expected 10); log content as required | command record equals the frozen R05 command expanded with the resume folder and the genuine W1 folder; wrapper runs that command; no `trace`/`ALV_DIAG` anywhere; Playwright argv equals the official W41 report's (no `--trace`, no `--output`); Playwright 1.63.0, project `chromium`, 30,000 ms timeout, all equal to the official report; stats 10/0/0/0; recorded cap 10 min = plan; `-SkipBuild` and client identity = the resume run's `build-identity.json`, whose parts equal W1's; started after build-identity ended; expectation W41 = committed blob |
| build-identity-end | 20:54:53.78–20:54:53.93 | PASS: exit 0; log content as required | started after the W41 PASS ended; `build-identity-end.json` parts equal both the genuine W1 `build-identity.json` and this run's start identity; candidate R05 |
| L2-end | 20:54:54.03–20:54:54.65 | PASS: leak-window before 33 db/9 files, after 33 db/9 files; leak-baseline (genuine W1 `leak-start.json`) before 33/9, after 33/9 | started after W41; compares with the run's own fresh `leak-start.json` (supporting input below) and W1's baseline |
| S2 | 20:54:54.74–20:54:54.86 | PASS: exit 0; log content as required | started after W41; `secret-scan.json` folder = the resume run folder, 35 scanned, 0 hits, 0 unscanned. 33 files existed before S2 started (listed in the manifest); the other 2 are S2's own log and command record, written as it started |

History kept on W41 in the manifest: official FAIL (`…105620-w2…`), traced diagnostic PASS (`…121452-diag…`, never qualifies: its step definition differs), fresh PASS (`…145358-resume…`, used). The closing steps also show the diagnostic PASS in their history; under rule R9 the fresh run takes precedence for closing steps.

Resume record verified: schema `RESUME-not-a-window/1`, window 2, candidate R05, plan path and sha as above, not a dry run. `firstWindowFolder` and `leakBaseline` name the genuine W1 run, as that run records its own folder. Folder name = run. Records are exactly the plan-ordered `[L2-start, build-identity, W41, build-identity-end, L2-end, S2]`, each starting after the previous ended. All exit 0, not incomplete. No `window-verdict.json`. Summary says not dry run, no failures. `cleanup\` and `failure-artifacts\` are empty.

## Supporting records (inputs only; they cover no plan step)

| Record | Frozen evaluator | Hashed |
|---|---|---|
| `2:L2-start` | PASS: leak-baseline before 33 db/9 files, after 33/9 | 4 files |
| `2:build-identity` | PASS: exit 0; compared with the genuine W1 `build-identity.json`; parts equal W1's | 3 files |

They are hashed in `inputs.resume.support` and rechecked on verify. Missing or failing support is fatal.

## Tooling diff (resume worktree `<r05-resume-worktree>`, unstaged, uncommitted)

4 files, +643 lines vs R05. Private copy `r05-resume\proposed-resume-final.diff`, sha `0da37e9800ad007d7085d5ebe3b3404292c55290d0221bd9d59dcd236e236afe`.
R01 was +485. The additions since R01:

- `resumeStage2.mjs` (159 lines):
  - rule R9: a fresh source. It is the only source that can clear an official failure, it is preferred to a diagnostic one for closing steps, and its status is FRESH with history kept;
  - rule R10: `coverage()`, which requires each step exactly once.
- `Plan-Stage2Resume.mjs` (308 lines):
  - loads the resume run as its own source;
  - checks the record, order, timing and summary;
  - adds per-step bindings: W41 has no trace, and its arguments, timeout and version equal the official run; closing steps started after W41; build and secret-scan scope;
  - adds the supporting-input checks;
  - adds the coverage check (both when built and on verify), a count comparison, `--require-complete`, the label and the resume pins.
- `selftest/resume.test.mjs`: 5 new synthetic tests.
- `UNASSIGNED_FINDINGS.md`: the U-150 row from R01, unchanged.

The official driver, the evaluator, the plans, the pins and the expectations are untouched.

One fix during this work, disclosed: the source-reference check first compared the resume record with the *configured* Window 1 folder, which only matches when the originals are configured. I changed it to compare with the genuine Window 1 run's recorded folder, the same reference its commands are expanded with. Rebuilding after the change gave byte-identical output.

## Controls

- Synthetic self-test: **38/38 PASS** (33 from R01 + 5 new: fresh clears an official FAIL with history; closing steps prefer fresh; a failing fresh W41 stays owed and the diagnostic never stands in; a failed binding is owed; coverage finds duplicate, missing and unplanned steps).
- Scratch controls on byte copies of the resume run (`controls-final.mjs`, log `controls-final.log`, result `controls-final-result.json`): **16/16 behaved as required**. Each was restored afterwards with robocopy, and the copy is identical to the original (38 files, 0 differences).

| Control | Rejection |
|---|---|
| positive (pristine copies) | 135: 131 + 4 fresh, 0 owed; verify PASS |
| missing W41 report | W41 OWED (evaluator FAIL, no stats/argv) |
| altered W41 report, result unchanged | verify MISMATCH `W41: altered …reports\W41.json` |
| altered W41 report, a test failed | W41 OWED (evaluator FAIL) |
| wrong candidate | FATAL resume record |
| wrong build identity | FATAL supporting input build-identity: build differs from W1 |
| wrong genuine-W1 reference (stand-in named) | FATAL resume record |
| closing record predates W41 (L2-end start moved to 20:54:00) | FATAL `L2-end started before build-identity-end ended` |
| closing record predates W41 and reordered (S2 first) | FATAL records not in plan order |
| duplicate W41 record | FATAL duplicate step records |
| resume label removed | FATAL resume record |
| synthetic window verdict planted | FATAL resume run holds a window-verdict.json |
| traced diagnostic W41 substituted (log, cmd, report, verdict, out) | W41 OWED: command differs, trace override, traced command record, traced argv |
| traced diagnostic command only | W41 OWED |
| duplicate planned step in manifest | verify MISMATCH coverage duplicate 2:W41 |
| missing planned step in manifest | verify MISMATCH coverage missing 2:S2 |

Disclosure: both "predates W41" controls were caught by the run-order check before the closing-specific check (`closing step … did not start after the fresh W41 PASS`). That second check is proved by the synthetic test.

## Unchanged and private

| Folder | Files | Check |
|---|---|---|
| R04 Window 1 | 208 | matches the preflight hash list, 0 differ |
| R05 Window 2 | 1,073 | matches the preflight hash list, 0 differ; `window-verdict.json` still FAIL, stoppedAt W41 |
| Diagnostic run | 454 | pinned files verified |
| Resume run | 38 | final manifest verify PASS |

- R04 and R05 worktrees are clean at their candidates. Local `main` is still `8361b154`. `.colaberry/` is untouched.
- Nothing is staged, committed or pushed.
- Raw evidence, the manifests, the controls and the trace archives (102 cookie hits) stay under `<private-evidence-root>\RC-PRE-N013\`.

Not done, and not authorized: rerunning any window or step, refreezing, writing or changing an official verdict, manual E2E, clearing the release transition, N013 coding, pushing or opening a PR.
