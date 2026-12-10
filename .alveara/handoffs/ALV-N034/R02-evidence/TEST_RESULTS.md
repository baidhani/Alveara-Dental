# ALV-N034 R02: test results

R01's record (`R01-evidence/TEST_RESULTS.md`) stands for G1-1, G1-2 (38/38), C-1 (174/174) and W-1 to W-3 (W-3 10/10). R02 changed no product source (`git diff 35e0d0b c7f2cb2 -- src` adds only the follow-up spec and its config). The new spec is a Playwright file, outside C-1's vitest scope, so C-1 and G1-2 were not rerun.

## R02 runs (follow-up spec `practice-setup-wizard-resume-real-backend.spec.ts`, config `playwright.practice-setup-wizard-resume.config.ts`)

Each run: `scripts/Invoke-RealBackendWalkthrough.ps1 -DatabaseState Fresh` with an absolute `-OutputDir`. ChainHost runs under Test on a new `AlveraWalk_*` database, dropped after the run.

| Run | Result | Log | Kept as |
|---|---|---|---|
| W-4 | R0 ok; **R1 failed**: `Add operatory` stayed disabled for the 30 s timeout. The product showed "Create an active location on the Practice tab before adding operatories.", and the test had not added a location. R2 did not run. Exit 1, 90 s wall | **incomplete**: runner lines only. The failure detail was seen on the console | failed run (test defect; fixed in the same uncommitted spec before `385a97d`) |
| W-5 | 3/3 passed (console: R0 13.2 s, R1 2.1 s, R2 1.2 s; "3 passed (18.7s)"). Exit 0, 46 s wall | **incomplete**: runner lines only | history; 6 screenshots kept |
| W-6 | **3/3 passed**. Output line 23 `ok 1 ... R0` (13.9 s), line 24 `ok 2 ... R1` (2.2 s), line 25 `ok 3 ... R2` (1.2 s), line 27 `3 passed (19.7s)`. Exit 0, 66 s wall | complete (bash: stdout and stderr to the file) | **final follow-up result** |

**Why W-4 and W-5 logs are incomplete:** both runs were started from the agent's PowerShell tool as `& runner *>&1 | Out-File`. Playwright's output, from a child process of the runner, reached the console directly and not the pipe. W-6 used the same capture as W-3, so its log is complete. A first W-6 launch failed on shell quoting before the runner started; no database was created and no test ran. Its output file was overwritten by the real W-6.

**Screenshots:** all 12 images, W-5 and W-6, were checked by eye; none shows a credential. No staff member is added in this spec, so no temporary password other than the owner's own (never captured) is ever on screen. In each run `R1-03-resumed-step4.png` and `R2-03-reopened-step4.png` are pixel-identical, because both show step 4 with the same data. `R2-02-configuration-open-link.png` shows Practice Configuration still loading; the link is proven by assertions.

## Committed file hashes (SHA-256 of `git show <commit>:<path>`)

| File | Commit | SHA-256 |
|---|---|---|
| `W-4_command.txt` | `385a97d` | `03d05f1e06c9e95ff13d0fa35cc46a2546ace1a1eec213f5b89bfffd5032535a` |
| `W-4_output.txt` | `385a97d` | `63f102d3daa5e78c4b33d3aa483e38107cbdee55280716a0fc1fd7fca13cec23` |
| `W-5_command.txt` | `385a97d` | `adc5ff5cf80f6652a6ce2872ad791bab6fd49dd9dff88d5060f92ed513863e9f` |
| `W-5_output.txt` | `385a97d` | `2631e12ddf1cd4ff9afb7196399fb094ae68b7eca70365307c2d70d7d597b50a` |
| `W-5_screens/R1-01-step4-saved.png` | `385a97d` | `75bffbe3360083d4ce7bbcb2b8e15bbac11fad1dac7a5effe3e0cfb9ff043e3d` |
| `W-5_screens/R1-02-dashboard-after-sign-in.png` | `385a97d` | `bbf2f76c44e44eda555d6bded8e2d5b5911b286bafd98703434ecd9e1884d521` |
| `W-5_screens/R1-03-resumed-step4.png` | `385a97d` | `94724cf6f6497fb3afe0565b282ead5a2e52537ae815ab59112710ee41de42ba` |
| `W-5_screens/R2-01-dashboard-no-card.png` | `385a97d` | `b17523a00a378d5a505f2ab1e4fb0db9dc8a337e6543b6ba38651cf5efed53ae` |
| `W-5_screens/R2-02-configuration-open-link.png` | `385a97d` | `5550b7672f13c24d37516c6e2b08c2b49739d61487f3c7210157cafb24b2fab6` |
| `W-5_screens/R2-03-reopened-step4.png` | `385a97d` | `fc3405cf4b120a742c0c8fce2d49669bfbe97803e0e9bbe954f62b549ed4a5b6` |
| `W-6_command.txt` | `c7f2cb2` | `b8bb94b7f92b8f7e96c71c8c356656378cf878a6e2f888e6b714b9c8301e4a01` |
| `W-6_output.txt` | `c7f2cb2` | `4f0c6e78a7231141226935ae3a6f39ec9cc4f8a78d536ec7b336234638931b76` |
| `W-6_screens/R1-01-step4-saved.png` | `c7f2cb2` | `64cffa15b00fcb7b328c79653c2cc78e380eaca638f3ae84474cfbb9413b1240` |
| `W-6_screens/R1-02-dashboard-after-sign-in.png` | `c7f2cb2` | `503d1ef4b2799dca96ad3e71fcb915a9ae5bdf527fe3818d049bf961f45ac047` |
| `W-6_screens/R1-03-resumed-step4.png` | `c7f2cb2` | `8fda852c7d04e38fe21dc669935752ece1543610ae67b71da6bafef5b92e2894` |
| `W-6_screens/R2-01-dashboard-no-card.png` | `c7f2cb2` | `f1e080ce7e6da1f12bd151b07240554a05a01da0717701d53277bf9de83c7daa` |
| `W-6_screens/R2-02-configuration-open-link.png` | `c7f2cb2` | `0c5b3befd95b0302ee4f4e6908cc14af1c7672dea10362a571ae2e1ad89af3f0` |
| `W-6_screens/R2-03-reopened-step4.png` | `c7f2cb2` | `8fda852c7d04e38fe21dc669935752ece1543610ae67b71da6bafef5b92e2894` |
| `src/alveara-client/e2e/practice-setup-wizard-resume-real-backend.spec.ts` | `385a97d` | `86a29c14563dc6678718444129298f39411c59d240b4d8584389778c72e50ac6` |
| `src/alveara-client/playwright.practice-setup-wizard-resume.config.ts` | `385a97d` | `0c145cc6145341b7478c86712d8e7d0aedd80d26bd20203d5fada7fb147fdf9e` |

## Not run in R02
Full backend and client suites, client build, lint, the mocked Playwright suite, and the R01 walkthrough. All are owed to ALV-N028 (N34-1 to N34-4); N34-4 now also lists this spec.
