# ALV-N027 slice 7 (reports and measurement): closure reconciliation (CLOSED / APPROVED)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** **CLOSED / APPROVED.** Slice 7 is closed by closure review R04 (APPROVED FOR SLICE 7 CLOSURE, 2026-12-04; review file SHA-256 `bd76af51167d8a9c80ba8adc428854c7f2ee26f43d7d064052b1c56514054e0b`), on correction commit `26c7b04`. The content is revision 4, unchanged apart from this status, the title and §10. It was drafted on campaign review R01 (SHA-256 `8a9a4a9d7bc2ac561e2fb5bb944f38832fd8f52e8d2a78aea6347192585e844e`).
  - **ALV-N027 as a whole remains open:** slice 8, BR-7, the final ALV-N027 review and the story closure are still outstanding.
  - **Known limitation, not a green gate:** the final full client suite was **2765/2767**. Both failures match the frozen U-054 signatures (§5.3). U-054 remains open.
  - **Evidence limit and its repair:** the original campaign's backend runs B1–B9 have no saved runner output (§6.1). Closure review R01 approved one supplemental B1–B9 run with full saved output; it is recorded as a separate segment (§5.4) and does not replace the original results.
- **Revision:** 4. Closure review R03 (SHA-256 `ba3a26a4aeec16d08da7cee81bd355fbd53ffe7d73caaa74b796a770543b4307`) required the committed-blob hashes as primary in §5.4 and §6.2, the screenshots separated from the JSON hash, and this metadata refreshed; revision 4 changes only those. Revision 3 (committed in `289e1ba`, SHA-256 `e2517889…0f62b6`): revision 2 (SHA-256 `2b0ce512…878bc3`) answered closure review R01 (`5aa516b6…`). Closure review R02 (SHA-256 `26deaf33e7644d7f17876527b2507ad5d07d0e65dfe2b006b238a103b6f109a5`) accepted the supplemental evidence and approved a documents-only closure-preparation commit **with this file still DRAFT**. Revision 3 changes only what that commit adds: the evidence paths (§6.2), the survey and inventory notes and review records now done (§9), and §10.
- **Frozen tree under test:** `4fe9fcd` (`4fe9fcdd91aca95bffede4b34d3f20a3d24b674e`). Its product and test source equals `dc241e9` (step 8). It remains the tested tree. `origin/main` is `0c849dc`; the closure-preparation commit `289e1ba` is 36 commits ahead of it, and this correction commit adds one more. Nothing was pushed at closure; `main` was pushed afterwards (§10).
- **Final verification manifest:** `docs/design/ALV-N027_S7_FINAL_VERIFICATION_MANIFEST.md`, revision 2, SHA-256 `ac6bb8111a961c10f9dcccef0fc6e12d049aeb19a1d78d60ede02f93f4400ce5`. It was frozen in `4fe9fcd` after manifest review R02.
- **Authority:** brief §7, as amended by `ALV-N027_S7_BRIEF_AMENDMENT_01.md` revision 2 (review R02), and the verify-first proposal `ALV-N027_S7_VERIFY_FIRST_PROPOSAL.md` (review R01).

## 1. Proof-type legend

| Code | Meaning |
|---|---|
| **U** | a server test |
| **C** | a client component test |
| **W** | a walkthrough recheck |
| **M** | a migration test on a disposable clone |

"Required" is the tag from the verify-first proposal §3 and Amendment 01. "Delivered" is what the step actually added or rechecked.

## 2. Items

| Id | Finding | Required | Step, commit | Outcome | Delivered | Evidence |
|---|---|---|---|---|---|---|
| N27-S7-01 | F-216: the same baseline can be saved twice (fresh Idempotency-Keys make identical rows) | U + M + the cleanup checks (Amendment 01 A1–A4) | Steps 1–4 `93ab985`; step 5 `bfdc328` | Done. Migration `BaselineNameKeyUnique` refuses with 51315 when duplicates exist and changes nothing; otherwise it adds the persisted `NameKey` column and the unique index `UX_ReportBaselines_NameKey_Period`. A read-only duplicate diagnostic (`ReportBaselineDuplicateCheck`) plus the dev script `scripts/dev/ReportBaselineDuplicates.ps1` (report-only by default; `-Delete` on a disposable `AlveraTest_<32 hex>` clone only). The service returns 409 `baseline_exists`, including under concurrent saves | M + U: `BaselineNameKeyMigrationTests` 7/7 (owner tests 1–4, the 150-id boundary); `MeasurementBaselineTests` 14/14 (owner test 5); inventory pin 44 (`RealMigrationInventoryTests` 5/5) | PROGRESS entries for `93ab985` and `bfdc328`; steps 1–4 review R01 |
| N27-S7-02 | F-217: the overlap message is hard to read | U | Step 6 `67609ae` | Done. The message is now exactly "Your baseline period must end before the period you are comparing it to."; the status code is unchanged | U (exact-sentence pin in `MeasurementBaselineTests`) | PROGRESS entry for `67609ae` |
| N27-S7-03 | F-157: permission calls of about 4,000 ms | W; a budget test only if it reproduces (S7-D4, Amendment 01 A5) | Step 0 `11128fa` (test-only recorder) | **Not reproduced; no product change.** Step 0: 39 calls, startup 13 ms, slowest post-startup 67 ms. Final campaign W1: 39 calls, startup 17 ms, slowest post-startup 186 ms. No call reached the 1,000 ms trigger, so no budget test was added | W (twice) | `docs/design/evidence/ALV-N027_S7_F157/`; §5.2 |
| N27-S7-04 | Q-5ce: "Clinical notes not finalized 0 of 0" with no reason | C (and the U label pin) | Step 6 `67609ae` | Done. Label "Clinical notes not finalized (notes at least 7 days old)" (key `unfinalized_notes` and version 1 unchanged). With a zero denominator the screen shows "Not available: No clinical encounters in this period were at least 7 days old when this metric was computed." | C (`MeasurementView.test.tsx`, zero and non-zero), U (`MetricsTests` label/key/version pin) | PROGRESS entry for `67609ae` |
| N27-S7-05 | Case 12.02: report totals reconcile with their transactions | U | Step 8 `dc241e9` (test-only) | Done; **no discrepancy found**, no product change. Over March 2025 (practice time), every production and collections component equals its own filtered ledger entries; entries one minute before the period and at its exclusive end are left out | U (`ReportReconciliationTests` 1/1) | PROGRESS entry for `dc241e9` |

There is no separate step 7: implementation plan review R01 moved the proposed step 7 (the F-157 permissions-call recording) first, where it ran as step 0 on the unchanged product.

## 3. Contract changes

- **New migration:** `20261204171738_BaselineNameKeyUnique` (guard number 51315, refusal code `report_baseline_duplicates`). Down drops the index, then the column.
- **API:** `POST` baseline can now return **409 `baseline_exists`** for a second baseline with the same name key and period. A same-key replay still returns the original result.
- **Wording:** the F-217 sentence; the Q-5ce label and "Not available" reason. The metric key and version are unchanged.
- **Dev tooling:** `scripts/dev/ReportBaselineDuplicates.ps1` (exit codes 0, 1, 2, 3, 4).

## 4. Departures from the brief, and their authority

- **Upgrade path:** no current upgrade runner calls the duplicate diagnostic. The migration backstop (51315) refuses on every path until ALV-N013's upgrader calls it (Amendment 01 A2, review R02).
- **`-Delete`:** allowed only inside owner test 4, on that test's own clone (Amendment 01 A3).
- **F-157:** the decision to add a budget test only on reproduction (S7-D4; A5).
- **Final campaign P2:** the frozen check required the diff `dc241e9..HEAD` to list exactly the manifest and PROGRESS.md. The freeze commit also holds the R01 and R02 review records, as the owner directed. The owner's separate **P2 ruling and Go** (SHA-256 `cb2fa74d88aef66b4a4d1fdaedb761cb9f66c578eca3c2d819fc47c25410888b`) approved the exact four-file list, for P2 only. As that ruling requires, the ruling file stays outside the repository until the campaign ends; proposed for the closure commit (§10).

## 5. Final verification (frozen manifest, tree `4fe9fcd`; 16:00:17–16:22:39, 22 min 22 s; cap 30 min)

### 5.1 Pre-run checks and backend

| # | Run | Result | Time | Cap |
|---|---|---|---|---|
| P1 | HEAD | `4fe9fcd` | — | — |
| P2 | Diff from `dc241e9` | the four files in the P2 ruling | — | — |
| P3 | Working tree | only the two never-committed files | — | — |
| P4 | Model check | "No changes have been made to the model since the last migration." | 27 s | — |
| P5 | `THROW 51315` | exactly 1, in `BaselineNameKeyUnique.cs:19` | — | — |
| P6 | Residue | 1 0 0 | — | — |
| P7 | Provider-specialty variables | both unset | — | — |
| — | Backend build | 0 errors | 12 s | — |
| B1 | `BaselineNameKeyMigrationTests` | 7/7 | 67 s | 5 min |
| B2 | `RealMigrationInventoryTests` | 5/5 | 3 s | 1 min |
| B3 | `MeasurementBaselineTests` | 14/14 | 77 s | 5 min |
| B4 | `MeasurementApiTests` | 7/7 | 60 s (twice-estimate limit 120 s) | 5 min |
| B5 | `MetricsTests` | 6/6 | 61 s | 5 min |
| B6 | `FinancialReportsTests` | 12/12 | 88 s | 5 min |
| B7 | `ClinicalReportsTests` | 10/10 | 77 s | 5 min |
| B8 | `BillingReconciliationTests` | 1/1 | 32 s | 2 min |
| B9 | `ReportReconciliationTests` | 1/1 | 28 s | 2 min |

**Backend total:** 63/63, as reported by the agent. See the evidence limit in §6.1.

### 5.2 Walkthrough and chain

| # | Run | Result | Time | Cap |
|---|---|---|---|---|
| W1 | Reports walkthrough | 8/8; the walkthrough database was dropped | 53 s | 5 min |
| CH | Chain, unfiltered, without `-SkipBuild` (ChainHost built first: "Build succeeded", 0 errors) | Playwright 40 passed; runner run `57d8aade8a3c43b88cc175456d62958b` stage 0: PASS 44, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0; exit 0; the database dropped | 408 s | 9 min |

**F-157 (A5):**
- The record is valid: calls numbered 1 to 39 with no gaps; every `ms` is a non-negative integer; statuses are 200 or 401; call 1 is `startup`; 38 calls are `post-startup`.
- 1 startup call, 17 ms; 38 post-startup calls, the slowest 186 ms; none over 1,000 ms.
- So no A5 rerun was needed, and F-157 was not reproduced.
- The per-call phases and durations are in W1's `reports-evidence.json` (§6.2).

### 5.3 Client

| # | Run | Result | Time | Cap |
|---|---|---|---|---|
| K1 | Type check | clean | 11 s | 2 min |
| K2 | Client unit suite | **2765/2767, not green**: 2 failures, both U-054 (below); 203 of 204 files passed | 225 s | 5 min |
| K3 | Build | exit 0 | 10 s | 2 min |
| K4 | Mocked Playwright | 191 passed, 33 skipped (as expected) | 26 s | 2 min |
| R | Residue | 1 0 0 | — | — |

**K2 failures** (`src/app/MfaEnrollmentRequired.test.tsx`; both with `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`):
1. "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page": fails at line 68 (`MfaEnrollmentRequired.test.tsx:68:21`).
2. "after confirming, the notice is gone and Continue opens the app": fails at line 89 (`MfaEnrollmentRequired.test.tsx:89:29`).

Both match the frozen §7 signatures. U-072 did not occur. No unknown failure occurred, and no stop rule fired. Between every run the working tree showed only the two never-committed files.

**Warnings retained as observed output, not failures** (campaign review R01 checked both contexts):
- **Chain:** Vite proxy errors (`connect ECONNREFUSED 127.0.0.1:5072` on `/api/health`, and a dashboard widget warning) at about 4:11:40–4:11:42. They occur while stage 13.05 deliberately stops the API; the runner records API-STOP and API-START as PASS.
- **K4:** two "Reading the server's mode failed; the app opens normally … status 502" warnings at 4:22:37. They come from shell tests that deliberately exercise a disconnected API, and those tests pass.

### 5.4 Supplemental backend segment (closure review R01; 17:26:54–17:35:49, 8 min 55 s; cap 15 min)

- **Authority:** closure review R01, the separate Go for one supplemental B1–B9 run that the frozen manifest requires for any rerun. It is a separate evidence segment, not a rewrite of the original campaign (§5.1 stays as reported).
- **Tree:** `4fe9fcd` (product and test source equal to `dc241e9`). The working tree held only the two never-committed files, this uncommitted draft and the new evidence folder; it did not change between classes.
- **Commands:** the frozen ones: one `dotnet build src/Alveara.Api.Tests` (0 warnings, 0 errors; 3 s, up to date), then each class alone with `--no-build` and the frozen filter, in the frozen order.
- **Residue:** 1 0 0 before and after. No command targeted `AlveraDev`. No unknown failure; no cap reached.
- **Saved output:** each file holds the command, the tree, the start and end times, the complete stdout and stderr, the exit code, the summary line and the wall-clock seconds. At default verbosity `dotnet test` prints only its test-run header and summary, so the files are short.

| # | Class | Result | Exit | Time | Cap | File (`docs/design/evidence/ALV-N027_S7_FINAL_VERIFICATION/supplemental-backend/`) | SHA-256, committed blob in `289e1ba` (primary) | SHA-256, original working copy (CRLF; for reference) |
|---|---|---|---|---|---|---|---|---|
| — | Build | 0 errors | 0 | 3 s | — | `B0-build.txt` | `856dd97f6f0c63f48094818bf3989304850dc3460e8550ce96c61789ac0011b7` | `d96afc51f5dc4b027920d03d0e3731893393af40a2e3ef79715dfdf62e1259cb` |
| B1 | `BaselineNameKeyMigrationTests` | 7/7 | 0 | 71 s | 5 min | `B1-BaselineNameKeyMigrationTests.txt` | `834b668cf3af00c0557f9773f3a4357cb68579fd4b9f2a8ca491381a82e2f7ae` | `0ab91302cb14be687803b32f6919cbee1bd93d551ccc8ef4366e8345c7f4e1d1` |
| B2 | `RealMigrationInventoryTests` | 5/5 | 0 | 11 s | 1 min | `B2-RealMigrationInventoryTests.txt` | `805bd3d372a6efcae3a3687663d8aab4f7c95060fac03941952d67c487bdd55e` | `3d89ae947038ef54923641dd6e9e2d79a07ea9c98b913559a7d889eac39c485d` |
| B3 | `MeasurementBaselineTests` | 14/14 | 0 | 79 s | 5 min | `B3-MeasurementBaselineTests.txt` | `a568445ee6e35d78cb6fdd651fe4aebf3de3d9faec8eed67df224c4751296fbd` | `bf69fcb3236e3bb309809fa1736b60283b2fb6b55f93f51d948c05b6f7f0f171` |
| B4 | `MeasurementApiTests` | 7/7 | 0 | 55 s (twice-estimate limit 120 s) | 5 min | `B4-MeasurementApiTests.txt` | `d0a180202d81db36611b220be331fa638085d2ab9635a39ff7882867340fc7ed` | `592c1978e381f679f87cad9dcc1a16d783d8ab6d81007304358abbdb51ce11fe` |
| B5 | `MetricsTests` | 6/6 | 0 | 64 s | 5 min | `B5-MetricsTests.txt` | `5d552fd135bf6aa2efb4852ff63cdeeb97baf59f9f3dea452bf26d5f01fc364a` | `9ad5b19787e49d462bad6631b78e848552f94a6672909fbc23c230146edb852f` |
| B6 | `FinancialReportsTests` | 12/12 | 0 | 86 s | 5 min | `B6-FinancialReportsTests.txt` | `9be6ecd5d3a1a8e36e45303dc05238b1c7a117fc9dc034496d3e7a7f195877be` | `703e4d54e2c088f1eb2b5f78d3da5cdc0f01ce72fdd3f3fd41f45c0f4b8a02af` |
| B7 | `ClinicalReportsTests` | 10/10 | 0 | 80 s | 5 min | `B7-ClinicalReportsTests.txt` | `de7c6abbee7291e50e8f1fd33abccb2c638d0123cafc58b763aa15701097fc61` | `9aaae85e5fb33bd365cafff9c38038b28a28fefd6649e2ff1007a0b40db6f290` |
| B8 | `BillingReconciliationTests` | 1/1 | 0 | 34 s | 2 min | `B8-BillingReconciliationTests.txt` | `709bc6b4c1c7e2a04bea2e6890fb032e201e6c1c8df4d3de2d6b4b5372d7348f` | `ff2b90cf654b3b359873b027b0101e4d0abd87b0513e935c506fe582d0a4d3e3` |
| B9 | `ReportReconciliationTests` | 1/1 | 0 | 30 s | 2 min | `B9-ReportReconciliationTests.txt` | `ce8a97a01f6d9d00d04977f3fdedafbd0d0d9e421c784d6c512edd373912add9` | `021df542705385ba22010959811fe57e8d1e7ae624fb8f7003d94aff0d731672` |

**Supplemental backend total:** 63/63, from saved runner output. The counts per class match the original campaign's reported counts.

**Data check:** the ten files were searched for passwords, tokens, keys, connection strings and patient identifiers; none were found. They contain only commands, the local repository path, timestamps and test summaries.

**Hashes:** Git normalised the line endings of all ten files on commit (CRLF to LF), so the committed blobs differ from the working-copy originals. The committed-blob hash, from `git show 289e1ba:<path>`, is primary. Removing the carriage returns from each original gives exactly the committed blob; nothing else changed.

## 6. Evidence

### 6.1 Evidence limit: the backend runs (B1–B9)

- B1–B9 ran with `dotnet test` filtered to the summary line, and **no runner output (TRX file, log or summary) was saved**. The `s7final` scratchpad folder and `src/Alveara.Api.Tests/TestResults` hold nothing from these runs.
- The only existing record of them is the agent's own session transcript (outside the repository; it holds the filtered summary line, N/M and the measured seconds for each class). That is a conversation record, not runner output; it is cited here and was not copied, edited or turned into a log.
- So the reviewer cannot independently verify the original campaign's B1–B9 N/M and durations from saved output. They remain the agent's report and were not reconstructed.
- **Repair:** closure review R01 gave the separate Go for one supplemental run with saved output; its results are in §5.4. That segment is independent evidence for the same tree; it does not turn the original §5.1 backend rows into saved evidence.
- Lesson for later campaigns: tee each backend run's full output to a file in the evidence folder.

### 6.2 Saved campaign evidence

Copied from the session scratchpad (`…\scratchpad\s7final\`) into `docs/design/evidence/ALV-N027_S7_FINAL_VERIFICATION/campaign/` in the closure-preparation commit `289e1ba` (closure review R02). **Git normalised the line endings of `W1.log` and `CH.log` on commit (CRLF to LF); those two were not committed byte-unchanged.** Removing the carriage returns from each original gives exactly its committed blob. `K2.log`, `K4.log`, `reports-evidence.json` and the nine screenshots are byte-identical to the originals. The committed-blob hash, from `git show 289e1ba:<path>`, is primary.

**Data check:** the logs and `reports-evidence.json` were searched for passwords, tokens, keys, connection strings and personal fields; the only matches are test names (for example "a wrong password … gets the same plain refusal"). The screenshots and walkthrough data use the disposable seeded test patients and staff, not real people.

| File | SHA-256, committed blob in `289e1ba` (primary) | Original working copy |
|---|---|---|
| `W1.log` | `2eb9e0b2c118197a7bf9464cc23adf15882f861aad42afc5782e1caa606bf109` | `bd36b3085b7620e3ebcc603b2a56d539d966fd83c7f44139995c9f9007e4d7e6` (CRLF; line endings only) |
| `W1/reports-evidence.json` | `afed7831305408ae0baafe9d939c8e51ea305d9e714f5f8ec96bb28cafdaf282` | identical |
| `CH.log` | `3ce717bec9a66aa994238188316e034b54f49e43ca645c050d7fd7d3763e3df7` | `2749305b634e1926d8cc896cee3ed92c8d3343427a41a48a9e699922e4139e04` (CRLF; line endings only) |
| `K2.log` | `9dda8809f1d28901d6ba1f351387f35c8a81e786ad6a32287a1d39c1df780102` | identical |
| `K4.log` | `6c3d26c9df659284e20bf4185d8a67572b86f97aa65bc4c3175d4e537ba10573` | identical |

The JSON hash above covers `reports-evidence.json` only. The nine W1 screenshots, each byte-identical to its original:

| Screenshot | SHA-256, committed blob in `289e1ba` |
|---|---|
| `W1/01-billing-not-available.png` | `5642591f20555958b8bfeeff86ad4d7cdf25baf604bdcca0e24bedfd096cf6fd` |
| `W1/02-schedule.png` | `b8fa3cc32c75be2a68e36c361b913e2230b0e63d08d3880fe43a22fa9d4c67b4` |
| `W1/03-schedule-records.png` | `19fe42042352d7d13dd1bec2c0bbbc24d1048d1023cdd4283ff089b7789428a9` |
| `W1/04-collections.png` | `13251f9d41731f9e2fbfc119c95a76da2e77fd4342df7b7ba7c5eabfa37b2851` |
| `W1/05-collections-print.png` | `36ea0a6bc84c7740fd7955d55a866186ea7920a67009c932e737513c4818a533` |
| `W1/06-nothing-to-report.png` | `664c486fbce380d8a6c4f7e48b58aec7b9fe708ed75865a6efc71802406622c4` |
| `W1/07-range-too-long.png` | `523950a3740d0db522148f983aa0db354f3f410514a818d6f3ad3b0a132b194e` |
| `W1/08-measurement-no-baseline.png` | `b9d3c40cb661f788da0b512ca85fcebbf8af45550b0c48c408c00102b35d0470` |
| `W1/09-measurement-compared.png` | `ca6dbcaf182f2d2828746ecd9d1e38896160ffa7c38c5c677e695a2cc2ed5f06` |


## 7. Retained process faults

- **K3 temporary file:** the agent redirected K3's build output to a temporary file one level above the repository root (in the `Documents` folder), outside both the repository and the scratchpad, and deleted it right after reading the last three lines. Nothing in the repository changed; the K3 output was not kept.
- **Backend output not saved:** §6.1.
- **P2 wording:** the frozen P2 did not foresee the review records in the freeze commit; settled by the owner's P2 ruling (§4).

## 8. Findings carried out of slice 7

- **U-054** (2 signatures): still open; not in slice 7's scope.
- **F-157:** not reproduced twice; the recorder stays in the reports walkthrough as soft evidence. No budget test.
- **ALV-N013:** the upgrader must call `ReportBaselineDuplicateCheck` before applying migrations (Amendment 01 A2).
- No new unassigned finding was logged in slice 7.

## 9. Cross-checks (for closure review)

- **Migration inventory:** `BaselineNameKeyUnique` is slice 7's only migration; the pin moved from 43 to 44 (`93ab985`). `RealMigrationInventoryTests` passed 5/5 in the campaign (B2). `THROW 51315` occurs once (P5).
- **Form inventory:** slice 7 adds no form and changes no form's presentation pattern. Row 44 ("Set a baseline") can now show a 409 `baseline_exists` message in its existing panel; that note was added to row 44 in the closure-preparation commit.
- **Finding survey:** the closure-preparation commit adds the slice 7 outcomes to rows F-216, F-217, F-157, Q-5ce and case 12.02 (`ALV-N027_FINDING_SURVEY.md` lines 59–63): F-216 done (`93ab985`, `bfdc328`); F-217 done (`67609ae`); F-157 not reproduced again (`11128fa`; final W1); Q-5ce done (`67609ae`); case 12.02 checked, no discrepancy (`dc241e9`).
- **Commits:** all seven slice 7 commits (`d2bb092`, `11128fa`, `93ab985`, `bfdc328`, `67609ae`, `dc241e9`, `4fe9fcd`) change PROGRESS.md in the same commit, each with an entry tagged `CC-20261123-q4vn`. The five that touch `src/` or `scripts/` are `11128fa`, `93ab985`, `bfdc328`, `67609ae` and `dc241e9`.
- **Review records** (committed byte-unchanged in `.alveara/reviews/ALV-N027/`; current SHA-256):

| Review | SHA-256 |
|---|---|
| Verify-first R01 | `bb6c9e513e4885a964d85f5dfa867542e2c6f8a5021c8f088814ec47fbef0eae` |
| Amendment 01 R01 | `cc6793e44d83666da5f36ff54856bce0b485449056afeeec1501b4a15d7e3b84` |
| Amendment 01 R02 | `d1da8e65ef959edcf7d3d97ab644dbc4366583253d1898fd940fc49cc9ff1278` |
| Implementation plan R01 | `76e107c081164243acae9ca83469c011ca0fb321df7db83a95226db94b963266` |
| Steps 1–4 R01 | `8070e736d77a2ea9944f16ca6c0ddaac3ddacc93bcc99156e17262c5592792e3` |
| Final manifest R01 | `3cb1c219bab85569914fb1b6758618bb5587f78dba397d108335f875cb2f33ba` |
| Final manifest R02 | `41be3a7d846a2ee6342ba6b3c8cf50c338295245d4fde30f5ac5b98067915632` |

  Added byte-unchanged in the closure-preparation commit:

| Review | File | SHA-256 |
|---|---|---|
| P2 ruling and Go | `S7-P2-RULING-AND-GO.md` | `cb2fa74d88aef66b4a4d1fdaedb761cb9f66c578eca3c2d819fc47c25410888b` |
| Campaign R01 | `S7-CAMPAIGN-R01.md` | `8a9a4a9d7bc2ac561e2fb5bb944f38832fd8f52e8d2a78aea6347192585e844e` |
| Closure R01 (CHANGES REQUIRED; supplemental run approved) | `S7-CLOSURE-R01.md` | `5aa516b69637044655512ece839d201524db6ae9cfc05ee6d36e5f554964defa` |
| Closure R02 (supplemental evidence accepted; preparation commit approved) | `S7-CLOSURE-R02.md` | `26deaf33e7644d7f17876527b2507ad5d07d0e65dfe2b006b238a103b6f109a5` |

## 10. Closure record

**Decision:** closure review R04, APPROVED FOR SLICE 7 CLOSURE (2026-12-04), on local commit `26c7b04` (revision 4). `origin/main` was `0c849dc`. This does not close ALV-N027: slice 8, BR-7, the final ALV-N027 review and the story closure still need their own authorization.

**Closure history:** the closure-preparation commit `289e1ba` (closure review R02) added this file as a DRAFT with the campaign evidence (§6.2), the supplemental backend evidence (§5.4), the survey and form-inventory notes (§9) and four review records. Correction commit `26c7b04` (closure review R03) made the committed-blob hashes primary. The closure commit adds the R03 and R04 records below, byte-unchanged.

| Review | Decision | File | SHA-256 |
|---|---|---|---|
| Closure R01 | CHANGES REQUIRED; supplemental run approved | `S7-CLOSURE-R01.md` | `5aa516b69637044655512ece839d201524db6ae9cfc05ee6d36e5f554964defa` |
| Closure R02 | supplemental evidence accepted; preparation commit approved | `S7-CLOSURE-R02.md` | `26deaf33e7644d7f17876527b2507ad5d07d0e65dfe2b006b238a103b6f109a5` |
| Closure R03 | CHANGES REQUIRED (committed-blob hashes primary) | `S7-CLOSURE-R03.md` | `ba3a26a4aeec16d08da7cee81bd355fbd53ffe7d73caaa74b796a770543b4307` |
| Closure R04 | APPROVED FOR SLICE 7 CLOSURE | `S7-CLOSURE-R04.md` | `bd76af51167d8a9c80ba8adc428854c7f2ee26f43d7d064052b1c56514054e0b` |

**Retained by closure:** the client suite is **2765/2767, not green** (two U-054 signatures; U-054 open); the original campaign's B1–B9 output was not saved (agent-reported), and the supplemental segment's 63/63 is the saved evidence; F-157 not reproduced (slowest post-startup call 186 ms); ALV-N013 must call the duplicate diagnostic before applying migrations.

**Unchanged by closure:** the frozen manifest, the campaign and supplemental evidence, the finding survey, the form inventory, the product code and the tests.

**At closure (commit `145b93b`):** `main` was not pushed, and no checkpoint was made. Each needed a separate decision.

**After closure (post-closure correction, 2026-12-04):** on the owner's explicit order, `main` was subsequently pushed to `145b93b` as a fast-forward from `0c849dc`; the live remote tip was checked before and after the push. No checkpoint has been made; that remains a separate decision. This correction also removed a duplicated "Not done" sentence; the closure content is otherwise unchanged.
