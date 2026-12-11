# ALV-N035 R02: package exclusions

- `Test-Data/` (untracked): not committed, not packaged.
- R01's three deleted secret screenshots (two temporary passwords, one setup token): never committed, not in either ZIP.
- R02 screenshots: 4 retained, all opened and checked; none shows a password, temporary password or token. Deleted before commit (not secrets, duplicates/failed attempt): the 4 PNGs of FU attempt 3 (same views as the final run) and attempt 1's `FU-1-provider-picker-legacy.png`; attempt 2's 2 PNGs (FU-1-provider-picker-legacy, FU-1-booked) were deleted before attempt 3. Their text outputs are kept.
- Playwright `test-results/` folders: local only.
