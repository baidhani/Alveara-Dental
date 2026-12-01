# ALV-N027 Amendment A4 R03, slice F5: closure reconciliation

**F5 accepted and closed by the owner on 2026-11-30 at implementation commit `9e94f04`.** Documents only; no product change. Session CC-20261123-q4vn.

Every F5 row of Amendment A4 R03 §3 (`ALV-N027_AMENDMENT_A4_R03_S3-11_FORM_PRESENTATION.md`), plus the U-071 inventory correction, with its disposition, commit and evidence. Disposition values: **converted**, **already compliant**, **not applicable**, **corrected by U-071**, **intentionally outside scope**. Row numbers are those of `ALV-N027_FORM_INVENTORY.md`.

## Closing evidence (commit 9e94f04)

| Check | Result |
|---|---|
| Focused proof (Surface + Calendar, FlowBoard, PatientFlow, AppointmentReasonSteps, VisitReasonDialog) | 145/145 |
| Calendar real-backend walkthrough | 13/13 accepted rerun; the original 12/13 run is preserved as U-073 |
| Patient flow real-backend walkthrough | 12/12 |
| Visit board real-backend walkthrough | 18/18 |
| Full client unit suite | **2565/2568, not green**: U-054 accounts for two known MFA failures (`MfaEnrollmentRequired.test.tsx`); U-072 accounts for the known notification-delivery failure (`BackupRecoveryPage.test.tsx`) |
| Mocked Playwright | 171 passed, 33 skipped |
| Build | passed |

U-073 is an intermittent, not-reproduced observation (one wrong-page navigation in a calendar walkthrough; a rerun and three instrumented diagnostic runs passed). It is not a proven product defect. U-071 is handled. No additional F5 product changes are authorized unless later review finds a defect.

## Row dispositions

"Browser / unit" is copied from the part's PROGRESS.md entry. Parts 1–9 recorded walkthrough before/after counts and the unit files rather than a per-behaviour browser-versus-unit split; for those rows the column says so and no split is inferred here.

| Row | What | Disposition | Commit | Browser / unit evidence |
|---|---|---|---|---|
| 13 | Inactivate a patient | converted (dialog) | f8337ca (part 12) | Split recorded: browser-proven dialog flows; unit-only conflict Reload kept/gone/failed, busy, reason inside, focus |
| 16 | Dismiss a duplicate pair | converted (dialog), with the row 16 focus correction and U-025 wording | f8337ca (part 12) | As row 13 (same entry) |
| 25 | Calendar drawer: Cancel, Undo check-in, Keep despite blocked time | converted (drawer reason steps, D-5) | c4f4157 (part 13) | Split recorded in part 13 entry (browser-proven / unit-only lists) |
| 25 (U-071 a, b, c) | Calendar drawer: Reschedule, Change provider or room, Complete visit; inline Note discard protection | corrected by U-071 (drawer steps; Note joins the drawer's discard decision) | 9e94f04 (part 16) | Browser-proven: reschedule stored once at the intended time; Back/discard stores no reschedule or reassignment; provider change stored once with its reason; discarded unsaved Note stores nothing; completion stored once; completion unavailable/refused while checkout pending. Unit-only: same-tick change+Escape races, Keep editing exact values, busy blocking exits, Escape from the Complete step, focus fallbacks, shared surface focus rules |
| 28 | Visit board: Undo check-in and Keep reasons | converted (dialogs) | c4f4157 (part 13) | Split recorded in part 13 entry |
| 28b (U-071 d) | Visit board card: Complete visit confirmation | corrected by U-071 (board-owned ConfirmDialog) | 9e94f04 (part 16) | Browser-proven: dialog naming, decline changes nothing, completion stored once. Unit-only: two same-patient visits, focus to moved card/column/heading |
| 33 | Follow-up complete / cancel | converted (dialog) | 486d21d (part 1) | Walkthroughs follow-ups 8/8 → 8/8, work-queue 8/8 → 8/8; unit files listed; split not recorded |
| 38 | External case status move | converted (dialog) | 486d21d (part 1) | external-cases 9/9 → 9/9; split not recorded |
| 39 | Link a document (external case) | converted (dialog) | 486d21d (part 1) | external-cases REFERRAL step opens the dialog and checks it closes; split not recorded |
| 49 | Inactivate / reactivate a configuration record | already compliant (owner 2026-11-29: acts at once, no confirmation added where none existed) | 5447bd7 (part 2) | `ALV-N027_A4_F5_ROW_CLASSIFICATIONS.md` row 49 |
| 50 | Staff inactivation and unlink (login) | converted (shared confirmation dialog) | 5447bd7 (part 2) | New auth walkthrough step (auth 13/13 → 14/14); split not recorded |
| 58 | Procedure inactivate / reactivate | converted (dialog) | 5447bd7 (part 2) | procedures 8/8 → 8/8; split not recorded |
| 63 | Add a document category | converted (dialog) | f1c5cff (part 3) | documents 14/14 → 14/14; split not recorded |
| 65 | Block a file type | converted (dialog) | f1c5cff (part 3) | documents-library 13/13 → 13/13; split not recorded |
| 68 | Transfer Practice Owner | converted (dialog) | fbbb20d (part 14) | Split recorded (part 14 entry) |
| 74 | Remove an invalid policy row | converted (dialog) | fbbb20d (part 14) | Split recorded (part 14 entry) |
| 76 | Break-glass review | converted (dialog; result below "Opened for review") | fbbb20d (part 14) | Split recorded (part 14 entry) |
| 79b | Remove unreferenced stored files | converted (dialog) | b1ba5dc (part 15) | Split recorded (part 15 entry) |
| 81 | Recovery key (create, one-time display) | converted (two-step dialog) | b1ba5dc (part 15) | Split recorded (part 15 entry); secret never printed |
| 83 | Remove a restored copy (restore target) | converted (dialog) | b1ba5dc (part 15) | Split recorded (part 15 entry) |
| 85 | Clinical record status / entered in error | converted (dialog) | 42f423b (part 10) | Split recorded: browser-proven record status, entered in error; unit-only Reload outcomes, in-dialog conflict, dirty, busy |
| 86 | Encounter chart status / remove; start from a template | converted (dialog) | 42f423b (part 10) | Split recorded: browser-proven chart status, chart Remove, template |
| 89 | Void a vitals reading | converted (dialog) | 42f423b (part 10) | Split recorded: browser-proven vitals void |
| 94 | Diagnosis link | converted (dialog) | 3cd3c65 (part 4) | Walkthroughs 12/12/11/11 before and after (two converted-flow steps repaired on approval); split not recorded |
| 95 | Diagnosis reason steps | converted (dialog) | 3cd3c65 (part 4) | As row 94 |
| 97 | Odontogram finding withdraw | converted (dialog) | 3cd3c65 (part 4) | As row 94 |
| 99 | Condition type retire / reactivate | converted (dialog) | 3cd3c65 (part 4) | As row 94 |
| 101 | Link a perio chart | converted (dialog) | 18a84ce (part 11) | Split recorded: browser-proven link via dialog; unit-only dirty, failure, busy |
| 102 | Discard a perio chart in progress | converted (dialog) | 18a84ce (part 11) | Split recorded: browser-proven Keep charting, Escape, Discard; unit-only discard failure and retry, Reload outcomes |
| 104 | Safety alert resolve / reopen | converted (dialog) | ee7705b (part 5) | safety 11/11 → 11/11 with dialog assertions; unit Safety tests; split not recorded |
| 106 | Clearance receive / attach / resolve / cancel | converted (dialog) | ee7705b (part 5) | As row 104 |
| 112 | Treatment plan rename | converted (dialog) | d8604d8 (part 6) | Walkthroughs unchanged plus dialog assertions; split not recorded |
| 114 | Treatment plan reference code | converted (dialog) | d8604d8 (part 6) | As row 112 |
| 115 | Procedure answers | converted (dialog) | 502a60d (part 7) | Walkthroughs 11/11, 7/7→8/8, 11/11, 8/8; split not recorded |
| 116 | Plan / procedure withdrawal | converted (dialog) | d8604d8 (part 6) | As row 112 |
| 117 | Whole-plan answers | converted (dialog) | 502a60d (part 7) | As row 115 |
| 118 | Appointment link / unlink | converted (dialog) | 502a60d (part 7) | New browser proof LINK AND UNLINK (treatment-plan-integrity); split otherwise not recorded |
| 122 | Choose the plan for an old reference | converted (dialog) | 502a60d (part 7) | As row 115 |
| 126 | Document inactivation | converted (dialog) | f1c5cff (part 3) | As row 63 |
| 127 | Start a form | converted (dialog) | 9f1b747 (part 9) | forms 10/10 → 11/11 (new DISCARD step); split not recorded |
| 130 | Void a signed form / discard a draft | converted (dialog), after the owner-approved in-place Reload correction | ea500f0 (correction), 9f1b747 (part 9) | Reload outcomes unit-proven (`PatientForms.test.tsx`); `ALV-N027_A4_F5_ROW_CLASSIFICATIONS.md` row 130 |
| 138 | Reverse a ledger entry | converted (dialog) | 2defef2 (part 8) | Split not recorded; two walkthrough steps updated before the run |
| 139 | Void a receipt or statement | not applicable (no void action exists; immutable replacement flow) | 2defef2 (part 8, classification) | `ALV-N027_A4_F5_ROW_CLASSIFICATIONS.md` row 139 |

Shared, not a row: the dialog message routing refactor (694ee6e, behaviour-preserving) and the Surface focus-after-Discard repair (9e94f04; the defect was already present in the part 13 Cancel step, c4f4157).

## Intentionally outside F5 scope

- Rows of other slices (F2, F3, F4, F6) and the rows A4 R03 §3 excludes (107, 108 under D-04, 100 charting, 124 kept inline; U-056 belongs to another story).
- Open findings disclosed during F5 and not assigned: U-054, U-070, U-072, U-073.

## Count

40 numbered F5 rows of §3 (114–118 counted individually) plus row 25's reason steps: 39 converted (38 numbered rows and row 25's reasons), 1 already compliant (49), 1 not applicable (139); the U-071 correction adds row 25 a/b/c and row 28b. No row deferred.
