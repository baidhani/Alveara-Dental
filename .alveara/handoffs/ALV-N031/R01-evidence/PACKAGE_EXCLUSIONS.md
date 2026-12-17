# ALV-N031 R01: package exclusions

- **Nothing deleted.** The walkthrough runs produced six screenshots (r4); all are committed and packaged, each opened and checked (no password, temporary password or token).
- **Clock-control token:** never printed or written; `clock-advances.jsonl` holds run id, times and minutes only. The package is scanned for 64-hex strings and token names before release (result in the ZIP's GIT_STATE.md).
- **Logs:** scanned for password and token patterns; fixture passwords appear only in spec source (not packaged).
- `Test-Data/` is untracked, not committed, not packaged. Playwright `test-results/` folders were removed, not committed.
- **History:** ALV-N031 commits add no secret file. The push hold is unchanged.
