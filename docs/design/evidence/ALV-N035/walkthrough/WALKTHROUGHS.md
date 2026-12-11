# ALV-N035 W1, W2 and M (session CC-20261123-q4vn, 2026-12-10/11 UTC)

Permission route: standing, owner order 2026-12-10 (runs of 10 minutes or less). Driven from bash; each run is `powershell -Command` with
`Set-Location -LiteralPath` (exact commands in `*_command.txt`). Sequential, stop at first failure.

| Run | Spec / config | Database | Result | Duration |
|---|---|---|---|---|
| W1a | practice-setup-wizard-real-backend | Fresh | 10 passed, exit 0 | 58 s |
| W1b | practice-setup-wizard-resume-real-backend | Fresh | 3 passed, exit 0 | 46 s |
| W2a attempt 1 | staff-profile-real-backend (new) | SetUp | 3 passed, 1 failed (SP-4), 3 not run, exit 1 | 62 s |
| W2a | staff-profile-real-backend (new), after the spec fix | SetUp | 7 passed, exit 0 | 38 s |
| W2b | account-bootstrap-real-backend | Fresh | 7 passed, 1 skipped (SetUp-only case), exit 0 | 44 s |
| W2c | account-bootstrap-real-backend | SetUp | 4 passed, 4 skipped (Fresh-only cases), exit 0 | 29 s |

Two earlier launches failed in under a second before any test ran ("wildcard character pattern is not valid" on the bracketed repo path when the
runner was started with `-File`); recorded in `run-W1-W2_summary.txt`.

**W2a attempt 1 diagnosis:** SP-4 looked for the staff row's Edit button by username, but an Office Manager (no Manage users) does not load
usernames, so the button carries the display name alone. The product is correct (usernames are Manage users data); the spec now finds that row by
the derived display name, unique at that point of the run. Attempt 1 output is kept as `W2a_output_attempt1.txt`.

**Screenshots:** the runner resolved the relative `-OutputDir` against `src/alveara-client`, so the PNGs were written under
`src/alveara-client/docs/...`; they were moved here and that stray folder removed. **Two screenshots that show a temporary password were deleted
unseen-by-git and are not in evidence:** `W1a_screens/W4b-password-reissued.png` (the ALV-N034 wizard spec's reissue shot) and
`W2b_screens/04-temporary-password.png` (the ALV-N030 account-bootstrap shot). The new spec dismisses the password panel before any screenshot.

**M (discovery, brief section 10 and review R02 check 3):** `staff-profile-real-backend.spec.ts` is in `REAL_BACKEND_SPECS`. The mocked config
lists 252 tests in 19 files and none from the new spec (`M-1_mocked_list.txt`); `playwright.staff-profile.config.ts` lists its 7 tests
(`M-2_config_list.txt`).

**Real-backend specs changed but not run (deferred to ALV-N028, N35-4):** `auth`, `completion`, `patient-flow`, `visit-board`, `calendar`,
`schedule`, `owner-transfer-recovery`, `mfa-admin-reset` as listed in the brief, plus six the brief's list missed that also post to
`staff-members`: `bulk-import`, `provider-specialty`, `reports`, `safety`, `slice2-matrix`, `work-queue` (all now send names and phone through
`staffMemberNames` in `e2e/support/testAccounts.ts`). `owner-transfer-recovery` now takes the staff profile id from the fixture answer; `mfa-admin-reset` already looks up by `userAccountId` first (its display-name fallback compares to a username and is left for ALV-N028).

## Screenshot review before packaging (2026-12-11)

All retained screenshots were opened and read one by one: **30 PNGs** (W1a 10, W1b 6, W2a 7, W2b 5, W2c 2). None shows a password, temporary
password or setup token (password fields appear only masked; `06-choose-a-new-password.png` shows empty fields). **Three screenshots were deleted
and are not in Git or the package:** the two temporary-password shots named above, and `W2b_screens/02-setup-page.png`, which shows the
first-run setup token in clear (single-use, already consumed, its walkthrough database dropped; removed under the no-secrets rule). The specs
that take those shots are unchanged ALV-N030/ALV-N034 code; making them skip or mask those shots is left for ALV-N028 (noted, not done here).

Observations (no failure, no product change): `W1a/W9-finished.png`, `W1b/R2-02-configuration-open-link.png` and `W2c/01-upgrade-notice.png`
caught a loading state; `W2a/SP-6-picker-duplicates.png` shows the provider picker closed, so the two distinct duplicate labels are proven by the
spec's assertions (two options starting with the shared name, two distinct texts, selection by id), not by the picture. In `W1a/W6-provider-conflict.png`
the wizard's picker shows the id-tail qualifier `(staff 1962)` because the two same-named staff have no job title there (rule 3.3).

A log scan of this folder and `../client`, `../server` for temporary-password, token and password patterns found only file checksums and test titles.
