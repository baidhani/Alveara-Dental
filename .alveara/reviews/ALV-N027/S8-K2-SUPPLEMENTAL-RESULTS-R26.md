# ALV-N027 slice 8 — supplemental K2 results review R26

Date: 2026-12-05
Decision: The one K2-only supplemental attempt satisfies the first, **green** outcome of the frozen plan. Authorize preparation of its separate evidence record and commit proposal for review. No evidence commit or slice closure is authorized by this review.

## Evidence reviewed

- `s8-k2-supplemental/K2.log`, SHA-256 `cfdde6d71df2e413ce260f10c21223a72fecef1a9478a6bf7d0ba33b819a0c9c`: one `npx vitest run`; 207/207 files and 2801/2801 tests passed, with no reported failures, skips or todos; process exit 0; wall time 223 seconds, within the 300-second cap.
- `s8-k2-supplemental/checks.txt`, SHA-256 `5432d3a38a080bf7defbf042746009ad7ca61121574a9218a5490bcecda43521`: before and after, HEAD `b1698a2`; zero `src/` or `scripts/` diff from `239a417`; expected working-tree entries; closure draft SHA-256 `d643a642988cbf7bec2383a61b46f1790c134d1f5d7666f977b5227bd36086b4` unchanged; all 72 `Test-Data/` paths and hashes matched; residue `1 0 0`. Before the run, the diff from `336a4a5` was exactly the plan and `PROGRESS.md`.
- The log header's HEAD uses the Windows-form upper-case repository-root path after the `/C/Users/...` `git -C` form failed in a read-only check. The recorded full HEAD is `b1698a264675fe5611f1827cf8913ae273479f74`. The client command ran from the plan's upper-case `/C/.../src/alveara-client` path. This equivalent header-path correction is disclosed and does not change the command under test.
- The agent enforced the cap with `timeout 300`; it did not trigger. The log contains no evidence of a retry, diagnostic capture or extra reporter.
- A separate repository read confirms HEAD `b1698a2`, the expected four working-tree entries, no `src/` or `scripts/` change from `239a417`, and the unchanged closure-draft hash.

## Record and next review

Copy `K2.log` and `checks.txt` unchanged into a new `supplemental-k2/` evidence folder, with a note that cites the frozen plan, both source hashes, exact result, the header-path and timeout disclosures, and the source-equivalent tree. Use committed-blob hashes as the primary record after staging and verify them after any approved commit. Preserve the original scratchpad output.

The new result is **a green supplemental K2 run**, not a passing end-to-end campaign. Campaign 3 remains permanently stopped at its earlier K2, 2799/2801 and not green. U-054 and U-072 remain open even though neither appeared in this attempt. Submit the evidence commit proposal for review; then update the closure reconciliation with the actual result for a separate closure decision.

No commit, closure, push, checkpoint or archive is authorized here.
