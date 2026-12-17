# ALV-N032 R01: package exclusions

- **Nothing deleted.** Every walkthrough screenshot is committed and packaged: S4 r4 and r5, 7 each; S5 r8, 8. The cited ones were opened and checked; they contain no password, temporary password or token.
- **Clock-control token:** never printed or written. `clock-advances.jsonl` holds the run id, times and minutes only. Before packaging, the files were scanned for 64-hex strings and token names; the result is in the ZIP's GIT_STATE.md.
- **Logs:** scanned for password and token patterns. Fixture passwords appear only in spec source, which is not packaged. The r6 log quotes one spec line that sends the token header from a variable; the line holds no value.
- **Not committed or packaged:**
  - `Test-Data/` is untracked.
  - Playwright `test-results/` folders.
  - A stray `src/alveara-client/docs/` folder created by my r6 run. Its one file, `evidence.json`, was moved into the r6 evidence folder.
- **History:** ALV-N032 commits add no secret file. The push hold is unchanged.
