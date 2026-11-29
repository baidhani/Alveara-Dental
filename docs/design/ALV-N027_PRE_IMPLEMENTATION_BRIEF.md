# ALV-N027 pre-implementation brief (revision 3): messaging, follow-ups, reports, navigation, configuration, billing presentation and onboarding

**Story:** ALV-N027, plan item 64 (R05 PKG-13 and PKG-14). **Session:** `CC-20261123-q4vn`. **Date:** 2026-11-27.

**Base:** `f08fbe6`, plus the uncommitted decision-record addenda, which are committed with this revision. origin/main is `959b457`.

**Prior rounds:**
- `.alveara/reviews/ALV-N027/BRIEFING-R01.md` (CHANGES_REQUIRED, BR-1 to BR-8), answered by revision 2.
- `.alveara/reviews/ALV-N027/BRIEFING-R02.md` (CHANGES_REQUIRED, BR2-1 to BR2-4 and the U-047 owner note), answered by **revision 3**. Revision 3 changes only those points (section 0a).

**Sources:**
- `docs/design/ALV-N027_FINDING_SURVEY.md`;
- `docs/design/ALV-N027_OWNER_DECISION_RECORD.md`, with all of its addenda (2026-11-26 and 2026-11-27);
- R05 plan lines 436-515;
- the 70 PKG-13/14 rows of `docs/stabilization/DISPOSITION_REGISTER.json`;
- `docs/stabilization/UNASSIGNED_FINDINGS.md`;
- the ALV-N024 owner decision record (F-193).

> **Marking rule (owner instruction, 2026-11-27).**
> - **What is marked:** every point the owner selected, wanted or changed carries the tag **(ask the owner before rejecting)**.
> - **How the reviewer should treat it:** the reviewer may raise concerns about any tagged point, but must route a rejection or a material change of a tagged point to the owner rather than decide it in the review.
> - **Untagged points:** these are agent design, open to the reviewer's normal ruling.

## 0. Review answers (BR-1 to BR-8)
| Item | Answer | Where |
|---|---|---|
| BR-1 | D-09, D-10 and the F-193 move are restored, in a dedicated billing-presentation slice. D-10 is included by the owner | Slice 4; section 3 |
| BR-2 | U-023 goes through one client-controlled content path that handles the **actual content response**. The browser test damages the file between the pre-check and the content request | Slice 1, N27-S1-01 |
| BR-3 | **Correction of the premise:** the grouping "Clinical, Charting, Plans & Rx, Admin & Billing" is not an owner ruling. It appears in no repository document, and the owner's recorded note D-07 (v6 log line 1197, 2026-11-08) says something different. The owner has now decided a complete grouping, frozen in section 5 with every tab, label, order, address, redirect and role | Section 5; slice 3 |
| BR-4 | The specialty catalogue is frozen, with stable codes, source, matching, retirement and custom rules | Section 6 |
| BR-5 | F-216 follows the owner's preflight-and-refuse model: an ordinary unique index, no legacy bypass, and a dev-only cleanup script | Slice 7, section 7 |
| BR-6 | The date-format read path, storage, permission, refresh and value classes are defined. Baselines and date format are split into **separate slices** (7 and 8); each migration stays independently testable | Slice 8; section 8 |
| BR-7 | Accepted: the full mocked Playwright UI suite runs once on the final tree (frontend regression), with the owner's approval if it is over 5 minutes, together with the real-browser visual matrix | Section 10 |
| BR-8 | Every observation row has a fixed ruling. F-158's endpoint is decided in this brief (a new narrow read endpoint), not in a handoff | Slice 6, N27-S6-06; slice 3, N27-S3-08 |

## 0a. Revision 3 answers (BRIEFING-R02)
| Item | Answer | Where |
|---|---|---|
| BR2-1 | The byte-identical reprint requirement is removed and replaced by the ALV-N026 fidelity rule (`docs/design/ALV-N026_PDF_OUTPUT_FIDELITY_REQUIREMENT_DECISION.md`) | Slice 8, print test |
| BR2-2 | The D-05 menu groups are frozen with the owner's changes: Patients stands alone, the patient group is "Patient records", and Reports goes into a group. The tab-layout preference has no audit; question closed | N27-S3-05; section 5.4; section 13 |
| BR2-3 | The cleanup script's delete path accepts only `AlveraDev` or the documented disposable patterns | Section 7 |
| BR2-4 | The guarantor view shows name, **MRN** and balance, never an internal id | N27-S4-03 |
| U-047 owner note | *(superseded by Amendment A1, section 0b: Adjective-Noun-NNN, ~27.97 bits.)* The owner keeps Word-Word-NN with random digits and **explicitly accepts the documented ~26.6-bit risk** (2026-11-27). A day-of-birth variant was considered and declined. The probabilistic test is replaced by an injectable random source | N27-S1-04 |
| Specialty source | Recorded with source and as-of date; the open question is closed (accepted at R02) | Section 6 |

## 0b. Amendment A1 (2026-11-27, after BRIEFING-R03 approval): U-047 phrase format (ask the owner before rejecting)
- **Why:** BRIEFING-R03 approved revision 3 (control 4: a change of a product rule is amended and reviewed before it is implemented). While reviewing the
  word list, the owner asked for passwords that read as a phrase. Only N27-S1-04 changes; every other approved point stands.
- **Owner decision (2026-11-27), option D of four offered:** **Adjective-Noun-NNN**, e.g. `Silver-Harbor-427`.
  - Options offered: A 1,024 × 1,024 adjectives × nouns + 2 digits (26.6 bits; not enough natural adjectives); B 512 × 2,048 + 2 digits (26.6 bits; rarer nouns);
    C 256 × 1,024 + 2 digits (24.6 bits, below the accepted level); **D 256 × 1,024 + 3 digits (~27.97 bits)**.
  - A special character was also considered and declined: a fixed one adds no strength, and a random one is hard to read out and type.
- **Effect:** strength rises from ~26.6 to **~27.97 bits** (256 × 1,024 × 1,000 = 2^27.97), so it stays above the level the owner accepted in
  BRIEFING-R02. The length becomes 13 to 18 characters (R02: nouns may have 7 letters). Everything else in N27-S1-04 is unchanged: the expiry, its migration and refusal, one-time
  display, the forced change, no logging, and the deterministic-source tests.
- **R01 (2026-11-27): CHANGES_REQUIRED** (`.alveara/reviews/ALV-N027/AMENDMENT-A1-R01.md`). The format and strength were accepted; the vocabulary was not:
  the lists held non-nouns, silent letters, hard spellings and anatomical terms, and the builder's comments claimed more than it checked.
- **R02 resubmission (2026-11-27), answering R01 points 1 to 7:**
  1. Format and strength unchanged (256 × 1,024 × 1,000, ~27.97 bits).
  2. Both lists were curated by hand. Every noun was re-reviewed (about 300 removed); the 256 adjectives were reviewed word by word by the owner, who struck 43.
     **Owner decision (2026-11-27):** nouns may have **7 letters**, on the condition that only very common, very well-known words are used (nothing strange, odd or
     forgotten). There were not enough familiar 4-to-6-letter nouns that pass every rule; 218 of the 1,024 nouns have 7 letters. The owner approved the final noun list.
  3. Every R01 example is gone, and the same review covered the complete lists. The R01 examples and the owner's struck adjectives are now in a fixed rejected set
     that the checker enforces, so they cannot return.
  4. The claim is narrowed: the output is **a grammatical adjective-noun phrase made of familiar spoken words**. It is not claimed that every pairing reads naturally.
  5. The builder is replaced by `scripts/dev/CheckTemporaryPasswordWords.py`, which states which rules it proves (mechanical) and which were reviewed by a person;
     the lists are now hand-maintained and never regenerated. The .NET test pins the same mechanical rules and the hashes below.
  6. **Frozen list hashes (SHA-256 of the committed files, LF line endings):**
     - `TemporaryPasswordAdjectives.v1.txt`: `1a63bf01825a7b68fe753b4b2aca72cb40e53bccbe2ba3bde91cf8bcffce9029`
     - `TemporaryPasswordNouns.v1.txt`: `4124c12826480df95c88548bf5fbffb2d1aa116e0d37376ba34626c5ee5a36c2`
  7. The owner saw and approved both complete lists before this resubmission. No generator code has been written.
- **Status: APPROVED** (`.alveara/reviews/ALV-N027/AMENDMENT-A1-R02.md`, 2026-11-27). N27-S1-04 may be implemented with the frozen lists above; any list change needs a new version, new hashes, owner approval and review.

## 0c. Amendment A2 (2026-11-27): temporary-password reissue and reset-token separation (ask the owner before rejecting)
- **Why the approved brief stopped:** verify-first showed that the existing **Issue password reset** action does not issue a temporary password. It creates a one-hour, single-use reset token, and the account holder chooses a permanent password. The brief incorrectly treated that action as temporary-password reissue and named a reissue test without defining a product path.
- **Owner decision:** build the missing operation correctly. Preserve the existing reset-token recovery and add a distinct **Reissue temporary password** operation for an account whose initial password change is still pending.
- **Two separate lifecycles:** 
  1. **Onboarding credential:** account creation or onboarding reissue produces `Adjective-Noun-NNN`, expires after 240 hours and requires a first-use password change.
  2. **Established-account recovery:** Issue password reset produces the existing one-hour token; successful use sets a permanent password and does not create another temporary password.
- **State boundary:** reissue is allowed only while `MustChangePassword = true`; expiry does not end that onboarding state. Once `MustChangePassword = false`, reissue is refused and reset-token recovery is the only administrator-assisted password recovery.
- **Status: APPROVED** (`.alveara/reviews/ALV-N027/AMENDMENT-A2-R01.md`, 2026-11-27). Amendment A1's approved generator and frozen lists are unchanged. The reissue lifecycle may now be implemented exactly as specified in N27-S1-04.

## 0d. Amendment A3 (2026-11-28): S3-01 dashboard content (ask the owner before rejecting)
- **Specification:** `docs/design/ALV-N027_AMENDMENT_A3_R02_S3-01_DASHBOARD.md` (R02) is the S3-01 contract. It supersedes the R01 draft `docs/design/ALV-N027_AMENDMENT_A3_S3-01_DASHBOARD.md`.
- **Owner decision:** `docs/design/ALV-N027_AMENDMENT_A3_OWNER_DECISION_01.md` removes the dashboard safety-alert widget. Patient-safety information stays in the patient's own safety panel.
- **Widgets:** today's schedule, my follow-ups due, unread messages and the conditional setup notices. There is no safety, generic-notification or backup widget.
- **Server change:** an optional `unread=true` filter on `GET /api/messages` (inbox only), applied before the count and the paging.
- **Status: ACCEPTED** (`.alveara/reviews/ALV-N027/AMENDMENT-A3-R02.md`, 2026-11-28), for S3-01 only. R01 was CHANGES_REQUIRED (`.alveara/reviews/ALV-N027/AMENDMENT-A3-R01.md`).

## 0e. Amendment A4 (2026-11-28): S3-11 application-wide form presentation (ask the owner before rejecting)
- **Specification:** `docs/design/ALV-N027_AMENDMENT_A4_R03_S3-11_FORM_PRESENTATION.md` (R03) is the S3-11 contract. It supersedes R01 and R02 (`docs/design/ALV-N027_AMENDMENT_A4_S3-11_FORM_PRESENTATION.md`, `docs/design/ALV-N027_AMENDMENT_A4_R02_S3-11_FORM_PRESENTATION.md`).
- **Inputs:** the inventory `docs/design/ALV-N027_FORM_INVENTORY.md` and the owner direction `docs/design/ALV-N027_S3-11_FORM_PRESENTATION_OWNER_DIRECTION.md`.
- **Scope:** shared side panel and dialog, then slices F1-F7 in fixed order, presentation only. Rows 107-108 stay with D-04; row 124 stays inline (U-056 outside A4); 62c, 70a, 70c, 70d stay immediate (U-057 outside A4); only the Calendar and Visit Board panels are non-modal.
- **Status: ACCEPTED** (`.alveara/reviews/ALV-N027/AMENDMENT-A4-R03.md`, 2026-11-28). R01 and R02 were CHANGES_REQUIRED.

## 1. Gates before code
1. This brief is independently approved. Tagged points that the reviewer wants changed go to the owner first.
2. Each slice starts with its "verify first" items. A verify result that contradicts this brief stops the slice; the brief is amended and reviewed before code (BR-8). This includes any need for a new endpoint not named here.
3. The owner sees each slice's code before its focused run. Runs over 5 minutes need the owner's approval.
4. Changing a PDF template changes its reviewed SHA pin. Slice 8 discloses each pin change.

## 2. Scope
- **In scope:**
  - PKG-13 groups A and B, and PKG-14 groups A (residue) to E;
  - D-09, D-10 and F-193 (BR-1);
  - the owner additions: the workspace grouping and the tab-layout selector;
  - the owner-assigned U findings: U-010, U-013, U-014, U-021, U-023 (**first**, ask the owner before rejecting), U-024 to U-031, U-034, U-035, U-043, U-044, U-045, U-046, U-047, U-052 and U-053.
- **Out of scope (owner rulings):**
  - D-04 (prescription merge) and E-01 (tooth drawings), each a later story (N27-1) (ask the owner before rejecting);
  - U-033 (server folder browsing), which needs its own security design;
  - U-009 and U-012;
  - U-018, U-019 and U-041, which go to ALV-N028;
  - U-032;
  - U-048, a staff-profile story (ask the owner before rejecting);
  - U-051, a staff MFA recovery story after ALV-N027 and before ALV-N028 (ask the owner before rejecting);
  - a Patient → Summary sub-tab, reconsidered after the walkthrough (ask the owner before rejecting);
  - a safety marker on the Clinical tab, dropped because the header safety strip already shows it (ask the owner before rejecting);
  - tab counts and balances, a deferred story after all current work (ask the owner before rejecting);
  - moving the theme preference to the server (scope lock).
- **Already delivered:** F-016 / PD-04 by ALV-N030 and its companions. The only residue is F-018.

## 3. Cross-cutting rules
- **Wording:** wording changes touch user-facing text only. API codes, audit event names, enum and database values stay unchanged (PD-34) (ask the owner before rejecting).
- **Audit rows:** they hold ids, rule codes and setting values only, never a password, temporary password, MFA secret, message body or note text.
- **Migrations:**
  - forward only, **one per slice, and only where the slice needs it**;
  - each has a rollback test and joins `RealMigrationInventory` when it calls the real migrator;
  - new guards start at **51312**.
- **No external calls** are added. **No empty catch.**
- **Visual changes:** checked in a real browser at 1280 px and 390 px, at 200 % zoom, in both themes.

## 4. Finding-to-slice map
Each finding or plan requirement has exactly one slice and one acceptance id.

**Proof codes:**
- **U:** a server test.
- **C:** a client component test.
- **B:** a real-browser check.
- **W:** a walkthrough recheck.

| Finding | Slice | Acceptance id | Proof |
|---|---|---|---|
| U-023 | 1 | N27-S1-01 | U + C + B |
| U-043 | 1 | N27-S1-02 | U + C |
| U-053 | 1 | N27-S1-03 | U + C |
| U-047 | 1 | N27-S1-04 | U |
| U-052 | 1 | N27-S1-05 | C + B |
| F-018 | 1 | N27-S1-06 | C |
| F-016 | 1 | N27-S1-07 (closure note) | none |
| F-096, F-176, F-194, D-01 | 2 | N27-S2-01 | C + B |
| F-139, F-167, F-168 | 2 | N27-S2-02 | C + B |
| U-044 | 2 | N27-S2-03 | B |
| U-028 | 2 | N27-S2-04 | B |
| U-035 | 2 | N27-S2-05 | C + B |
| U-013, U-014 | 2 | N27-S2-06 | B |
| F-075 | 2 | N27-S2-07 | C |
| F-019 | 2 | N27-S2-08 | C |
| F-020 | 2 | N27-S2-09 | C |
| D-02 | 2 | N27-S2-10 | C + B |
| F-213, F-215 | 2 | N27-S2-11 | C + B |
| F-161 | 2 | N27-S2-12 | B |
| F-162, F-163 | 2 | N27-S2-13 | B recheck |
| F-008, U-045 | 3 | N27-S3-01 | C + B |
| U-046 | 3 | N27-S3-02 | C + U |
| F-034 | 3 | N27-S3-03 | C |
| F-035 | 3 | N27-S3-04 | C |
| D-05 | 3 | N27-S3-05 | C |
| F-022, F-031, F-159, O-G1b | 3 | N27-S3-06 | C + U |
| O-G1a | 3 | N27-S3-07 | C |
| F-158 | 3 | N27-S3-08 | U + C |
| D-07 + owner grouping | 3 | N27-S3-09 | C (every role × every layout) + B |
| Tab-layout selector (owner) | 3 | N27-S3-10 | U + C |
| D-08 | 3 | N27-S3-11 | C |
| F-083 | 3 | N27-S3-12 | U + C |
| F-200 | 3 | N27-S3-13 | C |
| F-160 | 3 | N27-S3-14 | C |
| U-034 | 3 | N27-S3-15 | C |
| U-024 | 3 | N27-S3-16 | C |
| U-029 | 3 | N27-S3-17 | U |
| U-030 | 3 | N27-S3-18 | C |
| U-031 | 3 | N27-S3-19 | C |
| D-09 | 4 | N27-S4-01 | C + B |
| F-193 residue | 4 | N27-S4-02 | U + C |
| D-10 | 4 | N27-S4-03 | U + C |
| F-134, Q-5bv | 5 | N27-S5-01 | C |
| F-169 | 5 | N27-S5-02 | U + C |
| F-140 | 5 | N27-S5-03 | C |
| F-141 | 5 | N27-S5-04 | C + B |
| F-142 | 5 | N27-S5-05 | U + C |
| Q-5bw | 5 | N27-S5-06 | U |
| Q-5by | 5 | N27-S5-07 | U |
| F-143 | 5 | N27-S5-08 | U |
| F-132 | 5 | N27-S5-09 | U + C |
| F-135 | 5 | N27-S5-10 | U + C |
| F-136 | 5 | N27-S5-11 | U + C |
| Q-5bo | 5 | N27-S5-12 | U |
| Q-5bx | 5 | N27-S5-13 | C |
| Q-5br | 5 | N27-S5-14 | U |
| Q-5bt | 5 | N27-S5-15 | W |
| Q-5bu | 5 | N27-S5-16 | none (answered; a sliding session is out of scope) |
| F-023, F-024 | 6 | N27-S6-01 | U + C |
| F-025, O-E6a, O-E6b | 6 | N27-S6-02 | C |
| F-026 | 6 | N27-S6-03 | U + C |
| F-027 | 6 | N27-S6-04 | C |
| F-028 | 6 | N27-S6-05 | U |
| O-E7a, O-E8a, O-E8c, O-E9a, O-E10a | 6 | N27-S6-06 | per-row ruling (section 9) |
| O-E8b | 6 | N27-S6-07 | none (= Q-5bu) |
| PD-34 | 6 | N27-S6-08 | C + U |
| U-025, U-026 | 6 | N27-S6-09 | C |
| U-027 | 6 | N27-S6-10 | C + U |
| U-021 | 6 | N27-S6-11 | C |
| U-010 | 6 | N27-S6-12 | build + U |
| F-216 | 7 | N27-S7-01 | U (5 owner tests) |
| F-217 | 7 | N27-S7-02 | U |
| F-157 | 7 | N27-S7-03 | W |
| Q-5ce | 7 | N27-S7-04 | C |
| case 12.02 | 7 | N27-S7-05 | U |
| PD-37 | 8 | N27-S8-01 | U + C + print |
| D-04, E-01 | none | N27-X-01 | register note |

**Count check:**
- All 70 register rows are mapped.
- So are 22 assigned U findings, D-09, D-10, F-193, case 12.02, PD-37 and the two owner additions.

## 5. Patient workspace grouping (BR-3; frozen)
The grouping, the names and the decision against an extra tab (an eighth tab is considered only after a full walkthrough) are owner decisions (ask the owner before rejecting).

### 5.1 Security basis
Grouping follows **who can see the tab** (owner instruction to group by permission). Default viewers are read from `PermissionMatrix.cs` and `patientWorkspaceTabs.ts`:
- **The workspace itself:** opening a patient needs ViewPatientRecords, which every role holds except Unassigned.
- **Hiding is not the control:** a tab hidden from a role is also refused by the server.
- **Viewers by group:** every group has one set of default viewers, so no role sees a half-empty group.

### 5.2 Grouped layout (default)
| Order | Top tab | Sub-tabs, in order (address unchanged) | Default viewers |
|---|---|---|---|
| 1 | **Patient** | Details (`""`) · Household & guarantor (`household`) · Record history (`history`, label was "History") | all 7 roles |
| 2 | **Visits & Orders** | Appointments (`appointments`, new, F-083) · Follow-ups (`follow-ups`) · Referrals & labs (`external-cases`) | all except Billing |
| 3 | **Clinical** | Safety (`safety`) · Clinical notes (`clinical`, label was "Clinical") · Diagnoses (`diagnoses`) · Treatment plan (`treatment-plan`) | Admin, Dentist, Hygienist, Assistant |
| 4 | **Tooth chart** | Odontogram (`odontogram`) · Periodontal (`periodontal`) | same 4 clinical roles |
| 5 | **Prescriptions** | Prescriptions (`prescriptions`) · Write a prescription (`prescription-composer`, label was "Prescription composer"; merged later by the D-04 story) | same 4 clinical roles |
| 6 | **Documents & forms** | Documents (`documents`) · Forms (`forms`) | all 7 roles (clinical documents inside only with ViewClinicalDocumentation, unchanged) |
| 7 | **Billing** | D-09 billing sub-tabs and Guarantor account (slice 4) | Admin, Dentist, Office Manager, Front Desk, Billing |

- **Role view:**
  - Admin and Dentist see 7 top tabs.
  - Hygienist and Assistant see 6.
  - Office Manager and Front Desk see 4: Patient, Visits & Orders, Documents & forms, Billing.
  - Billing sees 3: Patient, Documents & forms, Billing.
- **Appointments' permission:** the new Appointments sub-tab requires **ViewSchedule**, the permission the scheduler already uses.

### 5.3 Behaviour
- **Addresses:** every tab keeps its existing `/patients/:id/<path>` address, so links, notices, the safety strip's "Open safety details" and bookmarks work. There are no renamed paths and therefore no redirects, except a top-tab address. Opening a top tab opens its **first visible** sub-tab.
- **Refresh:** F5 stays on the same sub-tab.
- **Sub-tab memory:** the last sub-tab used in each group is remembered per patient, in session storage. This is a convenience only, and a missing value falls back to the first visible sub-tab.
- **Empty groups:** a group with no visible sub-tab is not shown, including under practice-changed permissions.
- **Style:** the D-02 tab pattern from slice 2, with ARIA `tablist` semantics on both rows.
- **Prescriptions tab:** its accessible name and hover hint are "Prescriptions".
- **Visits & Orders hint:** "Appointments, follow-ups, referrals & labs".

### 5.4 Tab-layout selector (owner addition) (ask the owner before rejecting)
- **Control:** a "Tab layout" dropdown at the right end of the workspace tab bar.
  - **Grouped:** the default, section 5.2.
  - **All tabs:** every visible tab at top level, in the 5.2 order, Billing keeping its own sub-tabs.
  - A dropdown, not a checkbox, because a third layout may come later.
- **Layouts are data:** one tab list with its permissions, plus a group-and-order table per layout. A future layout is a new table, with no new screens or rules.
- **Security:** a layout only arranges tabs that the permission filter already allows. A test asserts, for **every default role × every layout**, the exact visible set, and that it equals the permission-filtered set.
- **Storage:** per **user account** on the server, so it follows the person across shared workstations (ask the owner before rejecting).
  - **Table:** one forward migration adds `UserPreferences` (`UserAccountId` PK/FK, `WorkspaceTabLayout nvarchar(32) NOT NULL DEFAULT 'Grouped'`, a `CHECK` constraint over the allowed values, and `UpdatedAtUtc`).
  - **Read:** `GET /api/auth/permissions` gains `workspaceTabLayout`. The value is missing for an older server, and a missing or unknown value means "Grouped".
  - **Write:** `PUT /api/auth/preferences/workspace-tab-layout`. It is CSRF-protected and authenticated, and it only acts on the caller's own account. The id comes from the session, never from the body, and the value is validated against the allow-list (400 otherwise).
  - **Allowed while a gate applies?** No: it is not added to either gate's allow-list.
  - **Audit:** none. It is a self-only cosmetic preference with no patient, clinical, financial or security-policy data (accepted at BRIEFING-R02).
  - **Concurrency:** last write wins, and it is idempotent.
- **Theme:** stays per browser (scope lock).

## 6. Specialty catalogue (BR-4; PD-31) (ask the owner before rejecting: the PD-31 rules)
- **Source:** the ADA National Commission on Recognition of Dental Specialties and Certifying Boards list of recognized dental specialties.
  - **As of:** 12 specialties since 2020: Dental Anesthesiology recognized 2019; Oral Medicine and Orofacial Pain 2020.
  - **Plus:** the owner's General Dentistry and Dental Hygiene.
  - **Source recorded:** the National Commission on Recognition of Dental Specialties and Certifying Boards (ADA), recognized dental specialties, published on ada.org ("Recognized Dental Specialties"; the reviewer confirmed the list at R02). The list is as accepted at BRIEFING-R02 (2026-11-27). Any later change to the catalogue is a new catalogue version through a reviewed brief, never a coding-time edit.
- **Catalogue version 1** (code: label). Codes are fixed strings, never derived from labels.

| Code | Display label |
|---|---|
| `GEN` | General Dentistry |
| `HYG` | Dental Hygiene |
| `ANES` | Dental Anesthesiology |
| `DPH` | Dental Public Health |
| `ENDO` | Endodontics |
| `OMFP` | Oral and Maxillofacial Pathology |
| `OMFR` | Oral and Maxillofacial Radiology |
| `OMFS` | Oral and Maxillofacial Surgery |
| `OMED` | Oral Medicine |
| `OFP` | Orofacial Pain |
| `ORTH` | Orthodontics and Dentofacial Orthopedics |
| `PED` | Pediatric Dentistry |
| `PERIO` | Periodontics |
| `PROS` | Prosthodontics |
| `CUSTOM` | Other / custom specialty (requires text) |

- **Storage:** the catalogue lives in code, as one versioned constant with a test that pins the exact table above. Providers store `SpecialtyCode` (`nvarchar(16)`) and `SpecialtyCustomText` (`nvarchar(100)`, required if and only if the code is `CUSTOM`, enforced by a `CHECK` constraint).
- **Legacy matching (migration):**
  - **Normalization:** trim, collapse internal whitespace, compare case-insensitively.
  - **Matches:** against each label and this frozen alias list: "General dentist" and "General" → GEN; "Hygiene" and "Hygienist" → HYG; "Oral surgery" and "Oral surgeon" → OMFS; "Orthodontics" → ORTH; "Pediatric", "Paediatric dentistry" and "Pedodontics" → PED; "Endodontist" → ENDO; "Periodontist" → PERIO; "Prosthodontist" → PROS.
  - **Anything else:** becomes `CUSTOM` with the original text.
  - **Report:** the migration reports counts per code.
- **Retire or rename:** a code is never deleted or reused.
  - A renamed specialty changes the label only.
  - A retired code stays valid in storage, shows as "<label> (retired)", and is no longer offered for selection.
  - Either change needs a new catalogue version through a reviewed brief.
- **Custom text:** trimmed, 2 to 100 characters.
  - Text equal (normalized) to a standard label or alias is stored as that standard code.
  - It is displayed as "Custom: <text>".
- **Provider eligibility:** only Dentist and Hygienist accounts may be providers (server 400 with a field error).
  - Existing providers of other roles are **not** removed. They are listed in the migration report and shown "Needs review" in configuration, so that no schedule breaks silently.

## 7. F-216 baseline uniqueness (BR-5; the owner's model) (ask the owner before rejecting)
- **Key:** `(NameKey, PeriodFrom, PeriodTo)`.
  - `NameKey` is a persisted computed column `UPPER(LTRIM(RTRIM(Name)))`. Baselines have no other filters (`SetBaselineInput` is name, from and to). The time zone is the practice's and is not part of the key.
  - Adding the column is an `ALTER TABLE`, which the existing `TR_ReportBaselines_Guard` (UPDATE/DELETE) does not block. This is verified first.
- **Preflight (upgrade):** before any schema change, the upgrade preflight runs a read-only query for duplicate keys.
  - If there are any, the upgrade stops with the stable code `report_baseline_duplicates`.
  - It lists up to 20 groups (key values and baseline ids) plus the total count.
  - It changes nothing.
- **Backstop (migration):** inside its transaction, the migration repeats the check. On duplicates it executes `THROW 51312, 'Duplicate report baselines exist; run the duplicate report.', 1`, so it rolls back with no partial schema change. Otherwise it adds `NameKey` and the ordinary unique index `UX_ReportBaselines_NameKey_Period`.
- **No bypass:** no legacy column and no exception path. Nothing is deleted, hidden, renamed or retired automatically.
- **Service:** before inserting, it checks in a transaction (`READCOMMITTEDLOCK`). A unique-index violation (SQL 2601/2627) from a race or direct SQL is translated to 409 `baseline_exists` with the readable message "A baseline with this name and period already exists." The existing Idempotency-Key replay still returns the original.
- **Dev-only cleanup script** (`scripts/dev/ReportBaselineDuplicates.ps1`):
  - **Default:** report-only.
  - **Deleting:** requires `-Delete` **and** `-ConfirmDatabase <name>` matching the connected database. It refuses the delete path unless the database name is **exactly** `AlveraDev`, or matches one of the documented disposable patterns:
    - `^AlveraTest_[0-9a-f]{32}$`: the per-test databases;
    - `^AlveraManual[A-Za-z0-9]+$`: throwaway walkthrough databases such as `AlveraManualN030`.

    Any other name, including any future production name, is refused. It prints a backup reminder before deleting.
  - **Trigger safety:** the guard trigger is re-enabled on every exit path (`try/finally`, inside the transaction), and the script verifies afterwards that it is enabled.
  - **Disclosed:** the table is append-only, so deleting must disable `TR_ReportBaselines_Guard` inside one transaction, delete the duplicate metrics and baselines (keeping the oldest per key), and re-enable the trigger. If anything fails, it rolls back.
  - **Never run automatically.** The agent never runs it with `-Delete` on any database; **AlveraDev is reviewed and cleaned only by the owner.**
- **Tests (the owner's five):**
  1. a clean database upgrades;
  2. a database with duplicates refuses, with no schema change and no data loss (row counts and schema compared before and after);
  3. the diagnostic names the duplicate keys and ids;
  4. after the explicit cleanup, the upgrade succeeds;
  5. concurrent requests and a direct-SQL insert of a duplicate are refused by the database.

## 8. Date-format architecture (BR-6; PD-37) (ask the owner before rejecting: the options, default and print form)
- **Values:** `MDY` → MM/DD/YYYY (**default**), `YMD` → YYYY-MM-DD, `DMY` → DD/MM/YYYY. A practice setting, never a guess from the browser locale.
- **Storage:** a new column `PracticeSettings.DateFormat` (`nvarchar(8) NOT NULL DEFAULT 'MDY'`, with a `CHECK` constraint).
  - The migration's column default backfills the singleton row.
  - First-run setup needs no change, because a new row gets the default.
- **Write:** the existing practice-settings update, under **ManagePracticeConfiguration** (unchanged). It is audited as `PracticeDateFormatChanged`, holding the old and new value only.
- **Read path (reviewer recommendation adopted):**
  - `GET /api/auth/permissions` gains `practiceDateFormat`, beside `practiceTimeZoneId`, so every signed-in client receives it with no per-page call.
  - The server is the authority. A missing or unknown value means MDY.
  - `AuthContext` exposes it. The shared formatter reads it from context, and it refreshes whenever the identity call reloads: sign-in, focus refresh, or after the settings page saves.
- **Value classes:**
  - **Date-only** (birth dates, due dates and similar `DateOnly` values): format only, never a time-zone conversion (PKG-04 rule).
  - **Instants:** converted to the practice zone, then the date part is formatted with the setting and the time part with the existing time format.
  - **Times and durations:** unchanged.
- **Conversion:** the 21 direct client callers are converted. A guard test fails on any new direct date formatting (`toLocaleDateString`, `toLocaleString` or `Intl.DateTimeFormat` for dates) in `src/` outside the formatter module.
- **Print:** always the unambiguous form "14 Mar 1985", whatever the setting. Templates expected to change: `prescription/p2`, `receipt/v4`, `statement/v4`, `treatment-plan-copy/v2`, `clinical-record-copy/v1`.
  - Each changes as a **new template version** (p3, v5, v5, v3, v2). Old versions are kept for reprint fidelity, following the ALV-N026 versioning rule. Each new SHA pin is disclosed.
  - `financial-legacy/v1` and `selftest/v1` are unchanged unless verify-first finds a date in them.

## 9. Observation rulings (BR-8)
**Source of the row descriptions:** the survey's one-line summary (v6 log lines 130-140), in that order. Slice 6 checks each row's raw text first. If the raw text describes something else, the slice stops and the brief is amended (BR-8: the agent does not choose scope while coding).

| Row | Ruling | Proof |
|---|---|---|
| O-E7a (three practice names shown in different places) | **Correction:** every surface reads the one practice name from `PracticeSettings.Name` | C |
| O-E8a (help text that stays after it is no longer relevant) | **Correction:** the help text is shown only while its condition applies | C |
| O-E8c (CDT wording) | **Correction:** "CDT code" wording made consistent across the procedure catalogue | C |
| O-E9a (registration requirements unclear) | **Correction:** the required fields are marked and listed at the top of Register patient | C |
| O-E10a (fee-history time) | **Accepted as designed:** fee history shows the practice-zone time of the change, as stated. Verified in slice 6 and recorded | verification note |
| O-E8b | Same as Q-5bu, answered; out of scope | none |

## 10. Slices (each committed as wip; the code is shown before the run; the estimate is stated before each focused run)

### Slice 1: accounts and safety (U-023 first) (migration: temporary-password expiry)
- **N27-S1-01, U-023 (BR-2) (ask the owner before rejecting: "never raw JSON"):** every document download and open goes through one client function. It handles the **actual content response**:
  1. **New tab:** for an open in a new tab, a blank same-origin tab is opened synchronously, so the popup is allowed.
  2. **Fetch:** the content is fetched through the authenticated client.
  3. **Success:** a successful response becomes an object URL, which is downloaded or loaded into that tab.
  4. **Failure:** on `file_missing`, `file_corrupt` or another approved storage error, the tab is closed and the in-app message is shown.
  5. **Never shown:** a raw API body, a storage path or an exception text.
  - **Unchanged:** the server's JSON stays for API callers.
  - **B test:** the file is removed **after** the metadata and pre-check step and **before** the content request, which proves the real failure path.
- **N27-S1-02, U-043 (ask the owner before rejecting: fix at the source):** `GET /api/health` passes `StartupModeMiddleware` in every mode, with its existing constant body.
  - **U tests:** health is 200 in Setup, InstallationIncomplete, UpgradeRequired and Normal; every other non-allow-listed `/api` route is still 503.
  - **C tests:** no banner on the setup page with a healthy server; the banner still shows when the server is unreachable.
- **N27-S1-03, U-053 (ask the owner before rejecting):** no signed-in account may disable itself, whatever its role.
  - **Server:** the self check runs before the administrator shortcut in `ApplyTargetRulesAsync`. The refusal is the existing `self_disable` rule, with the existing status and code, and the existing refusal audit row (ids and rule only).
  - **Others unaffected:** other authorized accounts can still disable it, under the existing last-admin, Deployment Administrator and Practice Owner rules.
  - **Client:** the account's own Disable control is disabled, with the visible text "You cannot disable your own account." connected by `aria-describedby`.
  - **U tests:** an administrator, the Deployment Administrator and the Practice Owner are each refused, the account stays enabled, and there is one audit row; a second administrator can still disable the first; the existing refusals are unchanged.
  - **C test:** the own row is disabled with the explanation.
- **N27-S1-04, U-047 (ask the owner before rejecting; Amendment A1, section 0b; replaces revision 3's Word-Word-NN, which replaced revision 1's 4x4):** the temporary password is **Adjective-Noun-NNN**: a capitalised adjective, a capitalised noun, then three digits, joined by hyphens, e.g. `Silver-Harbor-427`. It is a grammatical adjective-noun phrase made of familiar spoken words (not every pairing is claimed to read naturally). The owner's goals are as short as possible, memorable, and easy to read and write over the phone.
  - **Two lists** (hand-maintained versioned resources, lowercase in the files, US spelling, frozen by the hashes in section 0b):
    - `TemporaryPasswordAdjectives.v1.txt`: **256** familiar describing words, 4 to 6 letters;
    - `TemporaryPasswordNouns.v1.txt`: **1,024** ordinary, concrete, very common nouns, 4 to 7 letters.
    - **Mechanically proven** (by `scripts/dev/CheckTemporaryPasswordWords.py` and the .NET test): sizes; a-z lowercase, sorted, unique, LF; lengths; no word in both lists; no word in either list is a prefix of another; no confusable pair within a list; no word in the fixed rejected sets (homophones, blocked terms, hard spellings, words rejected in review); the SHA-256 of each file equals the recorded hash.
    - **Reviewed by a person** (the agent and the owner, word by word): correct adjective/noun class, everyday vocabulary, pronunciation and ease of spelling when heard, no offensive, sensitive or medical terms beyond the fixed sets.
    - A change to either list is a new version (v2) with a new review and owner approval.
  - **Generation:** `RandomNumberGenerator` picks the adjective, the noun and each digit independently.
  - **Strength:** 256 × 1,024 × 1,000 is about **27.97 bits**, still lower than today's value but above the ~26.6 bits **the owner explicitly accepted (2026-11-27, BRIEFING-R02 owner note)**, including that the lockout does not protect against offline guessing of a stolen hash. The digits are random; a day-of-birth variant was considered and declined (ask the owner before rejecting). Mitigations:
    - the existing lockout after 5 failed attempts for 15 minutes;
    - a forced change at first sign-in;
    - one-time display;
    - the new 10-day expiry.
  - **Length:** 13 to 18 characters, so the existing 12-character minimum is met.
  - **Case:** sign-in compares exactly, as for any password. The value is displayed exactly as it must be typed.
  - **Expiry (ask the owner before rejecting): 240 hours (10 days).**
    - **Storage:** one migration adds `UserAccounts.TemporaryPasswordExpiresAtUtc` (nullable). It is set whenever a temporary password is actually issued: Add staff member, Create a login for a legacy staff profile, and the new Reissue temporary password action. It is not set or extended by Issue password reset.
    - **Migration backfill:** an existing account with `MustChangePassword = true` receives a 240-hour grace period from the migration time; every other existing account receives `NULL`. Down removes the column. No live installation exists, but the upgrade behavior is deterministic and tested.
    - **Sign-in after expiry:** after the supplied password verifies, an onboarding account whose expiry is at or before the practice clock's current instant is refused with `temporary_password_expired` and the message "This temporary password has expired. Ask an administrator to reissue it or issue a password reset." The refusal is audited and counts as a failed attempt. The response does not disclose the state to a caller who did not supply the correct credential.
    - **Successful permanent-password paths:** the required first-use password change and successful token-based password reset each clear `TemporaryPasswordExpiresAtUtc` in the same transaction that clears `MustChangePassword`.
    - **Not affected:** Deployment Administrator console recovery keeps its own token rules.
  - **Reissue temporary password (Amendment A2; onboarding only):**
    - **Endpoint:** `POST /api/auth/{userId}/temporary-password/reissue`, authenticated, CSRF-protected and protected by the existing `IssuePasswordResets` permission.
    - **Eligibility:** the target must exist, be enabled, have `MustChangePassword = true`, and not be the Deployment Administrator. Otherwise it refuses without changing credentials: `temporary_password_not_pending`, `account_disabled`, or `deployment_account_recovery_required` as applicable.
    - **Target safety:** reissue is an account-target action and uses the existing role/permission coverage rules rather than bypassing them for a non-administrator. Existing protected-account rules remain in force.
    - **Atomic result under an update lock:** replace the password hash with a newly generated approved `Adjective-Noun-NNN`; keep `MustChangePassword = true`; set `TemporaryPasswordExpiresAtUtc` to the current instant plus 240 hours; clear failed attempts and lockout; rotate the security stamp; revoke all open sessions; and invalidate every outstanding password-reset token for the target.
    - **Concurrency:** reissues serialize on the target row. If two are requested, the later committed reissue is authoritative and only its credential works.
    - **Secret handling:** return the generated password and expiry once with `Cache-Control: no-store`; never store the raw value, include it in a URL, log it, or place it in audit details.
    - **Audit:** one `TemporaryPasswordReissued` event records actor id, target account id and time only. Refusals use the existing PHI-free account-action refusal convention and stable rule code.
    - **Client:** Security Administration → User details shows the onboarding state and expiry. While eligible it offers **Reissue temporary password**, with confirmation and the existing one-time credential panel. The one-time panel for both creation and reissue shows the exact expiry in the practice time zone and states that the value cannot be viewed again. The existing **Issue password reset** action remains available and clearly says that it issues a one-hour token for choosing a permanent password. Reissue is hidden or disabled with an explanation when the account has completed onboarding, is disabled, or is the Deployment Administrator.
  - **Reset-token path remains distinct:**
    - Issue password reset continues to create the existing one-hour, single-use token. Issuing the token does not alter `MustChangePassword`, the password hash or `TemporaryPasswordExpiresAtUtc`.
    - Successful token use sets the chosen permanent password, clears failed attempts/lockout, clears `MustChangePassword` and `TemporaryPasswordExpiresAtUtc`, rotates the security stamp, revokes open sessions and consumes the token, following the existing audit rules.
    - An invalid, expired or unused reset token never clears or extends the temporary-password expiry.
  - **Unchanged:** one-time display, forced change, and no logging of the value.
  - **U tests:**
    - format and membership: the first word in the adjective list, the second in the noun list, three digits;
    - deterministic mapping: an injectable random source (a fake in tests) proves that index a selects adjective a, index n selects noun n and each digit d is used as given (no probabilistic sampling test);
    - the policy accepts every generated value;
    - both creation paths set expiry to the injected current instant plus 240 hours;
    - an existing pending account receives the migration grace period and an established account receives `NULL`;
    - first sign-in then forced change clears the expiry;
    - the temporary credential works at 240 h minus 1 second and is refused at 240 h and 240 h plus 1 second using the test clock;
    - a correct expired credential gets `temporary_password_expired`, while an incorrect credential remains the generic login failure;
    - an eligible reissue invalidates the old temporary password, returns one new value once, keeps forced change, and resets expiry to reissue time plus 240 hours;
    - an established, disabled or Deployment Administrator account is refused with the named stable code and no credential/state change;
    - permission, CSRF and non-administrator account-target coverage are enforced;
    - reissue rotates the security stamp, revokes sessions, invalidates outstanding reset tokens and clears lockout;
    - concurrent reissues leave only the latest committed credential valid;
    - issuing a one-hour reset token alone does not clear or extend an expired temporary credential;
    - successful reset-token completion clears the onboarding expiry and forced-change state, and the selected permanent password signs in normally;
    - invalid, expired and unused reset tokens do not clear the expiry; and
    - no response after the one-time panel, log line or audit detail contains either temporary password.
- **N27-S1-05, U-052 (ask the owner before rejecting: spacing only):** spacing below the amber notice, between the two buttons and below the success message, using existing tokens.
  - **Not changed:** text, order, routes and calls.
  - **Proof:** the existing MFA tests pass unchanged, and the gaps are measured in a browser.
- **N27-S1-06, F-018:** "Back to users" on User details.
- **N27-S1-07, F-016:** register closure note citing ALV-N030's approval.

### Slice 2: shared visual foundation
N27-S2-01 to S2-13 are as in revision 1:
- global themed `input`, `select`, `textarea` and `button`;
- notification toggles and banner tokens;
- link contrast to WCAG AA, measured (U-044);
- file input (U-028);
- empty boxes and message styling (U-035);
- `alv-dx__field` and bounded money inputs (U-013, U-014);
- the busy pattern (F-075);
- read-only fields (F-019);
- form scroll and focus (F-020);
- the tab pattern (D-02), used by section 5;
- the permission-matrix header (F-213, F-215);
- the narrow-width menu (F-161);
- the recheck of F-162 and F-163, fixed only if they reproduce.

**Proof:**
- C tests.
- The real-browser matrix: about 10 named pages, fixed in the first commit, in both themes, at 1280 px, 390 px and 200 % zoom, with contrast values and axe.
- **BR-7:** the full mocked Playwright UI suite **once on the final tree** (section 12).

### Slice 3: navigation, dashboard and workspace structure (migration: `UserPreferences`)
- **N27-S3-01, F-008 and U-045:** a real dashboard replaces the ALV-N001 placeholder. **Amendment A3 (section 0d) replaces the widget list and the test below.**
  - **Widgets** (by permission, N27-9) (ask the owner before rejecting): today's schedule, my follow-ups due, unread messages, alerts, and the administrators' setup notices.
  - **Test:** no widget calls an endpoint its viewer lacks, asserted per role.
- **N27-S3-02, U-046 (ask the owner before rejecting: no second ownership mechanism):** an "Add Practice Owner" button opens the existing owner-creation form and posts to the **existing** ALV-N030-C01 endpoint.
  - **C test:** the existing client call is used.
  - **U proof:** the existing owner-creation tests are rerun unchanged.
- **N27-S3-03, F-034:** the patient bar is hidden on administration, report and registration routes (N27-6).
- **N27-S3-04, F-035:** Register patient shows no previously selected patient.
- **N27-S3-05, D-05:** the side menu is grouped.
  - **Frozen menu (owner-approved 2026-11-27) (ask the owner before rejecting).** In this order; group headings in capitals:
    1. Dashboard (stand-alone).
    2. **Patients** (stand-alone; the existing label kept, owner 2026-11-27; the most-used item).
    3. **PATIENT RECORDS:** Register patient · Duplicate patients · Import a patient · Export patient data.
    4. **SCHEDULE:** Calendar · Visit board · Schedule.
    5. **DAILY WORK:** Work queue · My follow-ups · Referrals & labs · Messages · Reports.
    6. **PRACTICE SETUP:** Practice configuration · Procedures & fees · Billing settings (new, F-193) · Patient registration settings · Form templates · Recall settings · Outside parties · Document settings.
    7. **ADMINISTRATION:** Security administration · Permission matrix · Audit log · Notification history · Data import · Document storage · Backup & recovery · System status.
    8. **MY ACCOUNT:** Multi-factor authentication.

    Notes:
    - Reports joins Daily work (the owner required Reports to be inside a group; the agent placed it in Daily work).
    - Component Showcase stays development-build only.
    - Every entry keeps its existing permission rule.
    - A group with no visible entry is not shown.
    - This table is the source for the table-driven per-role menu test.
  - **Collapsible groups (owner 2026-11-27, option A, remembered per browser) (ask the owner before rejecting):**
    - each group heading is a button with an arrow and `aria-expanded`, operable by keyboard;
    - all groups are open by default;
    - the group holding the current page is always open, whatever was saved;
    - Dashboard and Patients sit above the groups and never collapse;
    - the collapsed set is remembered in browser storage keyed by user id; not on the server, not audited. Storage read or write failures are caught and logged, and the menu falls back to all open;
    - on phones (F-161) the groups behave the same inside the folded menu.
    - **C tests:** collapse and expand by click and by keyboard; `aria-expanded` follows; the current page's group cannot stay closed; the state survives a reload for the same user and is not applied to another user; unavailable storage gives all groups open.
- **N27-S3-06, F-022, F-031, F-159 and O-G1b:** a table-driven menu-per-role test against the matrix (chain row 1.07), plus a server check that a non-administrator cannot read the System Status administrator sections.
- **N27-S3-07, O-G1a:** no user-facing message names a permission code.
- **N27-S3-08, F-158 (decided here, BR-8):** no existing provider list is open to report viewers. The only list is `GET /api/config/providers`, under ManagePracticeConfiguration, and the appointment endpoints have no provider list.
  - **New endpoint:** `GET /api/reports/providers` with `[RequireAnyPermission(ViewOperationalReports, ViewClinicalReports, ViewFinancialReports)]`, returning `id`, `displayName` and `isActive` only.
  - **U tests:** each report permission gives 200; a role without one gets 403; the body has exactly those three fields.
  - **C test:** the filter loads.
- **N27-S3-09, D-07 and the owner grouping:** section 5.2 and 5.3 exactly.
  - **C tests:** the visible tab table for **every default role × both layouts**; a group with nothing visible disappears; every existing address opens the right sub-tab; F5 holds the sub-tab.
  - **Existing specs:** `shell.spec.ts` and the specs that click tab names get selector or text updates only, each listed.
- **N27-S3-10, the tab-layout selector:** section 5.4.
  - **U tests:** own-account only; validation; a missing value means Grouped; the migration rollback.
  - **C tests:** the dropdown switches layout, the choice persists through the server, and an older server means Grouped.
- **N27-S3-11, D-08:** create forms open from "Add …" buttons. **Superseded by Amendment A4 (section 0e):** the application-wide form presentation, slices F1-F7.
- **N27-S3-12, F-083:** the Appointments sub-tab.
  - **New endpoint:** `GET /api/patients/{id}/appointments` under **ViewSchedule**. It lists the patient's appointments, paged, upcoming first with the soonest at the top, then past ones with the most recent at the top (owner, 2026-11-28; decision record addendum 8), with the same fields as the existing appointment list.
  - **Rebook link:** opens the scheduler pre-filled with the patient.
  - **Test:** a role without ViewSchedule gets 403.
- **N27-S3-13, F-200:** "Go to …" links. **N27-S3-14, F-160:** "Not found" with no Retry.
- **N27-S3-15, U-034 (ask the owner before rejecting):**
  - the Clinical record copy moves to Clinical → Clinical notes;
  - Export patient file and Download readable record move to a labelled "Patient file and exports" section in Patient → Details.
- **N27-S3-16, U-024:** MRN only, no internal id.
- **N27-S3-17, U-029:** audit rows show resolved names (ALV-N025 rule), with the id only as a fallback.
- **N27-S3-18, U-030:** the manager's matrix shows only their editable part as editable.
- **N27-S3-19, U-031:** the badge names its case.

### Slice 4: billing presentation (BR-1) (no migration)
- **N27-S4-01, D-09:** Billing gets sub-tabs. These are arranged from the existing `BillingPanel` components without changing behaviour:
  1. **Account:** balance, responsibility panel, aging, payment, apply and adjustment forms, and the account history (ledger) with its correction forms.
  2. **Procedures to bill:** `BillableProcedures`.
  3. **Statements & receipts:** `BillingDocuments`.
  4. **Timeline:** `BillingTimeline`.
  5. **Guarantor account:** see N27-S4-03.
  - **Permissions:** the existing ones (`canWrite` = ManageBilling, `canPay` = CollectPayments) are unchanged, on the same components.
  - **Addresses:** sub-tab addresses are under `billing/…`; the plain `billing` opens Account.
- **N27-S4-02, F-193 residue (ask the owner before rejecting: the ALV-N024 ruling):** `PaymentMethodsSettings` leaves every patient's Billing tab.
  - **Where it goes:** a **"Billing settings"** page in the Practice setup menu group.
  - **Permission:** still **ManageBilling** (the permission that edits it today). The server endpoints are unchanged, so no role gains or loses access.
  - **C test:** it is absent from the patient Billing tab and present on the page.
  - **U test:** the existing payment-method permission tests are unchanged.
- **N27-S4-03, D-10 (ask the owner before rejecting: included in ALV-N027):** a **read-only** Guarantor account sub-tab.
  - **Content:** built on the existing `GuarantorSummaryView` (guarantor, currency, total owed, and each dependent account with its balance), plus links to each dependent patient's Billing.
  - **When it shows:** when the patient is a guarantor or has one. For a dependent, it shows the guarantor's summary.
  - **Permission:** **ViewBilling**.
  - **Least-privilege rule:** a dependent appears only as **name, MRN and balance**. No database GUID or internal patient id is rendered as text; the internal id is used only in link routes, as the application already does. It never shows clinical data and never links outside Billing. The existing server rules for the summary are verified first and reused.
  - **No write actions.**
  - **U test:** a role without ViewBilling gets 403.
  - **C tests:** the guarantor case, the dependent case, and no guarantor (the sub-tab is hidden).

### Slice 5: messaging, notifications and follow-ups
N27-S5-01 to S5-16 are as revision 1's slice 4 (F-134 to Q-5bu), unchanged. The owner rulings N27-2 to N27-5 are tagged (ask the owner before rejecting).
- **F-136:** the timeline reads the existing `RecallPlanChanged` audit rows (field names only), with no migration. If verify-first finds them unreadable in the timeline's permission scope, the slice stops for a brief amendment.

### Slice 6: practice configuration, wording and merge presentation (migration: provider specialty)
- **N27-S6-01:** section 6 (PD-31).
- **N27-S6-02 to S6-05:** as revision 1 (F-025, F-026 (N27-7, ask the owner before rejecting), F-027, F-028).
- **N27-S6-06:** section 9.
- **N27-S6-07:** O-E8b.
- **N27-S6-08, PD-34:** "Deactivate", "Inactive" and "Reactivate" in user-facing text (ask the owner before rejecting). A U test pins the identifiers as unchanged.
- **N27-S6-09, U-025 and U-026.**
- **N27-S6-10, U-027:** presentation only; MRG-1 stands (ask the owner before rejecting). A U test asserts the merge request and result are identical for the same choices.
- **N27-S6-11, U-021:** a visible header-load failure.
- **N27-S6-12, U-010:** an explicit null check plus a U test.

### Slice 7: reports and measurement (migration: baseline uniqueness)
- **N27-S7-01:** section 7.
- **N27-S7-02, F-217:** "Your baseline period must end before the period you are comparing it to."
- **N27-S7-03, F-157:** a re-measure in the walkthrough. A budget test is added only if it reproduces.
- **N27-S7-04, Q-5ce:** "notes at least 7 days old", plus an explained "Not available".
- **N27-S7-05, case 12.02:** a reconciliation test over a fixed seeded period.

### Slice 8: date-format setting (migration: `PracticeSettings.DateFormat`)
- **N27-S8-01:** section 8.
- **U tests:** the setting's validation, permission and audit; the identity call carries the value; the migration backfill and rollback.
- **C tests:** the formatter for every format × each value class; the guard test; refresh after save.
- **Print test:** each new template version renders "14 Mar 1985", and old documents follow the ALV-N026 fidelity rule (`ALV-N026_PDF_OUTPUT_FIDELITY_REQUIREMENT_DECISION.md`):
  - the recorded historical template version is retained and used;
  - historically accurate values are reconstructed from controlled immutable or versioned source records;
  - the tests assert the required values, calculations, dates, warnings and rendered text and layout;
  - when historical source data cannot be reconstructed and verified, the output is refused with `integrity_mismatch` (or the applicable explicit failure);
  - **no PDF byte comparison and no prior-hash match**: a byte-only difference in a regenerated old PDF is not a failure.

## 11. Permissions, audit and endpoints summary
- **New permissions:** none.
- **New endpoints:**
  - `POST /api/auth/{userId}/temporary-password/reissue` (IssuePasswordResets; onboarding-pending targets only);
  - `GET /api/reports/providers` (any report permission);
  - `GET /api/patients/{id}/appointments` (ViewSchedule);
  - `PUT /api/auth/preferences/workspace-tab-layout` (self only).
- **Changed responses:** `GET /api/auth/permissions` gains `workspaceTabLayout` and `practiceDateFormat` (additive). Security Administration's account summary/detail gains nullable `temporaryPasswordExpiresAtUtc` so it can show pending/expired onboarding state without inferring it in the browser.
- **Audit:**
  - **Reused:** account-target refusal (`self_disable`), extended to every role.
  - **New:** `TemporaryPasswordExpired` sign-in refusal; `TemporaryPasswordReissued`; notification unhidden (F-169); `PracticeDateFormatChanged`.
  - **None:** the tab-layout preference.
- **Migrations:** one each in slices 1 (temporary-password expiry), 3 (`UserPreferences`), 6 (provider specialty), 7 (baseline uniqueness) and 8 (date format). Slices 2, 4 and 5 have none.

## 12. Tests and review route
- **Focused proof:** every acceptance id has the tests named above, with a failure path where one exists. The focused runs are estimated first. The owner approves any run over 5 minutes, any chain run and any broad run.
- **Frontend breadth (BR-7):** after slice 8, on the final tree, one run of the **complete mocked Playwright UI suite**, plus the real-browser visual matrix.
  - This is frontend regression only.
  - If it is estimated over 5 minutes, the owner approves it first. It runs **once**, never per slice.
- **Backend breadth:** the broad backend regression stays deferred to ALV-N028. Not release-certified.
- **Owner walkthrough:** one at the end, on a throwaway database (never AlveraDev), with a step-by-step guide.
- **Review:** a single review after slice 8, unless the reviewer asks for staged review.

## 13. Open questions
None. The specialty source is recorded (section 6), the tab-layout audit is closed (section 5.4), and the D-05 menu is frozen (N27-S3-05).

## 14. Assumptions (logged; 5 of 5)
1. The health body is constant, so passing it in every mode exposes nothing (U-043).
2. "Disable" means the Disable action only; a self role change and self session revoke are unchanged (U-053).
3. Adding the computed column and index does not trip the append-only UPDATE/DELETE guard (verified first, F-216).
4. `GuarantorSummaryView`'s existing server rules are least-privilege as described (verified first, D-10).
5. The old print-template versions stay in place for reprints (ALV-N026 versioning).
