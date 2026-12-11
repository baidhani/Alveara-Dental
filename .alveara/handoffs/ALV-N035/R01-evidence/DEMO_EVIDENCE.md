# ALV-N035 R01: demo evidence

Real application (ChainHost under Test, fresh `AlveraWalk_*` database per run, dropped afterwards), Chromium, runner `scripts/Invoke-RealBackendWalkthrough.ps1` launched as `powershell -Command` with `Set-Location -LiteralPath` (commands in `*_command.txt`). Outputs and 30 screenshots in `docs/design/evidence/ALV-N035/walkthrough/` (ZIP `artifacts/walkthrough/`); summary `WALKTHROUGHS.md`.

| Run | What it shows | Screenshots kept |
|---|---|---|
| W1a (10/10) | wizard on a fresh install: owner added with the new fields, steps 1-7, lost answer, dropped request with the same key, same-username conflict, **same-name second person**, provider/operatory/type/availability conflicts | 9 (W4b password shot deleted) |
| W1b (3/3) | resume after sign-out/sign-in, close and reopen | 6 |
| W2a (7/7) | SP-1 add with every field; SP-2 edit keeps private values; SP-3 legacy completion keeps the name; SP-4 Office Manager sees no private fields, 403 on send, saves ordinary details, owner reads values unchanged, My profile; SP-5 photo upload/replace/refused replacement/remove; SP-6 same-name twin, provider linked to the chosen id; SP-7 Front Desk refused, My profile without a profile | 7 |
| W2b (7 + 1 skipped) | first-run setup, owner added by the Deployment Administrator with the new fields, forced change | 5 (setup-token and temporary-password shots deleted) |
| W2c (4 + 4 skipped) | upgraded practice designates its owner | 2 |

Every kept image was opened and checked (WALKTHROUGHS.md "Screenshot review"); observations there (loading states, closed picker).
