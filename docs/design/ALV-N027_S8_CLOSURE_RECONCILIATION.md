# ALV-N027 slice 8 (date-format setting): closure reconciliation (CLOSED / APPROVED)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Status:** **CLOSED / APPROVED at the slice level.**
  - Slice 8 is closed by closure decision **R29** (SHA-256 `3fd5379b48379ead709066f5cac7a9aa072d5cf9bef9e5717a4362e6bb7d9777`), on the combined, separate verification records.
  - The content is revision 5 (SHA-256 `8d0ef8a398294410dc9d2429fd8838738a05ca334ce86fb4254abf9965128733`), unchanged except this status, the title and the closure record in §12.
  - **No campaign passed end to end.** Campaign 3 stays stopped at its historical non-green K2 (2799/2801). The separate K2-only run passed **2801/2801** on source-equivalent code.
  - **U-054, U-072, U-094, U-095 and U-096 remain open,** as tracked limitations.
  - **ALV-N027 remains open:** BR-7, the owner walkthrough and the final package review are outstanding.

  Revision 5 history: revision 5 was prepared for the final closure decision. Revision 4 (`bdba7c5f…c043f`) was reviewed in R28 (SHA-256 `5505dbc1a033a31076377061e53d89a794220e48c6be81f957c1e37f3d00dce5`, changes required). R28 required:
  - the two supplemental runs distinguished, and the K2 route shown as complete (§6);
  - the current state in §10;
  - 23 commits and 79 review records (§11);
  - the K2 scratchpad (§9);
  - an explicit closure proposal carrying U-054, U-072, U-094, U-095 and U-096 as open (§12).

  Revision 4 history; revision 4 added:
  - the actual result of the K2-only supplemental run (R25, R26; record `ba32440`, R27);
  - R24's two corrections (the §6 plan state; the duplicate §11 note).

  Revision 3 history: Revision 2 (`34156f71…6897`) was reviewed in R23 (SHA-256 `9669cb3a9d9c9643b3040cbc0fb6211544e7e5c729a055eca19a198f7b1728d4`), which required two clarifications:
  - the K2 run supplies evidence, and a later, separate closure review decides acceptability (§6, §10);
  - the order of decisions is explicit (§12).

  Revision 2 history: Revision 1 (SHA-256 `9f2664f4…40b2`) was reviewed in R22 (SHA-256 `84a7e40a4d5d608be5efabbf8626251244dd2e11eeb309ee233fde4b800d8ba1`, revision required). R22 required:
  - §10 to compare against the engineering reference's post-Gate-E exception and completion rule;
  - every display-site inventory gap to be listed (§2, §8);
  - the selected K2 route to be recorded as pending (§6, §12);
  - authoritative documents to be compared in their committed versions.
  - Prepared under review R21 (SHA-256 `9092dfb538dfda3ff0f996e27693c5ba09ba02eb3a3ca56fbc08858c8c043d67`), which authorised a closure reconciliation draft for review. Nothing in this file closes slice 8.
  - Slice 8 closes only by the owner's **final closure decision** on this revision (§12). The K2 route is complete (§6): campaign 3's K2 stays historically non-green, and the separate K2-only run is green.
  - ALV-N027 as a whole remains open: BR-7, the final ALV-N027 review and the story closure come after slice 8.
- **Final verification state, in one line:** three stopped campaigns and two separate supplemental runs. **No campaign passed end to end.**
  - Campaign 3's K2 is **2799/2801, not green** (permanently).
  - A separate, single K2-only supplemental run on source-equivalent code is **2801/2801, green**.
- **Tree tested:** `239a417` (manifest revision 6 freeze; tree under test `ad5081b`).
  - Its product and test source equals `36eadde`: the R06 chain repair on top of step 5 `3fd756d`.
  - `origin/main` is `798c020`; HEAD `ba32440` is 23 commits ahead. The K2 plan freeze `b1698a2` and the K2 record `ba32440` add documents and evidence only; `git diff 239a417 ba32440 -- src scripts` is empty.
  - Nothing is pushed.
- **Authority:**
  - `ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` §8 and the slice 8 test route;
  - `ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md` revision 3 (owner rulings S8-D1 to S8-D8);
  - `ALV-N027_S8_BRIEF_AMENDMENT_01.md` revision 2;
  - `ALV-N027_S8_BRIEF_AMENDMENT_02.md` revision 2;
  - `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 4.

## 1. Proof-type legend

| Code | Meaning |
|---|---|
| **U** | a server test |
| **C** | a client component or unit test |
| **G** | the client date-format guard and per-component hook check |
| **W** | a real-backend walkthrough |
| **CH** | the accumulated chain |
| **M** | a migration test on a disposable clone |
| **P** | a rendered-PDF text test (never bytes) |

## 2. Items (brief N27-S8-01, split by step)

| Item | What | Step, commit | Outcome | Proof delivered | Step evidence |
|---|---|---|---|---|---|
| S8-a | Practice date-format setting: `PracticeSettings.DateFormat` (MDY default, exact CHECK); dedicated write `PUT /api/config/practice/date-format` (ManagePracticeConfiguration, row version, no-op on unchanged, `PracticeDateFormatChanged` with old and new codes only); `practiceDateFormat` in `GET /api/auth/permissions` | Step 1 `9b4b2e0` | Done | U, M (Up → Down → Up, CHECK by behaviour and exact pins) | `evidence/ALV-N027_S8_IMPL/step1/` |
| S8-b | Client foundation: formatter store and `useDateFormat()`; formatters for date-only values and instants; the guard plus the per-component hook check; the settings control with refresh after save; group A sites | Step 2 `016ee81` | Done | C, G | `…/step2/` |
| S8-c | Raw-ISO display sites, groups C and D (calendar, appointments, schedule, flow, availability, blocked time, previews, patient appointments, reports and the rest) | Steps 3a `34f7860`, 3b `204ed3b`, 3c `9096369` | Done. Four display sites missing from proposal Appendix A were found and fixed under review (§8): gap 1 `CalendarGrid.tsx:59` and gap 2 `SchedulePage.tsx:153` (3a); gap 3 `SchedulingPreviewTab.tsx:92` (3b); gap 4 `PatientHistoryPanel.tsx:22` (3c). Plus `ScheduleView.tsx:59`, carried from 3a into 3c | C, G | `…/step3a/`, `…/step3b/`, `…/step3c/` |
| S8-d | Print-version migration `PrintIssueVersions`: the three issue-table CHECKs widened to "old predicate OR exact new value"; Down refuses with 51316 when new-version rows exist (Amendment 02) | Step 4a `4b25a92` | Done | M (three disposable clones), U pins | `…/step4a/` |
| S8-e | Print by recorded version: prescription p3, treatment-plan copy v3, clinical-record copy v2, financial content version 5 (statement/v5, receipt/v5); one writer `PrintDates` ("4 Mar 1985", 24-hour times); old versions keep ISO and their templates; the data-export package and readable record stay ISO | Step 4b `465b05e` | Done. One test-inventory gap (B2) was found and fixed under R09 | U, P (field by field under MDY, YMD and DMY; old-version reprints) | `…/step4b/` |
| S8-f | Walkthrough display assertions in MDY (nine `e2e` specs), and three chain assertions | Step 5 `3fd756d`; chain repair `36eadde` | Done. Two inventory gaps were found by runs: the auth preview lines (step 5) and `chain/` (campaign 1) | W, CH | `…/step5/`; `…/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/` |

**Restore-drill label (S8-D7):** kept as the named month-word exception through `printDate`, identical under all three formats (step 2).

## 3. Contract changes

- **Migrations (two):**
  - `PracticeDateFormat`, step 1 (column, default, CHECK);
  - `PrintIssueVersions`, step 4a, guard **51316** (`print_versions_in_use`).
  - Inventory pin 44 → 46.
- **API:**
  - new `PUT /api/config/practice/date-format`;
  - `GET /api/auth/permissions` gains `practiceDateFormat` (additive);
  - `PracticeSettingsView` gains `DateFormat`.
- **Audit:** `PracticeDateFormatChanged`, with the old and new codes only.
- **Print:**
  - five new template folders and manifest pins: `prescription/p3` `d77608b2…`, `treatment-plan-copy/v3` `4cad7ef5…`, `clinical-record-copy/v2` `7ada381b…`, `statement/v5` `b0bac43e…`, `receipt/v5` `b0bac43e…`;
  - financial content version 5 (`CurrentTemplateVersion` 5, `IsSupported` 1–5);
  - no existing template folder or pin changed.

## 4. Departures from the brief, and their authority

| Brief text | What was done | Authority |
|---|---|---|
| §8 Write: "the existing practice-settings update" | a dedicated date-format endpoint | S8-D1; Amendment 01 A1 |
| §8 Conversion: "the 21 direct client callers" | an enumerated inventory of display sites and formatter entry points (Appendix A), not a count | S8-D2, S8-D6; Amendment 01 A2 |
| §8 Print: financial templates change as "template versions" v5 | financial **content** version 5, with `statement/v5` and `receipt/v5`; no render-version column | S8-D4; Amendment 01 A4 |
| §11 "one migration per slice … 8 (date format)" | a second migration, `PrintIssueVersions` | Amendment 02 (blocker review R01; Amendment 02 R01, R02) |
| §8 Value classes | unchanged; each screen keeps its time style, and printed times stay 24-hour | S8-D8, S8-D5 |

## 5. Final verification: three stopped campaigns and two separate supplemental runs

None is merged with another. Each has its own committed evidence note.

| Record | Freeze (manifest revision, tree) | Reached | Stopped at | Did not run | Evidence |
|---|---|---|---|---|---|
| **Campaign 1** | `ab6ae04` (revision 4, `3fd756d`) | P1–P8; backend 339/339; walkthroughs 100/100; F-157 valid | **CH**: PASS 42, FAIL 1, SKIPPED_BLOCKED 1 (3.13 ISO heading in `chain/`; 3.14 blocked) | K1, KG, K2, K3, K4 | `campaign-1-stopped/` (`36eadde`) |
| **Campaign 2** | `f7b5dbb` (revision 5, `36eadde`) | P1–P8; backend 339/339 | **W1**: 7 passed, 1 failed, 5 did not run ("Could not load the calendar"; U-096) | W2–W9, F-157, CH, K1, KG, K2, K3, K4 | `campaign-2-stopped/` (`ad5081b`), with the standalone W1 13/13 (R12) |
| **Campaign 3** | `239a417` (revision 6, `ad5081b`) | P1–P8; backend 339/339; walkthroughs 100/100; F-157 valid (slowest 102 ms); CH PASS 44 exactly; K1; KG 10/10 | **K2: 2799/2801, NOT GREEN** (U-054 line 68; U-072 line 127, which stops under the frozen rule) | K3, K4 | `campaign-3-stopped/` (`b2f6680`) |
| **Supplemental K3/K4** | on `239a417` (R18), **not** a campaign | K3 exit 0; K4 191 passed and 33 skipped, all 33 identities match | — | — (scope K3 and K4 only) | `supplemental-k3k4/` (`336a4a5`) |
| **Supplemental K2** | frozen plan `b1698a2` (revision 2), HEAD `b1698a2`, source equal to `239a417` (R25), **not** a campaign | K2: **207/207 files, 2801/2801 tests, exit 0, green**, 223 s (cap 300); one attempt; U-054 and U-072 did not occur | — | — (scope K2 only) | `supplemental-k2/` (`ba32440`) |

### 5.1 What the frozen revision-6 tree `239a417` proves

| Check | Result | Source | Verified or agent-reported |
|---|---|---|---|
| Pre-run P1–P8 | all passed | campaign 3 `campaign.progress.txt`, P4/P8 logs | logs committed; the checks' outcomes are runner-reported lines |
| Backend, 28 classes | **339/339**, each at its pinned Total, Skipped 0 | campaign 3 `logs/B1`–`B28` | verified from the saved runner output |
| Walkthroughs W1–W9 | **100/100** | campaign 3 `logs/W1`–`W9` | verified from the saved output |
| F-157 | valid, 39 calls, slowest 102 ms | campaign 3 `W3-reports-evidence.json` | verified from the committed record |
| Chain | **PASS 44**, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0; clock injected/injected | campaign 3 `chain-evidence.json`, `chain-clock-mode.json` | verified from the committed records |
| K1 type check | exit 0 | `logs/K1.log` | verified |
| KG guard and hook check | **10/10** | `logs/KG.log` | verified |
| **K2 full client suite** | **2799/2801, not green** | `logs/K2.log` | verified |
| K3 build | exit 0 | supplemental `K3.log` | verified; its `tree:` header is empty, and HEAD is established by `checks.txt` |
| K4 mocked Playwright | 191 passed, 33 skipped, identities match | supplemental `K4.log`, `K4-skip-identity.diff` | verified |
| K2 full client suite, separate supplemental run | **2801/2801, green**, exit 0 | supplemental `K2.log`, `checks.txt` (`ba32440`) | verified; before and after checks are a saved file. Disclosed: the header's `git -C` used the Windows-form path, and the cap was a hard `timeout 300` (not triggered) |
| Tree, `Test-Data/` (72 files) and residue between runs | unchanged; residue `1 0 0` | runner progress records; supplemental `checks.txt` | campaign checks are **agent-reported** (runner lines); the supplemental checks are saved files |

## 6. The non-green K2 of campaign 3, the U-072 stop rule, and the completed K2 route

- **The rule:** the frozen manifest (revisions 4 to 6, §7) accepts only U-054's two signatures as known. A U-072 occurrence **stops the campaign**, under the owner's slice 8 rule.
- **What happened in campaign 3:** K2 failed with U-054 (line 68) and U-072 (line 127), so the campaign stopped. That is recorded permanently: campaign 3 is a stopped campaign, and its K2 is **2799/2801, not green**.
- **What is known about the two failures:**
  - Neither failing test file differs between `798c020` and `239a417` (R18).
  - Neither test involves dates.
  - Matching U-072's recorded signature does **not** establish the cause of that occurrence.

### 6.1 The two separate supplemental runs

Neither is a campaign. Neither turns campaign 3 into a passing campaign.

| Run | Scope | Authority | Result | Record |
|---|---|---|---|---|
| **Supplemental K3/K4** | K3 (build) and K4 (mocked Playwright) only; it says nothing about K2 | R18 | K3 exit 0; K4 191 passed and 33 skipped, identities match | `supplemental-k3k4/` (`336a4a5`) |
| **Supplemental K2** | K2 (full client suite) only, one attempt, on source equivalent to `239a417` | frozen plan `b1698a2` (R22–R24), Go R25 | **2801/2801, green**: 207/207 files, exit 0, 223 s; U-054 and U-072 did not occur | `supplemental-k2/` (`ba32440`; R26, R27) |

### 6.2 The K2 route (history, then the outcome)

- **The two routes proposed in revision 1** were:
  1. a stated exception accepting campaign 3's 2799/2801;
  2. an additional, separately approved verification plan.
- **The owner selected route 2 (R22). Route 2 is complete:**
  - the K2-only plan was reviewed (R22, R23) and frozen in `b1698a2` (R24);
  - its single attempt (Go R25) was **2801/2801, green**;
  - its result was reviewed (R26) and committed as a separate record (`ba32440`, R27).
- **Owner assessment (R28):** the separate green K2 run, together with the other passing checks on source-equivalent code, is enough to **consider** slice-level closure **without another run**.
  - Campaign 3's historical non-green K2 stays on record, unchanged.
  - U-054 and U-072 remain open.
  - Closure itself is the final owner decision of §12.

## 7. Findings carried and their status

| Finding | Status | Scope | Slice 8 note |
|---|---|---|---|
| U-054 | **open** | client test `MfaEnrollmentRequired.test.tsx` (two signatures, lines 68 and 89) | unchanged since before slice 8; one signature (line 68) failed in campaign 3's K2 |
| U-072 | **open** | client test `BackupRecoveryPage.test.tsx` line 127 | unchanged since before slice 8; occurred in campaign 3's K2 and stopped it under the frozen rule; cause not established |
| U-094 | **open** | a server-built billing sentence carries an ISO date | out of slice 8 scope (no server or API change approved); owner decision needed |
| U-095 | **open** | two more server-supplied strings with ISO dates (safety clearance document name; diagnosis text) | as U-094 |
| U-096 | **open, cause unknown** | W1 calendar data-load error in campaign 2 | did not recur in the standalone run (13/13) or in campaign 3 (13/13). **Not resolved and not called transient** |

No other unassigned finding was logged in slice 8. U-093 was repaired at the start of slice 8 (`a779147`).

## 8. Retained process faults and limitations

- **Step 4a:** review code was presented before it had been compiled; a missing `using static` import was added before the diagnostic run (recorded in the step 4a note).
- **Display-site inventory gaps (not in proposal Appendix A):** each was found during its sub-step and fixed under review.
  - gap 1, `CalendarGrid.tsx:59`, the week-column dates (3a; found by the failing K6 run, 97/98);
  - gap 2, `SchedulePage.tsx:153`, the heading "Appointments on {day}" (3a; found by the search R03 asked for, fixed under R04);
  - gap 3, `SchedulingPreviewTab.tsx:92`, the preview range sentence (3b);
  - gap 4, `PatientHistoryPanel.tsx:22`, a date-of-birth change's old and new values (3c).

  `ScheduleView.tsx:59` (the report-day headings and "show the records: {day}" labels) was carried from 3a and converted in 3c. Before conversion, six gap sites were captured test-only (`d4fa161`).
- **Test-inventory gaps found only by runs:**
  - step 4b's B2 "unknown version" test (R09);
  - step 5's auth preview lines (R14);
  - `chain/` (campaign 1, R06).

  Each was fixed test-only and recorded.
- **Campaign 2:** the runner diff was shown and the campaign started in the same step, so the owner reviewed it only after the stop, contrary to R11's pre-run condition (recorded; R14). Campaign 3's runner diff was reviewed before P1 (R17).
- **Evidence-file editing incidents:** several scripted edits broke on shell or Python escaping:
  - the manifest's F-157 path (`\r`);
  - the campaign 3 note's hash section (empty);
  - the step 4b "4 since" comment script, which aborted.

  Each was found and corrected before commit, and none changed a committed result.
- **Line endings:** CRLF evidence files are stored with LF (`core.autocrlf=true`). Each note records the source and committed-blob hashes where they differ.
- **Supplemental logs:** the `tree:` header in both logs is empty (disclosed; R19).
- **Agent-reported checks:** the between-run tree, `Test-Data/` and residue checks in the campaigns are runner progress lines, not separate saved files.

## 9. Artifacts outside git (not copied, deleted or archived)

| Artifact | Location | Status |
|---|---|---|
| Step 5 walkthrough output, 72 files | repository `Test-Data/` (untracked) | kept, unchanged, by owner decision R16. The frozen inventory `TEST_DATA_INVENTORY.txt` (`d951027b…4158`) still matches. The archive (OneDrive, provisional) and any removal are later decisions |
| Chain run folders | `C:\.alvera-data\Test-Data\Temp\chain-output\` campaign 1 `65a5ee6f…` (with its automatic failure trace `2085f204…0f24`) and campaign 3 `ca0857d6…` | kept in place |
| Campaign and supplemental scratchpads | `…\scratchpad\s8-campaign`, `s8-campaign-2`, `s8-campaign-3`, `s8-campaign2-W1-failure-snapshot`, `s8-w1-standalone`, `s8-supplemental-k3k4`, `s8-k2-supplemental` | kept in place; the committed notes hold their logs and hashes |
| Two unrelated files | `GPT Docs/Alveara_Dental_Execution_Plan_v4.md` (modified), `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md` (untracked) | outside slice 8; never committed |

## 10. Comparison with the plan documents

- **Execution plan v4, item 64 (ALV-N027),** compared in its **committed** version. The working copy is modified for unrelated work, outside slice 8. Its scope includes the "date-format preference" and PD-37.
  - Slice 8 delivers the setting, the display conversion and the print rule that PD-37 and brief §8 define.
  - Item 64's acceptance is for the whole of ALV-N027, so it is **not** met by slice 8 alone: BR-7 and the final review remain.
  - Item 65 (ALV-N028) remains the broad backend regression.
- **Engineering and product reference v2** (committed version, identical to the working copy). It has no date-format-specific rule, but it **governs this work's evidence and closure**:
  - **v3.6 Post-Gate-E stabilization program regression exception** (ALV-N019 to ALV-N028):
    - **What it requires of every package:** independent focused review, material failure/security/concurrency evidence, changed-subsystem integration coverage, and all required browser and chain evidence.
      - **What slice 8 has:** focused step reviews; migration failure paths (51316, the injected fault, the CHECK refusals); integration and API tests; nine real-backend walkthroughs and the chain on the revision-6 tree (§5.1).
      - **K2:** campaign 3's K2 stays historically **non-green** (2799/2801). The separate K2-only supplemental run is **green** (2801/2801, `ba32440`). U-054 and U-072 remain open. The K2 run is complete, not pending.
    - **What it requires to close a package:** the durable record `fullRegression: "DEFERRED_TO_ALV-N028"`. That record belongs to the **ALV-N027 package's** closure, not to slice 8 alone. It is not yet written.
    - **What is deferred:** the program-level regression (full backend, client, repository, mocked browser, required walkthroughs, chain and leak accounting on a frozen release candidate) happens at **ALV-N028**. It has **not** run. Slice 8's campaigns are focused verification, not that regression.
  - **Completion rule (§ "COMPLETE only when …"):**
    - A story is COMPLETE only after final review **APPROVED**. The coding agent finishes at `AWAITING_REVIEW` and does not self-certify.
    - The rule also asks for all required tests passing; the visible workflow demonstrated; no blocking defect in scope (a known limitation only if out of scope or accepted and recorded); the implementation commit; an attempt handoff; `BUILD_STATE.md` and `EXECUTION_STATUS.json` updated; and a validated attempt ZIP.
    - **Applied to slice 8:** slice 8 is one slice of ALV-N027, and closing it is a slice closure under owner review (as slice 7 was), **not** the story's completion.
      - The handoff, the status files, the ZIP, BR-7, the owner walkthrough and the final ALV-N027 review are package-level and remain.
      - Under that rule, the open findings (U-054, U-072, U-094, U-095, U-096) and campaign 3's historical non-green K2 are known limitations. They may remain only if accepted and recorded; that is the final closure decision of §12.
      - Nothing here claims ALV-N027 is complete.
- **Brief §12, tests and review route:**
  - The focused proof per item is in §2.
  - Frontend breadth (BR-7) is **not** done: it runs once after slice 8.
  - Backend breadth stays deferred to ALV-N028.
  - The owner walkthrough at the end is not yet done.

## 11. Cross-checks (for closure review)

- **Commits:** **23 commits** from `0610221` to `ba32440`, each with a `PROGRESS.md` entry tagged `CC-20261123-q4vn`. Revision 1 counted 21 at `336a4a5`; the two added since are `b1698a2` (the K2 plan freeze) and `ba32440` (the K2 record), and both carry the entry.
  - The commits that touch `src/` or `scripts/` are `a779147`, `d4fa161`, `9b4b2e0`, `016ee81`, `34f7860`, `204ed3b`, `9096369`, `4b25a92`, `465b05e`, `3fd756d` and `36eadde` (11, confirmed from `git show --name-only` over `798c020..ba32440`; the two added commits touch neither). All 23 commits include `PROGRESS.md`.
  - **79** `S8-*` review records are committed byte-unchanged in `.alveara/reviews/ALV-N027/` at `ba32440` (72 at `336a4a5`, plus R21–R27). They are immutable in git, so a hash table is omitted in this revision (optional per R22). It can be added if a later closure gate requires it.
- **Migration inventory:** pin 46; `THROW 51316` once and `THROW 51315` once (P5 in every campaign).
## 12. Closure record

**Decision:** closure decision **R29**, APPROVED FOR SLICE-LEVEL CLOSURE (2026-12-05), on revision 5 of this file, at HEAD `ba32440`. `origin/main` was `798c020`.

**Closed on:** the combined, separate evidence on source equivalent to `239a417`:
- campaign 3: P1–P8, backend 339/339, walkthroughs 100/100, F-157, chain PASS 44, K1, KG 10/10;
- the supplemental K3/K4 run: K3, and K4 191/33 with matching skips;
- the supplemental K2 run: **2801/2801, green**.

**Not changed by closure:**
- **No single campaign passed end to end.** Campaigns 1, 2 and 3 stay recorded as stopped. Campaign 3's K2 stays **2799/2801, not green**.
- **Carried out of slice 8 as open, tracked limitations (accepted by R29):**
  - **U-054** (client MFA enrolment test, two signatures);
  - **U-072** (client backup notification test; it stopped campaign 3);
  - **U-094** and **U-095** (server-built ISO dates; out of slice 8 scope);
  - **U-096** (W1 calendar data-load error in campaign 2, cause unknown; not recurred, not resolved).
- **ALV-N027 is not complete.** Still outstanding: the attempt handoff, the status files and ZIP, the `fullRegression: "DEFERRED_TO_ALV-N028"` record, BR-7, the owner walkthrough, and the final package review.
- **Also unchanged:** the frozen manifests, the campaign and supplemental evidence, the product code and the tests.

**At closure:** `main` is not pushed, and no checkpoint is made. Push, checkpoint and the `Test-Data/` archive each need a separate decision.

**The order (R23), with the steps done so far:**
1. **K2 plan review and freeze:** done (`b1698a2`, R24).
2. **K2 Go and the run:** done (Go R25; **2801/2801, green**).
3. **K2 result review and record:** done (R26; `ba32440`, R27).
4. **Final closure review:** done. Closure decision R29.
5. **A closure commit:** this commit, after its own commit review.
6. **Then, separately:** push, checkpoint, and the `Test-Data/` archive.

**Unchanged by any of the above:** ALV-N027's package-level work stays outstanding. That is the attempt handoff, the status files and ZIP, the `fullRegression: "DEFERRED_TO_ALV-N028"` record, BR-7, the owner walkthrough, and final review approval.
