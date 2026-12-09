# ALV-N033 R01: demo evidence

## The demo
The demo is the real-backend walkthrough of brief section 10.2, run **W-2** (8/8, exit 0, 52 s) on a fresh `AlveraWalk_*` database through `scripts/Invoke-RealBackendWalkthrough.ps1`. Record: `docs/design/evidence/ALV-N033_WALKTHROUGH/W-2-run.txt` and `W-2-artifacts/` (16 screenshots). All accounts are synthetic test-support accounts, with no real PHI.

| Step | What it shows | Screenshots |
|---|---|---|
| W0 | fixtures: Practice Owner, an ordinary Administrator and two staff members, each enrolled in MFA | none |
| W1 | the Administrator resets staff 1's MFA (reason, in-person method, password and code step-up); the one-time code is shown masked; staff 1's session ends; a repeated reset changes nothing (01 shows staff 1 enrolled before the reset) | 01, 02, 03, 04 |
| W2 | context A: password sign-in leads to the recovery-code screen; the old recovery code is refused; the Administrator's code binds this session | 05, 06, 07 |
| W3 | context B: a password-only sign-in after verification stays blocked (403) and cannot use the code | 08 |
| W4 | context A completes authenticator setup and reaches the Dashboard; context B's session has ended | 09, 10 |
| W5 | staff 2: reset, verify, binding lapsed (SQL fixture), setup refused; reissue; the old code is "not correct"; the new code completes setup | 11, 12, 13, 14 |
| W6 | protected targets: Reset MFA disabled with the reason on the other Administrator and the Practice Owner; no button on the actor's own row or the Deployment Administrator row; the server refuses all four with the exact rules | 15 |
| W7 | the audit log has the expected entries and counts, with no password, authenticator key or code in the API response or on the page | 16 |

## The failed run
W-1 (5 passed / 1 failed / 2 did not run) is kept with its 13 screenshots in `W-1-artifacts/`. See `TEST_RESULTS.md` section 3.

## Mocked-browser demo
`e2e/mfa-recovery.spec.ts` (P1, 6/6) runs both administrator dialogs and the employee recovery path in light and dark themes, keyboard only, with axe.

## Not done
- No owner hands-on walkthrough has been run for ALV-N033.
- **Unverified observation:** in W-1 screenshot 10, the Practice Owner row's Disable button appears enabled. This is outside ALV-N033 and does not change W-2's verdict.
