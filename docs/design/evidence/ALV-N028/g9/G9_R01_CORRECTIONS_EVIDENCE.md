# ALV-N028 preflight G9 - readiness review R01 corrections: evidence

Session CC-20261123-q4vn, 2026-12-13. Development runs only (PARTIAL, `-OnlyStage` wrapper); no qualifying run, no push. All 22 blocking exceptions stay OPEN.

## What R01 asked and what was done

| R01 item | Done |
|---|---|
| S00.0080 (S-01..S-08) and S00.0090 (E10) mapped to runner evidence, refused when absent | Manifest kind `RUNNER` with `runnerEvidence` and `requiredStages`; runner writes `runner-steps.json` (SCRIPTS, CREATE, CLEAN, CHECKPOINT, RESTORE, E10, SCAN-14E, TIMING-14F); `checkRun` refuses a missing file, a missing or repeated id |
| S03.0140 built | Patient workspace Appointments tab against the calendar data, API order, table rows, booking link, Brian's scope, 404 and 401 |
| Manifest summary | Recomputed by `summarize()` and validated on every check: 197 steps, BUILT 157, EXISTS_VERIFY 40 |
| TO_BUILD hidden by a partial selection | `checkRun` refuses any selected stage holding a TO_BUILD step, PARTIAL or FULL; negative controls in `chain-manifest.test.mjs` |
| R05 14.e and 14.f | `scripts/chain/ChainScan.mjs` (pure rules) + `chain/harness.ts` (every chain step scanned and timed); injected-violation tests `chain-scan.test.mjs` 7/7 and the Playwright self-test 3/3; runner steps SCAN-14E and TIMING-14F |
| U-121 | Self-tests updated to the current `Program.cs` and chain host; RESOLVED |
| U-123 (owner approval) | Nullable `RecordedSequence` from SQL sequence `HistoryRecordSequence` on the three history tables; triggers refuse NULL inserts and updates; legacy same-instant rows keep NULL and are flagged `sameInstantOrderUnknown`, never re-ordered; upgrade and rollback tested on a populated database; two simultaneous writers ordered |
| U-124 (owner ruling) | `POST /api/patients/search` (body, ViewPatientRecords, no-store); `GET ?q=` refused 400 `search_term_in_url`; search terms absent from logs (with a GET negative control showing they would be present); 14.e kept on, no exemption |

## Test results (this session)

- Fast node tests `tests/stabilization/*.mjs`: 118 pass, 0 fail, 1 skipped; `ChainManifest.mjs --check-specs` clean.
- Backend focused groups: HistoryRecord* 10/10; PatientSearchPrivacy 4/4; ExternalCase* 139/139; FollowUp* 138/138; PatientIdentity/Merge/AccessTrail updated tests pass; remaining merge group 130/132 - the 2 failures are U-125 (pre-existing, unassigned).
- Client: vitest on the 9 search-related files 189/189; `tsc -p tsconfig.app.json` clean; chain type-check clean.

## Development runs

| Run | Result | Cause |
|---|---|---|
| 68 `d4a4028b` | FAIL | 14.e found the patient name in `GET /api/patients?q=` (U-124), plus a Vite module path false positive (rule then limited to interactive requests) |
| 69 `92fb5943` | PASS 147, FAIL 8 | stage 9 still searched with `?q=` (fixed); S03.0140 expected more than one appointment for Alice - stage 3 books her once (fixed, see limit below); the rest followed from stage 9 |
| 70 `3ce700fc` | PASS 197, FAIL 3, SKIPPED 9 | S13.0100: 14.e finds raw reason codes on the audit log page (U-127, awaiting owner ruling); SCAN-14E and TIMING-14F fail because of that step |

The chain is therefore not clean: it is held by U-127 until the owner rules. Every other step passes, every runner step passes, and the U-123 order assertions (S10.0070, S11.0070) pass.

## Limits and findings

- S03.0140: Alice has one appointment in the chain, so the "upcoming first, then past" order is checked only for one row; the order rule itself is covered by the ALV-N027 tests.
- 14.f `LONG_OPERATIONS` is empty: no request is exempt from the 3 s budget.
- New findings: U-125 (merge-scope trigger gaps, pre-existing), U-126 (audit-log rows on the follow-up timeline use the machine clock), U-127 (raw codes on the audit log page).

## Second corrections (owner decisions 2026-12-13)

| Item | Done |
|---|---|
| U-127 (Option A) | `src/alveara-client/src/pages/auditCodeWords.ts`: the audit log page shows known reason codes in plain words; stored records unchanged; only whole known-code tokens replaced, so other text and unknown codes stay as stored. `AuditLogPage.u127.test.tsx` 4/4 (negative control: the raw code never reaches the screen); audit page tests 23/23 |
| U-125 | Migration `RepairMergeGuardDrift`: the merge stand-aside put back into `TR_Notifications_Guard`; 7 columns added to three merge scopes (Appointments.ReplacesAppointmentId, ReplaceRequestSha256; BillingEntries.AppointmentId; Notifications.RelatedAppointmentId, RelatedRangeFromDate, RelatedRangeToDate, RelatedAppointmentStartUtc) - the first report named 1 of the 7; the schema test now lists every gap. `PatientMergeGuardRepairTests` 2/2, `RepairMergeGuardDriftMigrationTests` 1/1 (populated Down/Up, Up repeatable), `PatientMergeSchemaTests` pass; merge and trigger group 113/113 (9 min 19 s) |
| U-126 | Assigned to ALV-N014 with U-122 |
| S03.0140 ordering | No existing test proved "then the most recent past": `PatientAppointmentsApiTests` only had upcoming appointments. Added `Upcoming_appointments_come_soonest_first_then_past_ones_most_recent_first` (3/3 in the class) and cited it with the existing soonest-first test in S03.0140 |

| Run | Result | Note |
|---|---|---|
| 71 `666e9a0d` | PASS 208, FAIL 1 | S13.0190 once: "Could not load the patient" for manager1 (U-128, watch; passed runs 60-68 and 72) |
| 72 `272b3a2e` | **PASS 209, FAIL 0, exit 0** | every runner step, SCAN-14E and TIMING-14F pass; partial development run, not qualifying |

## Readiness review R02 harness corrections (owner conditional Go, 2026-12-13)

Reviews recorded verbatim: `ALV-N028_G9_QUALIFYING_READINESS_R01.md`, `ALV-N028_G9_QUALIFYING_READINESS_R02.md` (this folder).

| R02 item | Cause | Correction | Proof |
|---|---|---|---|
| 1. SCRIPTS false pass (run 72: tests 0, PASS) | Absolute paths under the bracketed repository folder were read by `node --test` as glob patterns and matched nothing; the step judged the exit code only | The runner runs the two self-tests from the repository root with literal relative paths; `scripts/chain/ScriptsVerdict.mjs` passes only when exactly 9 tests ran and passed (zero tests, another count, a failure/skip/cancel, a missing file, a missing summary or a non-zero exit is FAIL); the step records `tests` and `expectedTests` | `chain-scripts-verdict.test.mjs` 4/4 (negative controls include run 72's own "tests 0, exit 0"); the runner's SCRIPTS block run alone from the bracketed path: `9 of 9 tests passed; tests 9; pass 9; fail 0; expected 9` |
| 2. 177 unread bodies uncounted | The harness only counted unreadable bodies. Run 72: 119 `GET /api/health` during the API stop (S14.0030, 72) and restart (S10.0110, 37) and other reads whose page had moved on ("No resource with given identifier"); 39 still unfinished when a step ended | Every unread body is classified (`classifyUnread`): request_failed, page_closed, discarded_by_navigation, empty_body, or **unexplained - which fails 14.e** (`unread_body` violation, path and status only); reads unfinished at the end of a step are classified the same way, never counted as scanned; each response is recorded once; the size probe is capped at 1 s (a dropped request never finishes - the self-test hung on it); the SCAN-14E summary reports the counts per class | `chain-scan.test.mjs` 9/9 (negative control: one unexplained body fails the step and the run summary); browser self-test 4/4 including a step that really drops bodies (4 classified discarded_by_navigation, 0 unexplained) |

Fast checks: stabilization tests 124 pass, 0 fail, 1 skipped; manifest check clean; every chain spec type-checks. No product change; 14.e and 14.f not weakened (an unexplained unread body is now a failure where it was silently counted before). No development chain rerun (owner: not required).
