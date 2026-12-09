# ALV-N027 R02: acceptance evidence

Source of the five items: execution plan v4 item 64 (quoted exactly in R01's `ACCEPTANCE_EVIDENCE.md`, unchanged). Review R01 (`.alveara/reviews/ALV-N027/R01.md`) accepted AC-2 and AC-3 and required changes for AC-1, AC-4 and AC-5. This file supersedes R01's mapping for R02; R01's file and its 1/5 snapshot are unchanged.

## Verdicts

| # | Item | R02 verdict | Basis |
|---|---|---|---|
| AC-1 | all mapped corrections | **Supported; scope determination pending reviewer disposition** | Every brief section 4 item has an outcome and a recorded proof (table below). U-052's missing proof closed in R02. Open limitation: the five U-103 tables are determined to be outside the frozen scope (reviewer to accept). |
| AC-2 | messages are not clinical documentation | **Accepted by review R01** | `docs/NOTIFICATIONS.md`; `MessageService.cs` send path; `NotificationApiTests` 24/24, `MessageReadContractTests` 8/8 (slice 5) |
| AC-3 | PD-31, PD-34, PD-37 before dependent behaviour | **Accepted by review R01** | Owner decision record and the approved brief precede the code |
| AC-4 | DentalKeep identity | **Supported; residual coverage gap pending reviewer disposition** | U-091 fixed (`DK`, the design direction approved in R137; component test failed against `AD`, passes on `57ca6fd`). Historical BR-7 screenshots (on `35f475b`, showing the old `AD`) verified the sign-in page and every signed-in matrix page otherwise consistent. Static search: no user-facing "Alveara" text in client pages, `index.html` or the new print templates. Gap: no rendered screenshot of `DK`; screens outside the 10 matrix pages covered by the static search only. |
| AC-5 | R05 stages 11 and 12, cases 9.01-10.05 and 12.01-12.03 | **Supported** | All 15 cases map to an exact assertion with a recorded pass (table below); the chain is not cited |

**Proposed tally: 3 of 5 passed** (AC-2, AC-3, AC-5). AC-1 and AC-4 are supported but each carries an item only the reviewer can dispose of (the U-103 scope determination; the identity coverage gap), so they are not counted, following review R01's rule for limits.

## AC-1: every brief section 4 item, its outcome and its proof

### Slices 1-4 (no slice closure table existed; built here from commits and test files)

| Id | Finding | Required | Commit | Outcome | Proof (test that names the finding) | Gap |
|---|---|---|---|---|---|---|
| N27-S1-01 | U-023 | U+C+B | `02250d9` | Done: one content path for open and download | C `DocumentsPanel.test.tsx`; B/W `documents-library-real-backend.spec.ts` | U: none; the change was client-only (`02250d9` touches only client files and specs), so the server requirement is not applicable - stated for the reviewer |
| N27-S1-02 | U-043 | U+C | `82e07c1` | Done: health answers in every startup mode | U `StartupModeTests.cs`; C `App.disconnected.test.tsx` | - |
| N27-S1-03 | U-053 | U+C | `091770c`, `718078b`, `a774815` | Done: no self-disable, any role | U `AccountSafetyTests.cs`; C `AdminUserDetailPage.test.tsx`, `AdminUsersPage.test.tsx`; W `permission-policy-real-backend` | - |
| N27-S1-04 | U-047 | U | `1cafaf0`..`727cac0` (A1, A2) | Done: Adjective-Noun-NNN, 240 h expiry, reissue | U `StaffMemberAndOwnerTests.cs` and others; W `auth`, `account-bootstrap`; focused 23/23 server, 51/51 client (`d34e394`) | - |
| N27-S1-05 | U-052 | C+B | `b4bba77` | Done: MFA page spacing (CSS only) | R02: C `MfaSettingsPage.test.tsx` "renders inside the alv-mfa-page container..." (12/12); B `e2e/mfa-page-spacing.spec.ts` 4/4, 16/12/16 px; negative control 0/8/0 px failed 4/4 | closed in R02 (`57ca6fd`) |
| N27-S1-06 | F-018 | C | `b4bba77` | Done: Back to users | C `AdminUserDetailPage.test.tsx` | - |
| N27-S1-07 | F-016 | closure note | `727cac0` (note) | Delivered by ALV-N030; residue F-018 only | none required | - |
| N27-S2-01 | F-096, F-176, F-194, D-01 | C+B | `3463033` | Done: themed input/select/textarea/button | C `linkContrast`, `buttonContrast`, `useAppTheme` tests; B matrix tests 1, 10 | - |
| N27-S2-02 | F-139, F-167, F-168 | C+B | `3463033` | Done: tabs, banner tokens | C `linkContrast.test.ts`; B matrix tests 3, 4 | - |
| N27-S2-03 | U-044 | B | `3463033` | Done: link contrast AA | B matrix tests 2, 3 | - |
| N27-S2-04 | U-028 | B | `3463033` | Done: file input | B matrix test 6 | - |
| N27-S2-05 | U-035 | C+B | `cce1298` | Done: plain status lines | C `PatientPortabilityScreens.test.tsx`; B matrix tests 6, 7 | - |
| N27-S2-06 | U-013, U-014 | B | `9fa5279`, `1ecbef5` | Done: bounded money boxes, refused on save | B matrix test 8; C `moneyInput.test.ts`, `BillingLedgerPanel.test.tsx` | - |
| N27-S2-07 | F-075 | C | `46c8766` | Done: busy pattern | C `ConfigEntityPanel.test.tsx`; B matrix tests 8, 10 | - |
| N27-S2-08 | F-019 | C | `46c8766` (+ U-097 `35f475b`) | Done: read-only style; selects excluded | C `FormField.test.tsx`; B matrix test 5 | - |
| N27-S2-09 | F-020 | C | `46c8766` | Done: form scrolled into view and focused | C `ConfigEntityPanel.test.tsx`; B matrix test 5 | - |
| N27-S2-10 | D-02 | C+B | `3463033` | Done: one tab pattern | C `patientWorkspaceContrast.test.ts`; B matrix test 7 | - |
| N27-S2-11 | F-213, F-215 | C+B | `f696533` | Done: sticky header, non-default cells | C `PermissionPolicyScreens.test.tsx`; B matrix test 9 | - |
| N27-S2-12 | F-161 | B | `2f94c91`, `e0a4730` | Done: narrow Menu button | B matrix test 3 | - |
| N27-S2-13 | F-162, F-163 | B recheck | `5dfe4a1`, `a8a1f80`, `0ce2a8c` | F-162 reproduced and fixed (table scroll regions); F-163 rechecked | B matrix tests 3, 7; W `patient-workspace` | - |
| N27-S3-01 | F-008, U-045 | C+B | `e425a6d` (Amendment A3 R02) | Done: real dashboard | C `DashboardPage.test.tsx`; U `MessageUnreadFilterTests.cs`; B matrix test 3; `shell.spec.ts` | - |
| N27-S3-02 | U-046 | C+U | `1543c71` | Done: Add Practice Owner action | U `PracticeOwnerCreationTests.cs`; C `AddPracticeOwnerPanel.test.tsx` | - |
| N27-S3-03 | F-034 | C | `dde9677` | Done: patient bar hidden by context | C `patientBarRoutes.test.ts` | - |
| N27-S3-04 | F-035 | C | `dde9677` | Done | C `patientBarRoutes.test.ts` | - |
| N27-S3-05 | D-05 | C | `d119965` | Done: frozen grouped menu | C `AppShell.menuGroups.test.tsx` | U-102 (new design question on D-05) |
| N27-S3-06 | F-022, F-031, F-159, O-G1b | C+U | survey: ADDRESSED by ALV-N026; confirmed | Confirmed: System Status administrator-only | U `SystemStatusAdminAccessTests.cs`, `DefaultMenuPermissionsFixtureTests.cs`; C `AppShell.menuPerRole.test.tsx` | no ALV-N027 commit names these ids - state as "confirmed, already addressed" |
| N27-S3-07 | O-G1a | C | `78be778` | Done: permission named in words | C `RequireAnyPermission.test.tsx`, `PermissionDenied.test.tsx` | - |
| N27-S3-08 | F-158 | U+C | `79dac50` | Done: `GET /api/reports/providers` | U `ReportProvidersApiTests.cs` | C `pages/reports/ReportsHubPage.test.tsx` (the report filter calls `/api/reports/providers`; the test covers that call, including a 403 refusal; K2) |
| N27-S3-09 | D-07 + owner grouping | C (every role x layout) + B | `ada1c91` | Done: workspace grouping | C `workspaceLayouts.test.ts`, `PatientWorkspace.grouping.test.tsx`; W `patient-workspace` | - |
| N27-S3-10 | tab-layout selector | U+C | `b5d0e10` | Done: `UserPreferences` | U `UserPreferencesApiTests.cs` | C `PatientWorkspace.grouping.test.tsx` (the tab-layout selector; K2); U-100 is a new design request |
| N27-S3-11 | D-08 | C | Amendment A4 (F1-F7) | Done: form presentation | A4 closure `AMENDMENT-A4-F7-CLOSURE-R01`; `ALV-N027_FORM_PRESENTATION_EVIDENCE.md`; F7 40/40 (`07ea81c`) | - |
| N27-S3-12 | F-083 | U+C | `b74a97a`, `ada1c91` | Done: patient appointments, soonest first | U `PatientAppointmentsApiTests.cs`; C `App.patientWorkspaceRoutes.test.tsx` | - |
| N27-S3-13 | F-200 | C | `cda57b8` | Done: Go to links, `?tab=` | C `ConfigurationHubPage.test.tsx`, `goToLinks.test.tsx` | - |
| N27-S3-14 | F-160 | C | `f73bc79` | Done: Not found batch page | C `ImportBatchPage.test.tsx` | - |
| N27-S3-15 | U-034 | C | `ada1c91` | Done | C `PatientWorkspace.grouping.test.tsx` | - |
| N27-S3-16 | U-024 | C | `0c9c868` | Done: MRN only | C `PatientRegistrationPage.test.tsx`; W `patient-registration` | - |
| N27-S3-17 | U-029 | U | `fea5862` | Done | U `AuditLogApiTests.cs`; C `AuditLogPage.kind.test.ts` | - |
| N27-S3-18 | U-030 | C | `ccf3f57` | Done | C `PermissionPolicyScreens.test.tsx` | - |
| N27-S3-19 | U-031 | C | `4982219` | Done | C `DocumentsPanel.test.tsx`; U `ExternalCaseApiTests.cs` | - |
| N27-S4-01 | D-09 | C+B | `ca1f459` | Done: Billing sub-tabs | `ALV-N027_S4_PART1_EVIDENCE.md`; C `BillingSections.test.tsx`; W `billing` | - |
| N27-S4-02 | F-193 | U+C | `bac16ea`, `2d750de` | Done: Billing settings page | `ALV-N027_S4_PART2_EVIDENCE.md`; W `billing-ledger` | - |
| N27-S4-03 | D-10 | U+C | `f28c20c` (Addendum 01) | Done: read-only Guarantor account, MRN | `ALV-N027_S4_PART3_EVIDENCE.md` | - |

**Recorded runs (R138 P5):** every client test file named above existed at `b1698a2` and passed in the supplemental K2 run (207/207 files, 2801/2801; the tree held exactly 207 vitest files). Files changed in `35f475b` passed in its V1 run (184/184). Server classes: AccountSafetyTests and StaffMemberAndOwnerTests (S6 final verification); UserPreferencesApiTests (S8); AuditLogApiTests, ExternalCaseApiTests, MessageUnreadFilterTests (S5); PracticeOwnerCreationTests 21/21, DefaultMenuPermissionsFixtureTests + SystemStatusAdminAccessTests 10/10, ReportProvidersApiTests 2/2, PatientAppointmentsApiTests 2/2 (slice 3 focused runs, PROGRESS). StartupModeTests (U-043): only a pre-ALV-N027 record; the U-043 client test ran in K2. Browser (B) proof: slice 2 matrix tests by number, last passed in final-tree BR-7 attempt 2 (`52b3daf`, X 10/10). S3-08 and S3-10 client proof: `ReportsHubPage.test.tsx` and `PatientWorkspace.grouping.test.tsx` (both in K2).

### Slices 5-8 and A4 (existing per-item tables, reused unchanged)

| Range | Source table | Result |
|---|---|---|
| N27-S5-01..16 | `ALV-N027_S5_CLOSURE_RECONCILIATION.md` section 2 | 14 Done; S5-09 not reproduced (owner ruling, tests only); S5-16 recorded decision. "Every required proof code is delivered." Closure review R01 |
| N27-S6-01..12 | `ALV-N027_S6_CLOSURE_RECONCILIATION.md` | 10 Done (S6-04, S6-09 U-025 already fixed in A4); S6-06 per Amendment 01; S6-07 recorded decision. Closure review R03 |
| N27-S7-01..05 | `ALV-N027_S7_CLOSURE_RECONCILIATION.md` | S7-01, 02, 04 Done; S7-03 (F-157) not reproduced, no change; S7-05 no discrepancy. Closure review R04 |
| N27-S8-01 (S8-a..f) | `ALV-N027_S8_CLOSURE_RECONCILIATION.md` | all Done; closure decision R29 |
| N27-X-01 | brief section 4 | D-04, E-01 out of scope (owner ruling N27-1); register note |

### Open findings that intersect the frozen scope

| Finding | In frozen scope? | Basis | Proposed disposition |
|---|---|---|---|
| U-103, Staff | Yes | `ConfigEntityPanel` is a slice 2/6 surface | Fixed, owner recheck passed |
| U-103, five tables (`ArchivePanel`, `BackupLists` x2, `AvailabilityTab`, `BlockOverlapNotice`) | **No** | Slice 2's table rule was "recheck F-162/F-163, fixed only if they reproduce" (brief slice 2). None of the five pages is in the frozen 10-page matrix, and none was observed failing | Out of frozen scope: record as an explicit limitation; carry as a check in ALV-N028's visual run (or a small follow-up) |
| U-094, U-095 | No | Outside the enumerated slice 8 client-formatted date scope (S8 closure) | Follow-up date-format story (owner) |
| U-100, U-101, U-102 | No | New owner design requests from the walkthrough | New design story |
| U-091 | Bears on AC-4, not a section 4 item | Excluded from slice 6 Part E | Fixed in R02 (`57ca6fd`), see AC-4 |
| U-052 proof gap | Yes (N27-S1-05) | Required C+B | Closed in R02 (P1) |

---

## AC-4: DentalKeep identity (detail)

- **New proof (R02, `57ca6fd`):** `AppShell.menuGroups.test.tsx` "ALV-N027 (U-091): the compact brand mark reads DK, the product's initials, next to DentalKeep": asserts the mark text `DK`, that the DentalKeep text element follows it, and that no `AD` text remains. Negative: failed against `AD` (Expected "DK", Received "AD"). After: 10/10; `tsc` exit 0.
- **Historical captures (BR-7 attempt 2, tree `35f475b`, `docs/design/evidence/ALV-N027_BR7_FINAL/attempt-2/br7-final-run-2/X-matrix/`):** reviewed `01-sign-in-1280-light.png` (DentalKeep logo and wording) and `03-dashboard-1280-light.png` (sidebar `AD` + "DentalKeep / APPLICATION"; the `AD` is what R02 changed). These images pre-date `DK` and are not proof of it.
- **Static search (on `57ca6fd` source):** `index.html` title "DentalKeep"; no user-facing "Alveara" in `src/**/*.tsx` or the five new print-template versions; remaining "alveara" strings are internal storage keys, event names and a CSS comment.
- **Residual gap:** no browser capture of `DK`; screens outside the 10 matrix pages and printed output are covered by the static search only. A focused proposal, if the reviewer wants one: one mocked-browser screenshot of the shell at 1280 px in both themes.

## AC-5: R05 stages 11 and 12, cases 9.01-10.05 and 12.01-12.03

Walkthrough runs on record: slice 5 final verification (`ALV-N027_S5_CLOSURE_RECONCILIATION.md`): W1 notifications 13/13, W3 follow-ups 10/10, W4 work-queue 8/8, W5 external-cases 10/10; slice 8 campaign 3: W3 reports 8/8, W8 external-cases 10/10; slice 5 backend 474/474 includes `NotificationApiTests`, `MessageReadContractTests`, `WorkQueueApiTests`, `ExternalCaseApiTests`, `ExternalCaseServiceTests`; slice 7 includes `ReportReconciliationTests`.

| Case | R05 expected outcome | Evidence (exact test) | Last recorded pass | Verdict |
|---|---|---|---|---|
| 9.01 | recall interval saved and shown | W `work-queue` "TURN ON: the office manager checks the numbers, turns recall on..." (interval field) | S5 W4 8/8 | **Supported** (R138: + C `WorkQueueScreens.test.tsx` "says whether automatic recall is on, shows every number..." shows the stored 180; K2) |
| 9.02 | follow-up with due date and owner appears in My follow-ups for that owner | W `follow-ups` "CREATE" and "REMINDER"; U `WorkQueueApiTests.Each_filter_shows_exactly_its_own_open_tasks` | S5 W3 10/10; S5 backend | **Supported** (R138 P4: U `FollowUpApiTests.Open_tasks_are_listed_for_the_patient_and_for_the_responsible_person_due_first_and_closed_ones_on_request` `/api/follow-ups/mine` 3 vs 0, S5 27/27; C `FollowUpScreens.test.tsx` "lists what the person is responsible for..." ("My follow-ups"), K2) |
| 9.03 | completion keeps history across reload | W `follow-ups` "COMPLETE: ... the history says who did what and when"; "STALE" (reload) | S5 W3 | Supported |
| 9.04 | work-queue filters by owner, status, due date | U `WorkQueueApiTests` (`Each_filter_shows_exactly_its_own_open_tasks`, `The_due_soon_window_follows_the_practice_setting...`, `A_filter_value_that_means_nothing_is_refused...`) | S5 backend 474/474 | **Supported** (API level; the browser shows the filter chips in C `WorkQueueScreens.test.tsx`) |
| 9.05 | lab and specialist added and listed; duplicate names refused | W `external-cases` "PARTIES"; U `ExternalCaseApiTests` (line 164, `party_exists` 409), `ExternalCaseServiceTests` (line 69) | S5 W5, campaign 3 W8; S5 backend | Supported |
| 9.06 | referral and lab case link a document; timeline shows each step | W `external-cases` "REFERRAL ... links the radiograph", "LAB", "SLICE 5 PART E" | S5 W5; campaign 3 W8 | Supported |
| 9.07 | valid moves accepted; invalid jump refused or not offered | W `external-cases` "LAB" (out, back, remake); "COMPLETE" (finished case has no Edit); U `ExternalCaseServiceTests.A_move_the_rules_do_not_allow_an_unknown_status_and_a_bad_date_are_refused_and_store_nothing` | S5 backend; W8 | Supported |
| 10.01 | a due follow-up creates exactly one notification | W `follow-ups` "REMINDER"; N27-S5-13 (C: one notice per task and due time) | S5 W3 | **Supported** (R138: U `FollowUpReminderJobTests` one job per task, due time and channel; delivered once; rerun changes nothing; S5 15/15) |
| 10.02 | mark read persists across reload; counts refresh immediately (F-134) | N27-S5-01 (C, W); W `notifications` "SLICE 5 PART B ... the bell follows the page at once", "HISTORY"; U `NotificationApiTests` | S5 W1 13/13 | **Supported** (R138: the walkthrough polls the server unread count to 0 after Mark all read - stored state - and the bell shows 0 within 5 s) |
| 10.03 | message readable; no more patient detail than the role may see | W `notifications` "RECEIPT", "LINK: a patient link resolves through the server"; AC-2 review basis | S5 W1 | Supported |
| 10.04 | notification history lists deliveries without patient content | W `notifications` "HISTORY: ... administrator's metadata history without any text"; U `NotificationApiTests.A_notification_list_never_carries_the_subject_or_the_body...` | S5 W1; S5 backend | Supported |
| 10.05 | break-glass needs a reason and is audited | W `notifications` "BREAK-GLASS: one message opens only with a reason and a confirmation, every attempt is audited, and no text reaches the audit log", "BREAK-GLASS DIALOG" | S5 W1 | Supported |
| 12.01 | each permitted report loads with a clear empty state | W `reports` "ACCESS", "HONEST STATES: nothing to report..." | campaign 3 W3 8/8 | Supported |
| 12.02 | report totals equal the transactions | N27-S7-05 `ReportReconciliationTests` (no discrepancy); W `reports` "SCHEDULE ... equal an independent SQL count", "COLLECTIONS: money equals the ledger" | S7 verification; campaign 3 W3 | Supported |
| 12.03 | empty range shows zero not error; reversed range refused | W `reports` "HONEST STATES" (empty range); U `OperationalReportsApiTests` (`invalid_range`, 400) | W3 campaign 3 (`reports` 8/8); **R138 P3: `OperationalReportsApiTests` 4/4 on the R02 working tree, including `A_bad_request_gets_a_stable_code_and_a_malformed_id_is_a_plain_400` (400 `invalid_range` for from=2030-01-16&to=2030-01-14)** | **Supported** (R138 P3: `OperationalReportsApiTests` 4/4 on the R02 working tree, including the `invalid_range` assertion) |
| Stage 11 | the stage as a whole | the 12 cases above | - | covered case by case |
| Stage 12 | the stage as a whole | 12.01-12.03 above (12.04 belongs to stage 13) | - | covered case by case |

Cross-cutting accessibility/usability: BR-7 attempt 2 X (90 axe entries clean, 0 px overflow), slice 2 matrix, and the axe tests inside W `follow-ups`, `notifications` ("ACCESSIBILITY ... both themes").

The accumulated chain (campaign 3, PASS 44) is **not** cited for stages 11 or 12 (review R01).

---
