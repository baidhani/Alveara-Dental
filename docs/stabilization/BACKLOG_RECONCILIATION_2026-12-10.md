# DentalKeep backlog reconciliation, 2026-12-10 (revision 5)

**Why this exists:** features you decided on fell out of the schedule. They were recorded in decision records and the findings list, but never given a story ID, plan item or status entry. This document lists every such item, and the other open obligations before the ALV-N028 freeze **identified in the records reviewed** (see "Not covered" below; it is not proof that nothing else exists). It was produced by two separate read-only checks:
- the implementation agent's own check;
- the reviewer's `DentalKeep_Release_Scope_Inventory_2026-12-10.md`.

Section 10 records the corrections across revisions. The reconciliation was based on read-only checks of project records. No tests were run.

**State while this is open:**
- ALV-N028 is `PLANNED` and **held**. No release candidate is frozen.
- origin/main is `0b3bcf9`. The local tip is `f8cf523`.
- The four ALV-N028 Step 0 commits are local only:
  - `68e0b42`: ALV-N030 obligations added to the regression ledger; C01-7 addressed.
  - `0094490`: U-105 fixed, 66 tests passed.
  - `17f8697`: U-106 fixed, 3 tests passed.
  - `f8cf523`: U-107 fixed, 27 tests passed.
- U-107, the export catalog fix, is a separate issue from U-019, the readable export policy.

**Sources checked:**

| Area | Files |
|---|---|
| Decision records | `docs/design/ALV-N027_OWNER_DECISION_RECORD.md`, `docs/design/ALV-N021_OWNER_DECISION_RECORD.md` (OD-33 to OD-37), `docs/design/ALV-N022_OWNER_DECISION_RECORD.md` |
| Proposals and architecture | `docs/design/ALV-N021_PLAN_CHANGE_PROPOSAL.md` (items 65b–65d), `docs/design/ALV-N027_PD-04_ACCOUNT_OWNER_AND_SETUP_ARCHITECTURE.md` (lines 35–62) |
| Findings | `docs/stabilization/UNASSIGNED_FINDINGS.md` (U-001 to U-107) |
| Disposition register | `docs/stabilization/DISPOSITION_REGISTER.json` (388 records, used as a reference index) |
| Plan and status | `GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, `.alveara/EXECUTION_STATUS.json` |
| Regression controls | `.alveara/PROGRAM_REGRESSION_LEDGER.md`, `docs/stabilization/TRACKED_EXCEPTIONS.json` |
| Reviews | `.alveara/reviews/ALV-N021/BRIEFING-R04.md`, `.alveara/reviews/ALV-N027/R02.md`, `.alveara/handoffs/ALV-N027/R02-evidence/OPEN_FINDINGS.md`, `.alveara/reviews/ALV-N029/R02.md`, `.alveara/reviews/ALV-N030/R02.md` |
| Deferral history | `docs/design/MANUAL_E2E_STABILIZATION_PLAN_R05.md` (line 21) |
| Code | `ReadableRecordLoader.Administrative.cs`, `PatientExportsController.cs`, `scripts/Invoke-AccumulatedChain.ps1`, `scripts/chain/Build-ChainEvidence.mjs`, `src/alveara-client/playwright.config.ts`, `PracticeOwnerNotice.tsx` |

**Not covered:**
- Older chat conversations. The records cannot show whether an issue was only ever discussed in chat.
- Review follow-ups that no record cites.
- Delivery evidence for every historical row of the disposition register.

**What you decide:** the last column of sections 1, 2, 3, 5 and 6. Allowed answers:
- **this release, before ALV-N028**;
- **later, with a story ID now**;
- **dropped**.

For each item, keep the original source, the date, your decision, the story ID, the dependencies and the proof.

---

## 1. Decided by you, never scheduled (no story ID, no plan item, no status entry)

| # | Feature | What you decided, and where | What happened | Your decision |
|---|---|---|---|---|
| 1 | **Guided Practice Setup wizard** | ALV-N027 decision record, Sequence, item 3 originally placed it after ALV-N027 and before release readiness (ALV-N028). The November 26 addendum retains the wizard and U-048 as later design stories and leaves their placement to the owner. Architecture: PD-04 document, lines 35–62 | Plan line 3860 (written in `ba82963`, 2026-11-24) calls it "a separate later story". The 2026-11-26 addendum's order omits it. The order in `f898b49` (2026-12-08; N027 → N033 → N029 → N028) omits it. Shipped instead: account setup, owner designation, and a dashboard notice saying the wizard comes later (`PracticeOwnerNotice.tsx` lines 18 and 103). No status record | |
| 2 | **Staff-profile story (U-048)** | ALV-N027 decision record, 2026-11-26 addendum: a separate story whose placement is for the owner to decide. Designing it with or before the wizard is the agent’s reading, to confirm in the brief | "Story ID to be assigned", never assigned. Findings row U-048 still `DEFERRED` | |
| 3 | **Replace appointment (OD-33)** | ALV-N021 decision record line 62. OD-36 (line 65) places it **after ALV-N029, before ALV-N028** | Its proposed ID `ALV-N030` was reused for the account story (`ba82963`). Review BRIEFING-R04 line 29 left it as a proposal. Never planned, not built | |
| 4 | **Front-desk confirmation reminders (OD-34)** | ALV-N021 decision record line 63. OD-36: before ALV-N028 | `ALV-N031` is **reserved for this feature** in the plan-change proposal (item 65c, line 22), but there is no active story in the plan or the status file. Not built. `f898b49` left this ID available for the appointment proposal when assigning MFA recovery to ALV-N033 | |
| 5 | **Late arrival and automatic no-show, with optional fee (OD-35)** | ALV-N021 decision record line 64. OD-36: before ALV-N028 | Proposed `ALV-N032` never entered the plan. Only manual no-show and late check-in logging exist | |

### Scope already recorded for these briefs

**Wizard (row 1):**
- Offered to the designated Practice Owner after first sign-in and password change.
- Uses the normal permission checks and the existing Practice Configuration.
- Steps, in order: practice information, locations and visit workflow; staff setup that creates the linked staff profile and account together; providers selected from eligible staff; operatories; appointment types; availability; review and final confirmation.
- Manual configuration stays available.
- If it goes in this release, it becomes an ALV-N028 dependency and part of the integrated coverage.

**Staff profile (row 2):**
- Proposed fields: first and last name, phone, optional email, emergency contact, date of birth and photo.
- You ruled out identification numbers.
- Address, employment dates and licensure were only suggestions for the brief.
- Still to decide: which fields the wizard requires and which stay in the staff story. Confirm the required fields, the migration and the access rules before building.

**Appointment work (rows 3–5, plan-change proposal items 65b–65d):**
- **Replace** keeps the original appointment, links the replacement to it in the audit trail, and runs as one transaction.
- **Reminders** go to the front desk and count practice business days.
- **No-show:**
  - late alert at 10 minutes, automatic no-show at 30 minutes;
  - the late notice goes to the front desk, office manager and provider;
  - the fee is off by default and uses a new no-show fee charge type;
  - only authorized billing users or the office manager may correct the fee, and they must give a reason.
- Detailed settings, transactions and audit acceptance are in the proposal.

**Who missed it:**
- OD-36 gave the reviewer the job of entering rows 3–5 into the plan.
- The later briefing review left them outside ALV-N021 as proposals.
- Neither the reviewer nor the agent reconciled them, and the agent missed the wizard when recommending to proceed toward ALV-N028.

---

## 2. Must be fixed or decided before any ALV-N028 freeze

| # | Item | Verified fact | Proposed handling | Your decision |
|---|---|---|---|---|
| 6 | **U-019: clinical document names in the patient's readable export (privacy)** | You assigned it to ALV-N028 (ALV-N027 decision record). Findings row still `UNASSIGNED`. No regression-ledger row. The readable-record action in `PatientExportsController.cs` checks only the export permission. `ReadableRecordLoader.Administrative.cs` (lines 16–17 and 37–38) loads every document name with no clinical classification filter. Source read; no live test run | Record your export policy. Add the ALV-N028 ledger obligation. Prove it with focused authorization and output tests. Scope: document metadata in the readable export only | |
| 7 | **22 release-blocking exceptions, all `OPEN`** (IDs in Appendix B) | `docs/stabilization/TRACKED_EXCEPTIONS.json`: all 22 are `blocking: true`, `status: OPEN`. Each exit condition needs **both** of these: (a) the owning story closed by independent review with its approved acceptance evidence; (b) its **tagged chain steps passing with no TRACKED_EXCEPTION result**. The owning stories (ALV-N020 to ALV-N024) are COMPLETE, so (a) may be met; (b) is unproven | Map each entry to the story evidence **and** the chain proof. Close an entry only when its full exit condition is met. List every entry the evidence doesn't support | |
| 8 | **The runner doesn't enforce "no open blockers"** | `Build-ChainEvidence.mjs` supports `--require-no-blocking` (line 76). `Invoke-AccumulatedChain.ps1` line 305 never passes it, so a stock pass doesn't prove the register is empty | Put strict mode and a register-agreement check into the frozen ALV-N028 contract. First prove, with a negative control, that it rejects an OPEN blocking entry | |
| 9 | **A real-backend spec can run in the mocked suite (C01-4)** | Ledger row C01-4 requires both `account-bootstrap-real-backend.spec.ts` and `server-states-real-backend.spec.ts` in `REAL_BACKEND_SPECS`. Only the first is there (`playwright.config.ts` line 12) | Add the second. Prove the mocked listing excludes both, and keep their real-backend coverage | |
| 10 | **ALV-N027 R02 review triage, required before the freeze** | The final review asks you to triage U-100–U-102 **and** the "retained 16" before the ALV-N028 contract is frozen. The 16 are U-055–U-061, U-064, U-065, U-069, U-070, U-073, U-074, U-077, U-080 and U-086. They mix product issues, tests and tooling | Record a decision for each, through sections 3, 5 and 6. Fix only what the approved release scope needs. Keep watch items and reliability outcomes separate | |
| 11 | **U-018 assignment mismatch** | You assigned U-018 (billing statements test flakiness) to ALV-N028. The findings row still says `UNASSIGNED` | The regression ledger mentions U-018 only in historical results (line 61). Correct the findings row and record an explicit ALV-N028 disposition and its actual result in the ALV-N028 run | |
| 12 | **U-103: five tables still open at 390 px** | The Staff table passed your recheck. The Archive table, the two Backup lists, the Availability table and the block-overlap notice are still open for 390 px checks in ALV-N028 | The ledger obligation **already exists** (regression ledger line 266, R02). Don't add a duplicate; keep the five checks open and verify them in the ALV-N028 visual run | |

---

## 3. You said "later" or "a separate story", never given an ID

| # | Item | Your ruling and source | Your decision |
|---|---|---|---|
| 13 | U-009: the Safety tab mixes alerts and clearances on one crowded page. Separate them and keep the summary | "Separate later design story" (ALV-N027 decision record) | |
| 14 | U-012: each treatment plan is one long card; replace it with a clearer internal layout | "Separate later design story" (same) | |
| 15 | U-032: a maintained city list for each practice country | "Its own later data-source story". Needs a licensing and update policy (same) | |
| 16 | U-033: Browse button for the backup folder | Excluded from ALV-N027. Needs its own security design, limited to approved server-side backup roots (same) | |
| 17 | D-04: one prescription workflow instead of the two entry paths (Prescriptions and Write a prescription) | Outside ALV-N027, own design (N27-1; disposition register) | |
| 18 | E-01: real tooth drawings in the odontogram (your idea) | Outside ALV-N027 (N27-1). No active story | |
| 19 | Tab counts and tab balance in the patient workspace | "A deferred story, after all current in-hand work" (addendum 2026-11-27). No follow-on story | |
| 20 | Patient "Summary" sub-tab | "Reconsidered after the full walkthrough" (same). The Patient tab currently opens on Details. **Your question "do we need it, and why" was never answered** (ALV-N027 decision record, 2026-11-27 open item 1, "answer pending"); the answer is owed to you | |
| 20a | Separate safety marker on the Clinical tab | **Dropped by you** (2026-11-27, open item 2): it would duplicate the patient-header safety strip, which is already visible on every workspace tab for roles with clinical-documentation access. Recorded for completeness; nothing to build | Dropped |
| 21 | Theme stored per user account instead of per browser | Per-browser stays the current decision; per-account was "a possible later step" (same) | |
| 22 | U-056: fold the eight document filters behind a Filters button, behaviour unchanged | "Wanted, in another story" (Amendment A4) | |
| 23 | U-057: confirmations for four immediate actions: outside-party activate/deactivate, account enable/disable, issuing a password reset, revoking sessions. One decision per action | "Another story or session" (Amendment A4) | |
| 24 | U-100: the Tab layout control stays in one place across patient workspace layouts | "New design story" (ALV-N027 R02 open findings); part of the item 10 triage | |
| 25 | U-101: a denser Details layout (Demographics and Contact) | Same | |
| 26 | U-102: side-menu: locked current-page group, Expand/Collapse all, styling | "New design story; revisit D-05" (same) | |

---

## 4. Deliberately deferred or limited (recorded decisions; keep these boundaries)

| Item | Status and decision | Source |
|---|---|---|
| ALV-N007: AI-assisted clinical documentation | **DEFERRED** with product-owner authorization, 2026-10-29. Reason recorded: non-AI deployment readiness comes first. (Revision 1 wrongly said no reason was recorded) | Commit `0a14b66`; `MANUAL_E2E_STABILIZATION_PLAN_R05.md` line 21; status file deferral fields |
| ALV-N012: AI-assisted search and summaries | Same as ALV-N007 | Same |
| F-105 / PD-12: checking medications against a reference list, and drug allergy-class checking | Deliberately deferred. It is a declared release limitation: clinical screens must not suggest that the absence of a direct-name warning means a drug is safe | ALV-N022 owner decision record; plan |
| F-091 / PD-09d: clinical meaning of a missing tooth | Still open; only the display was corrected | ALV-N021 decision record; plan |
| PD-06 / OD-37: hygienists editing allergies and medications | Escalated in ALV-N021; never resolved | ALV-N021 decision record lines 59–66 |

Decide whether the last three stay as recorded limits for this release or get story IDs.

---

## 5. No final owner ruling found in the records reviewed (product findings still `UNASSIGNED` or `OPEN`)

| # | Finding | In one line | Your decision |
|---|---|---|---|
| 27 | U-001 | The link-type field is labelled "Link to" and doesn't say what is linked | |
| 28 | U-002 | What should happen to the save/status line that stays stuck at the top of clinical screens | |
| 29 | U-003 | The note editor accepted typing before its saved text loaded, and the early text mixed with the saved note. **Reproduce the product behaviour with synthetic data before deciding.** Treat it as a possible product defect, not only a timing-sensitive test | |
| 30 | U-004 | Only Diagnosis links have a validated picker; plan, encounter and history links are free text | |
| 31 | U-005 | The "Linked records" list names records but doesn't open them | |
| 32 | U-006 | Who may edit the odontogram's condition-type list (a dentist can now) | |
| 33 | U-007 | Wording of Retire/Reactivate for condition types | |
| 34 | U-055 | What the unauthenticated health check (`GET /api/systemstatus`) reveals under different deployment settings; details could move to the admin screen | |
| 35 | U-058 | The Outside parties table overflows at 375 px (the page behind the side panel) | |
| 36 | U-069 | **Duplicate React keys** in the Calendar overlap/week view. A product defect; check it separately from the intermittent navigation failures (revision 1 wrongly listed it as a flaky test) | |
| 37 | U-094 | A server-built billing timeline sentence shows an ISO date whatever date format you've chosen. ALV-N027 R02 accepted it as non-blocking; still open for your triage | |
| 38 | U-095 | ISO dates in Safety and diagnosis display strings; same status as U-094 | |

---

## 6. Test reliability, tooling and watch items for ALV-N028

Complete the owner triage for the set in item 10 before the ALV-N028 contract freeze. Investigate U-054, U-065 and U-072 during regression preparation. Monitor U-096 and U-104 separately and record whether they recur. Keep the existing decisions for U-082, U-084 and U-085, and preserve the original outcomes of failed runs.

| Findings | Kind | Recorded disposition | Your decision |
|---|---|---|---|
| U-018 | Billing statements client test flakiness | Assigned by you to ALV-N028 (see item 11) | |
| U-041 | Earlier billing walkthrough failure | Assigned by you to ALV-N028; record the actual result | |
| U-054, U-065, U-072 | Flaky client tests (MFA enrollment, Backup Recovery, Backup Recovery notification) | ALV-N027 R02 requires them to be investigated while ALV-N028 is prepared | |
| U-059, U-070, U-077 | More flaky client tests (billing statement repeats, AuthContext revalidation, AppShell menu fallback) | Check the current tests and any overlap with fixes already made before counting them as separate failures | |
| U-060, U-061, U-064, U-073, U-074 | Intermittent real-backend failures (workspace permissions, diagnosis stale-correction, auth unsaved edits, Calendar drawer, practice configuration) | Treat as observations until evidence shows the cause | |
| U-096, U-104 | Watch items, kept separate: U-096 the Calendar NO-SHOW walkthrough failed to load; U-104 the 390 px dark Patient workspace failed to load in BR-7 attempt 1 | Causes not established | |
| U-080 | The form-presentation guard misses an unprotected consumer | Guard coverage | |
| U-082 | The form-presentation evidence document no longer matches its generator | Tooling | |
| U-086 | Cancelled requests (status 499) logged with the wrong classification | Observability | |
| U-084 | A reminder-delivery row records only the first recipient | You ruled: record only | |
| U-085 | A reminder link once failed to open the patient | Use the approved diagnostic, capturing only if it happens again | |

---

## 7. Records that need reconciliation with the evidence

Check each row against the applicable review and finding-specific evidence before updating it. U-103 has a confirmed Staff pass and five open checks at 390 px. The existing ALV-N028 ledger obligation covers those five checks (item 12).

**Nineteen rows still say "not yet story-approved" although ALV-N027 is approved.** Revision 1 said 17 and missed U-047 and U-053. The 19:
- U-013, U-014, U-023, U-024, U-028, U-029, U-030, U-031, U-034, U-035;
- U-043, U-044, U-047, U-052, U-053;
- U-097, U-098, U-099, U-103.

Notes on that list:
- U-097 to U-099 passed your recheck.
- U-103 passed for Staff only (see item 12).
- Four rows already carry your recheck notes next to the old wording.

**Assigned to a story that is now COMPLETE, but the row was never closed.** A COMPLETE story points to the evidence; it doesn't prove each finding was fixed. Check each one:
- U-008 (ALV-N026);
- U-011, U-015, U-016, U-017 (ALV-N025);
- U-045, U-046 (ALV-N027 and the account-setup sequence, ALV-N030-C01);
- U-050 (ALV-N030-C02).

**Already verified, nothing missing:**
- ALV-N029 was independently approved on R02 (8 of 9 criteria fully met). AC-6 is the accepted non-blocking Tile limitation.
- Admin-grantable permissions are COMPLETE in ALV-N017 and ALV-N018.

---

## 8. Already scheduled

| Story | Status | Note |
|---|---|---|
| ALV-N028: final integrated regression | PLANNED, **held** | Covers stages 0–14 and the applicable suites. The Stage 1 review comes before the frozen Stage 2 run. Focused approvals and old runs don't replace it. Needs sections 1, 2 and 4 settled first |
| ALV-N013: Windows install, upgrade, migrations, rollback | PLANNED, after ALV-N028 | Also holds the installed supervisor's exit-code 75 proof (ALV-N030 R02) |
| ALV-N014: security and privacy readiness | PLANNED, after ALV-N013 | |
| ALV-N008: production-candidate gate | PLANNED, last | |

---

## 9. How this happened, and the rule from now on

**How it happened:**
- More than once, "later story, ID to be assigned" was written instead of a story ID (rows 1 and 2).
- A proposed ID was reused for different work (row 3's `ALV-N030`).
- The MFA assignment in `f898b49` avoided reusing `ALV-N031` because the appointment proposal already used it. The reviewer’s OD-36 obligation to enter the appointment stories in the active plan remained open.
- OD-36 gave the reviewer the job of entering rows 3–5 into the plan. It was never done, and nobody checked.
- Completion was checked story by story. Nobody compared the list of stories against your decisions.

**The rule from now on:**
- Every request you approve gets a story ID, plan item and status entry the same day.
- Before any change to the order of stories, and before any freeze, all the sources listed above are checked against the plan again. Anything untracked comes to you first.
- The plan, the status file and the regression ledger must agree before anyone recommends a freeze.
- Responsibilities:
  - **Implementation agent:** keeps the records and links the work to its evidence.
  - **Independent reviewer:** checks those links and checks your approved decisions against the schedule.
  - **You:** decide release scope and policy.

---

## 10. Revision history

| Change | Where |
|---|---|
| Added: U-018 assignment mismatch | Item 11 |
| Added: U-103's five open tables | Item 12 |
| Added: the ALV-N027 R02 triage before the freeze (U-100–U-102 and the retained 16) | Item 10 |
| Added: F-105/PD-12, F-091/PD-09d and PD-06/OD-37 | Section 4 |
| Added: recorded scope for the wizard, staff profile and appointment briefs (plan-change proposal items 65b–65d) | Section 1 |
| Added: the U-019 controller and loader code facts | Item 6 |
| Added: the reviewer's unfulfilled OD-36 duty in the root cause | Section 9 |
| Added: the other-assignments list and verified completed work | Section 7 |
| Added: appendices of all 107 findings and all 22 exception IDs | Appendices A and B |
| Corrected: exception exit conditions also need tagged chain steps passing with no TRACKED_EXCEPTION | Item 7 |
| Corrected: stale rows are 19, not 17 (U-047 and U-053 added) | Section 7 |
| Corrected: ALV-N007 and ALV-N012 have a recorded reason and authorization | Section 4 |
| Corrected: U-069 is a product defect, not a flaky test | Item 36 |
| Corrected: U-003 needs a product reproduction | Item 29 |
| Corrected: the full four-action scope of U-057 | Item 23 |
| Added after the reviewer's revised inventory: the dropped Clinical-tab safety marker | Item 20a |
| Added (missed by both inventories): your unanswered "do we need it, and why" on the Summary sub-tab | Item 20 |
| Revision 3 (after the reviewer's check of revision 2): ALV-N031 is reserved, not taken; the U-103 ledger obligation already exists; U-018 needs an explicit ALV-N028 disposition; completeness claims limited to the records reviewed | Header, row 4, items 11, 12, section 5, section 9 |
| Added: dates for the plan’s later-story wording (`ba82963`, 2026-11-24) and the later sequence that omitted the wizard (`f898b49`, 2026-12-08) | Row 1 |
| Revision 4: clarified the owner’s placement decision and wizard scope, corrected the ALV-N031 history, and reconciled ALV-N028 triage, watch items and U-103 with the review and ledger | Rows 1, 2 and 4, sections 6, 7 and 9 |

---

## Appendix A. All 107 numbered findings

Status as recorded in the findings ledger, plus the checks above. This does not certify each historical fix.

| Finding | Subject | Status or next check |
|---|---|---|
| U-001 | Clinical link-type label | Unassigned (item 27) |
| U-002 | Sticky clinical save/status line | Unassigned (item 28) |
| U-003 | Note editor accepts input before saved text loads | Unassigned; product and test triage (item 29) |
| U-004 | Clinical link pickers for plan, encounter and history | Unassigned (item 30) |
| U-005 | Linked-record navigation | Unassigned (item 31) |
| U-006 | Odontogram condition-type editing permissions | Unassigned (item 32) |
| U-007 | Retire/reactivate wording for condition types | Unassigned (item 33) |
| U-008 | Dentist default document import permission | Assigned ALV-N026; check closure evidence |
| U-009 | Separate Safety alerts and clearances | Later design story (item 13) |
| U-010 | Nullable same-episode build warning | Resolved |
| U-011 | Follow-up responsible-person display name | Assigned ALV-N025; check evidence |
| U-012 | Internal layout of a treatment plan | Later design story (item 14) |
| U-013 | Receipt-replacement reason spacing | Fix recorded; stale wording |
| U-014 | Billing amount widths and limits | Fix recorded; stale wording |
| U-015 | Appointment merge guard after migration M6 | Assigned ALV-N025; check evidence |
| U-016 | Patient-merge trigger updates after schema changes | Assigned ALV-N025; check evidence |
| U-017 | Clearance document patient-merge guard | Assigned ALV-N025; check evidence |
| U-018 | Billing statements client test reliability | Assigned by you to ALV-N028; ledger mismatch (item 11) |
| U-019 | Clinical document names in readable export | Assigned by you to ALV-N028; ledger mismatch (item 6) |
| U-020 | New tables missing from export catalog | Resolved |
| U-021 | Patient-copy practice header failure state | Resolved |
| U-022 | PatientRecordOpens export classification | Resolved |
| U-023 | Missing-file download presentation | Fix recorded; stale wording |
| U-024 | Registration success shows internal patient ID | Fix recorded; stale wording |
| U-025 | Duplicate review labels | Resolved |
| U-026 | Merge survivor-swap wording | Resolved |
| U-027 | Field-by-field merge comparison | Resolved |
| U-028 | Theme the native file chooser | Fix recorded; stale wording |
| U-029 | Names for staff-profile and billing audit targets | Fix recorded; stale wording |
| U-030 | Office Manager permission-matrix visibility | Fix recorded; stale wording |
| U-031 | Referral/lab badge identifies and links cases | Fix recorded; stale wording |
| U-032 | Maintained city lists by country | Proposal; placement open (item 15) |
| U-033 | Backup folder picker | Deferred pending security design (item 16) |
| U-034 | Locations of export and clinical-copy actions | Fix recorded; stale wording |
| U-035 | Export and import status lines | Fix recorded; stale wording |
| U-036 | Migration inventory for four real-migrator classes | Resolved |
| U-037 | Date formatting build warnings | Resolved |
| U-038 | Office Manager acting on a front-desk account | Resolved |
| U-039 | Managed asset classes in export test fixtures | Resolved |
| U-040 | Auth walkthrough event filter selector | Resolved |
| U-041 | Earlier billing walkthrough failure | Assigned ALV-N028 |
| U-042 | Backup status locator in auth walkthrough | Resolved |
| U-043 | False unavailable banner during setup | Fix recorded; stale wording |
| U-044 | Low-contrast setup/sign-in links | Fix recorded; stale wording |
| U-045 | Dashboard placeholder | ALV-N027 dashboard recorded; reconcile row |
| U-046 | Add Practice Owner entry point and atomic creation | ALV-N027 / ALV-N030-C01; reconcile row |
| U-047 | Readable temporary passwords | Fix recorded; stale wording |
| U-048 | Expanded staff profiles | Deferred; no story ID (row 2) |
| U-049 | Initial Practice Owner must be an Administrator | Resolved |
| U-050 | MFA QR and enrollment guidance | ALV-N030-C02 delivered; reconcile row |
| U-051 | Administrator-assisted MFA recovery | Resolved (ALV-N033) |
| U-052 | MFA enrollment spacing | Fix recorded; stale wording |
| U-053 | Block administrator self-disable | Fix recorded; stale wording |
| U-054 | MFA enrollment client test reliability | ALV-N028 reliability investigation |
| U-055 | Anonymous health response disclosure | Unassigned (item 34) |
| U-056 | Collapse document filters | Separate story wanted (item 22) |
| U-057 | Confirmation for immediate actions | Deferred to separate work (item 23) |
| U-058 | Outside Parties overflow at 375 px | Unassigned (item 35) |
| U-059 | Billing statement test failures under repeat runs | Unassigned |
| U-060 | Patient workspace permissions intermittent load | Unassigned |
| U-061 | Diagnosis stale-correction intermittent confirmation | Unassigned |
| U-062 | Stale treatment-plan walkthrough expectations | Resolved |
| U-063 | Stale billing walkthrough expectations | Resolved |
| U-064 | Auth unsaved-edits navigation intermittent failure | Unassigned |
| U-065 | Backup Recovery client test reliability | ALV-N028 reliability investigation |
| U-066 | Billing-ledger client list timing | Resolved |
| U-067 | Stale last-admin and delegation walkthrough assertions | Resolved |
| U-068 | Stale patient data portability status selector | Resolved |
| U-069 | Duplicate React keys in Calendar overlap/week view | Unassigned; product defect (item 36) |
| U-070 | AuthContext revalidation timing | Unassigned |
| U-071 | Remainder of scheduling-panel inventory | Resolved |
| U-072 | Backup Recovery notification-test ambiguity | ALV-N028 reliability investigation |
| U-073 | Calendar drawer-step intermittent load | Unassigned |
| U-074 | Auth practice-configuration intermittent missing control | Unassigned |
| U-075 | Unknown API paths fell through to the SPA | Resolved |
| U-076 | Stale registration walkthrough | Resolved |
| U-077 | AppShell menu fallback intermittent failure | Unassigned |
| U-078 | Appointment unlink reason panel | Resolved |
| U-079 | Completion review reload race | Resolved |
| U-080 | Form presentation guard misses unprotected consumer | Unassigned |
| U-081 | Billing/document status test asserted no old status | Resolved |
| U-082 | Generated form evidence drift | Open tooling item |
| U-083 | Two missing migration inventory declarations | Resolved |
| U-084 | Reminder delivery keeps only the first recipient | Open; record only (your ruling) |
| U-085 | Reminder link intermittent patient-open failure | Open; capture only if it happens again |
| U-086 | Cancelled request log classification | Unassigned |
| U-087 | Configuration panel reload race | Resolved |
| U-088 | Chain setup assumed new accounts start disabled | Resolved |
| U-089 | Chain drawer selector drift | Resolved |
| U-090 | Staff specialty walkthrough changed from free text | Resolved |
| U-091 | DentalKeep compact brand mark | Resolved |
| U-092 | Stale self-disable policy tests | Resolved |
| U-093 | Stale billing payment method expectation | Test fixed; row keeps a review qualifier |
| U-094 | ISO date in server-built billing timeline text | Open; non-blocking reviewer limit (item 37) |
| U-095 | ISO dates in Safety and diagnosis strings | Open; non-blocking reviewer limit (item 38) |
| U-096 | Calendar NO-SHOW walkthrough failed to load | Open; separate ALV-N028 watch |
| U-097 | Editable selects appear read-only | Your recheck passed; stale wording |
| U-098 | Billing settings default status copy | Your recheck passed; stale wording |
| U-099 | Staff action-cell row divider | Your recheck passed; stale wording |
| U-100 | Stable Tab layout control location | Open (item 24) |
| U-101 | Denser Patient Details layout | Open (item 25) |
| U-102 | Side-menu grouping and expand/collapse | Open (item 26) |
| U-103 | Narrow Staff table and five related tables | Staff passed; five tables open at 390 px (item 12) |
| U-104 | Patient workspace load in narrow dark BR-7 cell | Open; separate ALV-N028 watch |
| U-105 | Stale backend ImportDocuments delegation test | Fixed; Step 0, 66/66 |
| U-106 | Stale PNG logo test | Fixed; Step 0, 3/3 |
| U-107 | MFA handoffs and user preferences export classification | Fixed; Step 0, 27/27 |

## Appendix B. Open release-blocking exception entries (all 22)

Each entry closes only when the owning story has approved acceptance evidence **and** its tagged chain steps pass with no TRACKED_EXCEPTION result.

| Evidence owner | OPEN blocking IDs |
|---|---|
| ALV-N020 | F-021, F-037, F-155, F-014 |
| ALV-N021 | F-107, F-118, F-053, F-061, F-071, F-059, F-063, F-065 |
| ALV-N022 | F-103, F-078, F-086, F-084, F-085, F-111 |
| ALV-N023 | F-185, F-188, F-221 |
| ALV-N024 | F-114 |

---

## 11. Owner decisions recorded

| Date | Decision | Effect |
|---|---|---|
| 2026-12-10 | **Approved: ALV-N034 (Guided Practice Setup wizard) and ALV-N035 (staff profiles, U-048) come before ALV-N028.** Uses the reviewer's ID numbering: ALV-N034 wizard, ALV-N035 staff profiles, ALV-N036 Replace Appointment (OD-33), ALV-N031 confirmation reminders (OD-34), ALV-N032 late arrival and automatic no-show (OD-35); later stories ALV-N037 to ALV-N045 | Pre-ALV-N028 order: staff-profile design with the wizard, wizard-needed profile fields first, ALV-N034 -> ALV-N035 remainder -> ALV-N036 -> ALV-N031 -> ALV-N032 -> ALV-N028 (the appointment order follows OD-36). Not yet in the plan, status file or regression ledger: waiting for a decision on who writes those entries |
| 2026-12-10 | **The agent writes the plan, status file and ledger entries; the independent reviewer checks them** | Written 2026-12-10 (uncommitted): plan items 65e, 65f, 65b, 65c, 65d and the later-stories table; ALV-N028 dependencies and preflight; status records; ledger section; findings rows U-048, U-018, U-019; decision-record addenda. Waiting for the reviewer's check |
| 2026-12-10 | **Revised order and estimate (owner Go):** ALV-N034 -> ALV-N035 -> ALV-N036 -> ALV-N031 -> ALV-N032 -> ALV-N028. The wizard uses the existing staff profile, so ALV-N035 has no Stage 1 and starts after the wizard closes (no overlap without explicit approval). Wizard is the week-one target; 16 to 20 working days for all five | Plan, status, ledger, findings row U-048, decision-record addenda and BUILD_STATE updated (uncommitted). Combined brief rev2; Part A (wizard) submitted for its own independent review; Part B reviewed separately |
| 2026-12-11 | **ALV-N028 preflight decisions OD-1 to OD-8 accepted** (`docs/design/ALV-N028_OWNER_DECISION_RECORD.md`), with Firefox added to OD-1 | Supported browsers Chrome, Edge and Firefox; story ids ALV-N046 to ALV-N050 approved (placement pending) |

## Revision 5 note (ALV-N028 preflight G0, 2026-12-11)

- Findings U-108 to U-114, recorded after this document, are handled in the ALV-N028 preflight: U-108 fixed in G5 (OD-3); U-109 to U-112 assigned to the preflight; U-113 in G4; U-114 closed as not a defect (owner check, 2026-12-11).
- The five stories ordered before ALV-N028 are closed: ALV-N034, ALV-N035, ALV-N036, ALV-N031 and ALV-N032 (each COMPLETE on focused proof, broad regression owed to ALV-N028).
- Owner decisions taken since revision 4: OD-1 to OD-8 (above) and the preflight proposal approval (`.alveara/reviews/ALV-N028/PREFLIGHT-R02.md`).
- Section 7's stale rows are reconciled in `docs/stabilization/UNASSIGNED_FINDINGS.md`; the before/after table is `docs/design/evidence/ALV-N028/g0/`.
- `origin/main` and the Step 0 state in revision 4 are historical; the push is still on hold.
