# ALV-N027: application commit proposal after the V4 R11 PASS (answer to R91)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-08
- **Status:** proposal only. Read-only. Nothing staged, committed, copied into the repository or run.
- **Repository now:** HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`; `main` 10 commits ahead of `origin/main` `4c971ad`; 15 working-tree entries.
- **Files next to this proposal:** `c1-full.diff`, `c1-file-hashes.txt`, `c2-reviews-map.txt`.

## 0. Correction to earlier reports

My earlier line-ending reports were wrong for one file. The R77 step-2 report said `scripts/Invoke-RealBackendWalkthrough.ps1` was "entirely CRLF (228 of 228)". It has **no CR byte**: LF throughout, at HEAD and in the working copy. The count came from a faulty `grep -c $'\r$'` inside a loop, which matched every line. All counts below come from `tr -cd '\r' | wc -c`. The `ConfigEntityPanel.tsx` figure (498 CR, 498 lines) was right. No source or hash was affected, only my description.

## 1. Proposed commits

Three commits, in this order. Each one updates `PROGRESS.md` with a `Session: CC-20261123-q4vn` entry, appended after re-reading the file's tail. Each uses explicit `git add` paths and has no attribution trailer. Never included: `GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`, `Test-Data/`.

| # | Commit | Content | Kind |
|---|---|---|---|
| C1 | `ALV-N027 owner walkthrough: U-097, U-098, U-099 and U-103 fixes, runner -nr:false, U-103 finding (code)` | the 12 files in §2 plus `PROGRESS.md` | application, test, runner and ledger |
| C2 | `ALV-N027 owner walkthrough: V4 diagnostic records, probes Q1-Q5 and reviews R45-R91 (evidence)` | §4 evidence and §5 reviews, plus `PROGRESS.md` | evidence and records only |
| C3 | `ALV-N027 owner walkthrough: U-097, U-098, U-099, U-103 status after C1 (documents)` | only the ledger status cells in §3, plus `PROGRESS.md` | documents |

**Why C3 is separate:** the status text names C1's commit hash, which exists only after C1. C1 therefore keeps the ledger exactly as reviewed (`9dffef6c…8233`, U-103 OPEN).

## 2. C1 content: exact files

The full diff is in `c1-full.diff`, SHA-256 `79e92c273072088e6e70318cae2f021d86a9441f394d727aabaa5b3efd951fcd`: 12 files, 81 insertions, 9 deletions.

The full hash table is `c1-file-hashes.txt`. `core.autocrlf` is `true`, so a CRLF working file is stored as LF. The "stored blob" column below is the working file with CR removed. Every CR in these files ends a CRLF line; there are no bare CRs.

| File | Finding | Working SHA-256 | Expected stored SHA-256 | Working CR / lines |
|---|---|---|---|---|
| `src/alveara-client/src/components/ConfigEntityPanel.tsx` | U-099 (actions in an inner `div`), U-103 (`.alv-table-scroll` region) | `beb89f45…19c5c` | `95cf876d…08ebc6` | 498/498 |
| `src/alveara-client/src/components/ConfigEntityPanel.css` | U-099 comment | `46a4716f…f79cda` | same | 0/127 |
| `src/alveara-client/src/components/FormField.css` | U-097 (`:not(select)`) | `85662758…72da3b` | same | 0/47 |
| `src/alveara-client/src/components/FormField.test.tsx` | U-097 test | `dd2070a6…be42bac` | same | 0/59 |
| `src/alveara-client/src/pages/backup/BackupLists.tsx` | U-099 (same cell pattern) | `be0d7a8e…87a577` | `8d62a3c4…417a81` | 248/248 |
| `src/alveara-client/src/pages/BackupRecoveryPage.test.tsx` | U-099 test | `d696a568…6decab` | `288955fc…8afdccc1` | 543/543 |
| `src/alveara-client/src/pages/billing/BillingSettingsPage.tsx` | U-098 (no default status) | `842391aa…2e19338cd` | same | 0/43 |
| `src/alveara-client/src/pages/billing/BillingSettingsPage.test.tsx` | U-098 tests | `46f3ca1f…480fe` | same | 0/168 |
| `src/alveara-client/src/pages/billing/Billing.css` | U-098 (empty status not drawn) | `d438464c…c2852` | `73fa39fa…f6c64f` | 45/45 |
| `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts` | U-097 and U-099 matrix checks, Staff cells | `c3786028…097a646` | `24dec6c7…0060b3` | 448/448 |
| `scripts/Invoke-RealBackendWalkthrough.ps1` | `-nr:false` (R77) | `0ddb3767…536d5` | same | 0/228 |
| `docs/stabilization/UNASSIGNED_FINDINGS.md` | U-103 row (R83), status OPEN | `9dffef6c…8233` | same | 0/119 |

Full 64-character values for every cell are in `c1-file-hashes.txt`.

- **Pins:** the `src` part of this content is the diff pinned by V4 R11 (`git diff -- src` = `e039d800…f85e`), the runner is the pinned `0ddb3767…36d5`, and the ledger is the pinned `9dffef6c…8233`. **C1 commits exactly the tree that V4 R11 tested.**
- **Commit body** would list the checks that already ran:
  - the V2 and V3 focused checks of revision 4 (vitest, `tsc`, oxlint);
  - the R77 step-2 checks: parse 0 errors, vitest 27/27, `tsc` 0, oxlint 0 with four pre-existing warnings;
  - Q5 PASS (R88);
  - V4 R11 PASS (R91).

  It would state that no full suite was run and that BR-7 is outstanding.
- **Before C1 I would check:** each of the 12 working hashes; that `git diff --cached` after staging has the expected stored hashes (`git show :path | sha256sum`); and that nothing else is staged. After the commit, I would check `git show <C1>:path | sha256sum` for all 12 files.

## 3. C3: proposed ledger status updates

These follow the ledger's existing wording, "UNASSIGNED; FIXED in ALV-N027 (code, not yet story-approved): <commit> (…)". Only the Status cell of each row changes. Every other byte of the ledger stays identical. `<C1>` is filled in after C1.

| Row | Current | Proposed Status cell |
|---|---|---|
| U-097 | OPEN | `FIXED in ALV-N027 (code, not yet story-approved): <C1> (selects excluded from the read-only look; matrix test 5 in V4 R11 PASS; owner recheck pending)` |
| U-098 | OPEN | `FIXED in ALV-N027 (code, not yet story-approved): <C1> (no default status text, live region kept; unit tests; owner recheck pending)` |
| U-099 | OPEN | `FIXED in ALV-N027 (code, not yet story-approved): <C1> (actions in a div inside an ordinary cell; Staff row-cell spread 0 px in all six V4 R11 cells; owner recheck pending)` |
| U-103 | OPEN | `FIXED in ALV-N027 for Staff (code, not yet story-approved): <C1> (contained scroll region; page overflow 0 px in all six V4 R11 Staff cells; the five related tables remain unverified)` |

- **Not updated:** U-100, U-101 and U-102 (design decisions); U-054, U-072, U-094, U-095 and U-096.
- **Alternative:** if you'd rather findings stay OPEN until the owner rechecks them, C3 is dropped and the rows stay as they are.

## 4. C2: evidence to record

**Proposed destination:** `docs/design/evidence/ALV-N027_OWNER_WALKTHROUGH/V4/`. It sits beside the existing walkthrough evidence and would hold:

| Item | Source (scratchpad) | Size | Note |
|---|---|---|---|
| Failed V4 run | `v4-test5/` (54 files) and `v4-run.driver.out`, `v4-run.driver.exit.txt` | 4.9 MB (32 PNG) | kept as its own record; `hashes.txt` `0f9e6fef…` |
| Passing V4 run | `v4-test5-r7/` (112 files) and `v4-run-r7.driver.out`, `v4-run-r7.driver.exit.txt` | 13.3 MB (90 PNG) | `hashes.txt` `476a0519…80a3` |
| Probes | `v4-probes/` Q1, Q1-r5, Q2, Q3, Q4, Q4-r6, Q5, and each `v4-probes-*.driver.*` and `*.hashes.txt` | 0.17 MB | Q5 parent lookup output (empty) included |
| Driver sources | `v4-plan`, `v4-plan-r2` … `v4-plan-r11`, `v4-manifest/*.sha256`, `v4-r*.diff`, `v4-r*-source.zip` | small | one folder per revision, unchanged |
| Proposals | `v4-r76-proposals/`, `r77-step2/`, `r79-u103-draft/`, `r81-u103-draft/`, `r83-ledger-before.md` | small | |

- **Secrets:** I searched all three run folders for password, temporary-password, Bearer and MFA-secret patterns; there were 0 hits. Before any copy, I would scan every file in the list again, and stop if anything is found.
- **Integrity:** files are copied byte for byte. A `COPY_MANIFEST.sha256` lists every source and destination hash, and the copy must re-check against it. The evidence's own `hashes.txt` files must re-check inside the new location.
- **Size question:** the two run folders are 18 MB of screenshots in total. The alternative is to commit only the logs, statuses, verdicts, evidence JSON and `hashes.txt`, and leave the PNGs in the OneDrive checkpoint. With that alternative, the in-repo `hashes.txt` would no longer re-check completely. **I recommend the full copy**, but the decision is yours.

## 5. C2: reviews R45 to R91

There are 47 review files, one per number from R45 to R91, and none of them is in the repository yet. They would be copied byte-unchanged under the existing rule:
- drop the `ALV-N027_` prefix and any `OWNER_WALKTHROUGH_`;
- turn the remaining underscores into hyphens;
- add the `WALKTHROUGH-` prefix.

For example, `ALV-N027_V4_R11_RESULT_R91.md` becomes `.alveara/reviews/ALV-N027/WALKTHROUGH-V4-R11-RESULT-R91.md`. The full list with source hashes is `c2-reviews-map.txt`: 47 lines with no duplicate target names. Each copy would be verified against its source hash.

## 6. Relationship to BR-7

- **V4 R11 is a diagnostic, not BR-7 evidence.** It proves that the working tree as it now stands passed the 10-test matrix once, with clean gates and no newly observed process.
- **BR-7 needs a revised, frozen manifest after C1,** because BR-7 runs against committed code and the frozen BR-7 manifest predates these changes. The revision would pin HEAD = C1 (or C3 if C3 follows), list the 12 changed files with their stored hashes, and keep the runner pin.
- **BR-7 would then run under its own proposal and Go,** under the existing BR-7 rules, which this proposal doesn't change.
- **C2 and C3 change only documents and evidence.** If BR-7 is pinned to HEAD, the order matters: either run BR-7 on C1 before C2 and C3, or pin BR-7 to the final HEAD. **I recommend C1, then C2, then C3, then the BR-7 manifest revision pinned to the final HEAD**, so BR-7 tests what is finally committed.
- **Still open after that:** push, checkpoint, the ALV-N027 R01 package, the final review, U-054, U-072, U-094, U-095, U-096, the two open owner questions, and the guide's "DRAFT revision 6" status line.

## 7. Decisions requested

1. Approve the C1 content (§2) for staging and commit.
2. C3 status updates: approve them, change them or drop them (§3).
3. C2 evidence scope: the full copy (my recommendation) or text only (§4).
4. The review naming rule (§5).
5. The order of C1–C3 relative to the BR-7 manifest revision (§6).

Each staging, commit and BR-7 step still needs its own Go.
