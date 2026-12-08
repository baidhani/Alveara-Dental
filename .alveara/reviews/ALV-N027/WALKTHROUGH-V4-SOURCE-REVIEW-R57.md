# ALV-N027 V4-R2 source review — R57

Date: 2026-12-07
Decision: baseline received and verified; consolidated corrections required before Q1. No script execution authorized.

## Continuity and baseline

The user supplied the missing V3/V4 review sequence in this chat. The saved V3 diagnostic independently shows `No tests found`, child/helper exit 1, runner verdict FAIL, boundary verdict PASS, and 8 successful gates before plus 8 after. V3 is a failed, closed diagnostic, not evidence that revision-4 application code passed. V4 remains a diagnostic rehearsal; it is not BR-7 evidence.

`v4-baseline-source.zip` is 12,569 bytes and SHA-256 `e999f9c48f51ffa3e5f7e979a234a7a0e9623a568318780ae353143803fb428c`. All four entries were read and hashed without extracting or running them. Their hashes match the four on-disk `v4-plan/` files:

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `v4.sh` | 15,964 | `6d9fb20aef5f69bbe53cd1ba3884fb709da3fcc3d237bc132ceaca387c5dbde8` |
| `v4-verdict.js` | 8,546 | `71f7925020d16d2cdffedf7e876973cccd4a1710fee10854ca4c99bee781d21b` |
| `q3.js` | 5,807 | `9fa4e4a86a715b213f13a9e8b12ddd2374d9d5bf07b499a` |
| `expected-titles.txt` | 886 | `0abf7c11a09863205c24c4d317142c53e2a9010437764cd5e45441a605dd0f82` |

The repository is still at `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b` with the 13 expected working-tree entries. The pinned matrix configuration hash is `215ae0668c047b77e2320bda64af933e9cfd0aed8d17c1b8f09be6d73552d716`; installed Playwright is 1.63.0. The ten expected titles match the ten current spec titles. These checks do not execute Playwright.

## Consolidated source findings

1. **Final acceptance and hashes (`v4.sh:107-108`, `v4-verdict.js:98-100`).** `finish()` calls `verdict()` but never calls `final()`. It creates `hashes.txt` before `driver.exit.txt`, then appends to `V4.log` after hashing. It does not check whether hash generation succeeded before exiting with the verdict code. A synthetic PASS can therefore leave `finish()` with code 0, and a real PASS can omit or invalidate its final evidence without changing that code. Use the reviewed order: write `verdict.json`; call `final()`; write `driver.exit.txt`; finish all logs; write `hashes.txt` last, excluding itself; verify required files and hashes; then exit. Any finalization failure must return nonzero. Keep synthetic-failure codes, but prevent a synthetic PASS from being accepted.
2. **Timeout attribution and Q1 identity (`v4.sh:78-86, 133-149`).** Timeout diagnostics and child output share `X.log`; `grep '^timeout: sending signal'` alone can misattribute a child message to GNU timeout. Q1 records only the sentinel PID and merely checks whether that PID is present later. It does not verify creation time, the launched PowerShell process identity, or the Q1 post-gate result as a PASS condition. Capture timeout diagnostics separately where practical; treat ambiguous attribution as failure. Q1 must require the same sentinel PID *and creation time*, identify the launched child and verify its termination, distinguish a plain exit 137, and require successful post-run gates. It must fail safely if either identity cannot be established.
3. **Process inventory and classification (`v4.sh:57-73, 129-131, 163-170`).** `procs()` pipes `timeout powershell.exe` through `tr | sort`, so its returned status is the last pipeline command and can hide an inventory failure. `classify_new()` does not validate required metadata or input inventory success. An MSBuild-looking process is labelled INFO before checking for V4-related evidence. Q4 accepts classification code 2 (`[ $c -ne 1 ]`), although code 2 means unidentified. Record and require inventory command success, validate PID/creation time/command-line availability, and classify related evidence before idle-MSBuild or broad unrelated patterns. Missing or ambiguous metadata is NOT_VERIFIED. Q4 must require classification code 0. The inventories are evidence, not complete process containment.
4. **Gate reliability and limits (`v4.sh:29-53, 113-131`).** There is no cumulative 60-second deadline for a gate phase; multiple SQL calls can each take up to 45 seconds. `netstat` failure is currently interpreted as a free port because only `grep` controls that branch. Apply the agreed phase deadline, preserve command exit statuses, and report NOT_VERIFIED if a phase or required command cannot complete. In particular, never turn a failed port check into `port free`. Preserve the 15-minute *observation* deadline terminology; it is not itself a kill mechanism.
5. **Implementation integrity (`v4.sh` throughout).** The four script/title files are not pinned or checked before any probe or the V4 run. Create an independent SHA-256 manifest containing the reviewer-approved hashes of all four files. Verify it before each separately approved Q probe and before V4 execution; never regenerate it from the current files as a substitute for review.
6. **Freshness boundary (`v4.sh:112,128`, `v4-verdict.js:44-46`).** `window.txt` stores whole-second epochs, but evidence mtime includes fractions of a second. An evidence file written during the final second can have `mtime > endEpoch` and be rejected as stale. Use a precise time window or an explicitly documented end-of-second bound while retaining the fresh-output-directory requirement. Add a fixture covering this boundary.
7. **Q3 rejection reasons (`q3.js:26-69`).** Most negative fixtures check only the numeric exit code. A fixture can appear to pass if it is rejected for a different, unintended reason. Check the expected failure reason for each negative case, while retaining the existing simultaneous-failure check and the synthetic marker.
8. **Q4 transient activity claim (`v4.sh:163-170`).** Before/after process and database snapshots cannot by themselves prove that discovery never started a short-lived API, browser or Vite process. Either add bounded observation during discovery or state this as a visibility limit and avoid claiming Q4 proves no transient startup. Any unidentified newly observed process must block Q4.

The current `q3.js` synthetic verdict policy is otherwise consistent with the prior review: a synthetic valid fixture may produce a provisional verdict code 0, but `final()` rejects it with 79; synthetic failures retain their failure codes. The source's present failure is that the real driver never invokes `final()`.

## Next submission and authorization

Submit one corrected source set and a short diff against this verified baseline. Include full hashes for the four files and the independent pinned manifest; identify which Q probes exercise each changed path. Preserve V3 evidence and revision-4 product code. Do not run Q1–Q4, V4, BR-7, or make an application commit until the corrected source is reviewed. Q1 should be the first separately authorized probe after that review.

