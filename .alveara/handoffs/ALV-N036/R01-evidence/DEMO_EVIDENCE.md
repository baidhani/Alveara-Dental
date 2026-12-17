# ALV-N036 R01: demo evidence

Real application (ChainHost under Test, `-DatabaseState SetUp`, disposable `AlveraWalk_*` database), Chromium, runner `scripts/Invoke-RealBackendWalkthrough.ps1` launched with `powershell -Command` and `Set-Location -LiteralPath` (`docs/design/evidence/ALV-N036/s4/W1_command.txt`). Spec `e2e/replace-appointment-real-backend.spec.ts`, config `playwright.replace-appointment.config.ts`. **5/5, exit 0** (`s4/W1_run.log`).

| Test | What it shows | Screenshot |
|---|---|---|
| SETUP | two providers, two rooms, exam and crown prep types, two patients; Ann's 09:00 exam Confirmed; Bo in Op 2 at 11:00 | - |
| FRONT DESK | no Replace action; the route refuses 403 `replace_not_permitted`; original unchanged | - |
| REFUSED | a crown prep for Dr. Patel running into Bo's 11:00 in Op 2 is refused inside the step; the original stays Confirmed | `01-replace-refused.png` |
| REPLACE | the Office Manager replaces the Confirmed exam with a 90-minute crown prep for Dr. Patel in the same slot and room; both show the link and the history; replacement unconfirmed | `02-replace-step.png`, `03-original-replaced.png`, `04-replacement.png` |
| REPORT | cancellations report: Booked 2, Cancelled 0, "Replaced (not counted as cancellations): 1" | `05-cancellations-report.png` |

All five images opened and checked: none shows a password, temporary password or token. Observation: `02` still shows the refusal message from the previous attempt after the fields were changed (disclosed limitation, `OPEN_FINDINGS.md`).
