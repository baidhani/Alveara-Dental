# ALV-N027 slice 6 closure review R01

- Decision: **CHANGES REQUIRED** before slice 6 closure. No product or test rerun is requested.
- Reviewed local commit: `a07dbd2` (2026-12-04); `origin/main` was `0c849dc`.
- Reconciliation revision 3 SHA-256: `8471a5b06b97fc39a040ce579722908bcebc4efdf85f5e6bcd40b26a07bde9c0`.

## Verified evidence

- The committed segment-1 and segment-2 summaries agree with reconciliation section 5: B1–B20 total 455 passed; segment 2 backend totals 66 passed; the final backend count is 521/521. Segment 1's failed B21 remains recorded separately.
- Segment 2 reports W1–W8 101/101, zero unmet presentation checks, an unfiltered chain with 44 pass and zero fail/block, mocked Playwright 191 passed and 33 skipped, and baseline residue 1/0/0.
- The committed K2 log shows exactly the two U-054 test names, the shared missing-button error, and failing lines 68 and 89. The full client suite is correctly reported as 2763/2765, not green.
- The four Addendum 05 review records each have one commit and their file hashes match the closure table except for the R03 transcription error below. The source/test commit count in section 9 is 17.
- The committed and working copies of each summary have identical text after CRLF/LF normalization; their raw SHA-256 values differ. The B21 and K2 logs are byte-identical.

## Required corrections

1. **Review-record hash:** section 4 lists Addendum 05 R03 as `2b34d83d1676`. The actual R03 file starts `2b34d83d1673` (full SHA-256 `2b34d83d167306ffc17a201038fcacf3d278b15878c73e8d91aecf6cf9ee6a4c`). Correct the table; do not alter the immutable review file.
2. **Stale closure state:** the introduction still calls the final manifest revision 2 and describes its freeze as future work. It is revision 3, frozen in `feda166`; the separate resume manifest is frozen in `6eb6d96`. The phrase "local main at 5dd675f" should describe the frozen product source tree, since HEAD is now `a07dbd2`. Section 2 says the survey is done and then says none of its rows has an outcome. Remove the stale sentence.
3. **Survey description:** the combined O-E row in `ALV-N027_FINDING_SURVEY.md` still describes O-E8c as "CDT wording" and O-E9a as generic "registration requirements" despite Section 9 Amendment 01. Correct the row description to the negative-fee message and the mismatch between the registration page title and menu label. Preserve its outcome and authority references.
4. **Durable evidence hashes:** section 5 calls the evidence copies "unmodified" and gives hashes of the working copies for the two summary files. Git committed those with normalized line endings, so a fresh checkout's committed blobs do not match. Make the committed blob hashes the primary values and explicitly label the original/working-copy hashes as such. The committed SHA-256 values are:
   - `segment1-summary.txt`: `ac53c346d330d270be3433bb25824f5fd2b1901e1f185cd7c702f9530d2ea066`;
   - `segment2-summary.txt`: `c05e2e614a153df8080f9e5b403d41a6707734bfc23954f0581641e79c02660d`.
   The B21 and K2 committed hashes match the existing table. Keep the CRLF/LF equivalence note in section 9.

After these documents-only corrections, send the revised reconciliation and survey hashes for review. Keep the campaign results, original manifests, and review records unchanged. Do not mark slice 6 closed or push main yet.
