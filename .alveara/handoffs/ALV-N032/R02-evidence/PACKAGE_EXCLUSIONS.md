# ALV-N032 R02: package exclusions

- **Nothing deleted.** All r9 screenshots and logs are committed and packaged. R01 files and the R01 ZIP are untouched.
- **Clock-control token:** never printed or written. The r9 log mentions only that the route refuses a request without the token. The evidence was scanned for token, password, secret and bearer patterns and for 64-hex strings outside the hash tables; the result is in the ZIP's GIT_STATE.md.
- **Not committed or packaged:** `Test-Data/` (untracked, not mine); Playwright `test-results/`.
