# ALV-N027: owner decision record

Recorded 2026-11-23 (session CC-20261123-q4vn) from the owner's answers to `docs/design/ALV-N027_FINDING_SURVEY.md` and the walkthrough findings in `docs/stabilization/UNASSIGNED_FINDINGS.md`. Wording below is the owner's ruling; where the agent summarises, it says so.

## Sequence (owner)
1. **Dedicated account / Practice Owner story** (PD-04). This is the next implementation item; it gets its own brief and independent review. Story id: to be assigned (working name **ACCT**).
2. **ALV-N027:** usability, navigation, configuration and visual fixes. Surveying and drafting may continue, but implementation does not start until ACCT is independently approved and closed.
3. **Setup-wizard story** (Practice Owner's guided setup).
4. **Release-readiness work** (ALV-N028).

## Findings: where each one goes (owner)
| Finding | Ruling |
|---|---|
| U-023 | ALV-N027, **first**. A missing-file download must never expose raw JSON or error content. |
| U-024, U-025, U-026, U-028, U-029, U-030, U-031 | ALV-N027 |
| U-027 | ALV-N027, **presentation only**; MRG-1 stands (no change to the merge logic) |
| U-034 | ALV-N027: Clinical record copy goes to the Clinical tab; Export patient file and Download readable record go to a clearly labelled "Patient file and exports" section in Details |
| U-035, U-010, U-013, U-014, U-021 | ALV-N027 |
| U-033 | **Not approved for ALV-N027.** A browser view of the server's drives and folders could expose infrastructure paths and creates a dangerous configuration surface. It needs its own security design. A future solution is limited to explicitly approved backup roots, validated on the server, with no general filesystem browsing. |
| U-009, U-012 | Separate later design stories |
| U-018, U-019 | ALV-N028. U-019 is a release-readiness and privacy item, not a cosmetic one. |
| U-032 | Its own later data-source story. No outside city dataset in ALV-N027. |

## ALV-N027 decisions (owner)
- **PD-04:** replaced by the architecture direction in `docs/design/ALV-N027_PD-04_ACCOUNT_OWNER_AND_SETUP_ARCHITECTURE.md`, recorded there unchanged, and moved to the dedicated ACCT story.
- **PD-31:**
  - Providers are Dentist and Hygienist.
  - Specialty is a **searchable standard list** (General Dentistry, Dental Hygiene and the ADA-recognized dental specialties) **plus "Other / custom specialty"**:
    - choosing a standard value stores its stable standard code;
    - "Other" shows a required free-text field;
    - custom values are visibly labelled as custom;
    - there is no unrestricted editable combobox where a typo could look like a standard specialty;
    - the list stays extensible later for jurisdiction-specific deployments.
- **PD-34:** "Deactivate", "Inactive" and "Reactivate" in user-facing language. Internal, API and audit identifiers stay unchanged unless a compatibility review explicitly authorizes changing them.
- **PD-37:**
  - Options are MM/DD/YYYY, YYYY-MM-DD and DD/MM/YYYY; the initial default is MM/DD/YYYY.
  - All printed materials use an unambiguous written form such as "14 Mar 1985".
  - It is a practice setting, not a guess from the browser's locale.
- **N27-1:** prescription workflow unification (D-04) and tooth drawings (E-01) stay out of ALV-N027. The shared dark-theme correction is approved.
- **N27-2 to N27-9:** approved as proposed:
  - N27-2: hidden notifications can be shown and unhidden (reversible);
  - N27-3: names in Sent;
  - N27-4: completing a task marks its own reminder read;
  - N27-5: the subject stays optional;
  - N27-6: the patient bar is hidden by context;
  - N27-7: blocked time is shown;
  - N27-8: grouped menus and workspace tabs, and "Add …" buttons that open forms;
  - N27-9: permission-aware dashboard widgets.

## Next (owner)
Before implementation, a detailed pre-implementation brief for ALV-N027. It covers the raw finding entries and exact scope boundaries, and has a separate security design section for PD-04, which now lives in the ACCT story's own brief. Both briefs go to independent review. No code before approval.

## Addendum 2026-11-26: findings logged after the first rulings (owner)
Recorded in session CC-20261123-q4vn from the owner's ruling of 2026-11-26. The wording follows the owner's ruling.

| Finding | Ruling |
|---|---|
| U-043 | ALV-N027. Fix the false availability banner at its source and test the behaviour in setup mode. |
| U-044 | ALV-N027, as part of the shared dark-theme and accessibility work. |
| U-045 | ALV-N027, resolved by the real dashboard (N27-9). |
| U-046 | ALV-N027. A clear "Add Practice Owner" action that uses the already approved owner-creation workflow. No second ownership mechanism. |
| U-052 | ALV-N027. MFA-page visual spacing only. MFA behaviour does not change. |
| U-053 | **Block self-disable.** No signed-in account may disable itself, whatever its role:<br>• the server enforces it;<br>• the client shows a disabled control with an explanation;<br>• the refused attempt is audited without sensitive data.<br>Another authorized account may still disable it, subject to the existing Deployment Administrator and Practice Owner protections. |
| U-047 | ALV-N027. **Not** word-word-1234, because that does not automatically match the strength of the current random password. Use a cryptographically generated, speech-friendly grouped value from an ambiguity-free alphabet: four groups of four characters, such as `K7MP-V4TX-9RDC-W6HN`. With a 32-character alphabet that is about 80 bits. The existing temporary-password handling, forced change, secret hygiene and one-time display rules are kept. |
| U-048 | Its own separately designed **staff-profile story**, recorded here so it does not stay unassigned. It depends on the setup-wizard story: the wizard's Practice Owner step collects the same profile fields, so the two are designed together or staff profile first (agent's reading; to confirm when that story is briefed). Story id: to be assigned in the plan. |
| U-051 | Its own **security story** for administrator-assisted staff MFA recovery and reset. It is scheduled **after ALV-N027 and before ALV-N028** and the final release regression, so that the final regression covers the finished recovery design. Recovery codes stay the current method until that story closes. Story id: to be assigned in the plan. |
| U-041 | ALV-N028, as pre-existing walkthrough and test debt. |

**Updated sequence:** ALV-N027 → staff MFA recovery story (U-051) → ALV-N028.

The staff-profile story (U-048) and the setup-wizard story are later design stories. The owner places them.

**Instruction (owner):**
- About six coherent implementation slices.
- Each finding maps to exactly one slice and one acceptance test.
- No implementation code before the brief is independently approved.
- Focused runs stay bounded, and no slice runs a broad regression unless one is independently required.

## Addendum 2026-11-26 (2): answers to brief review BRIEFING-R01 (owner)
- **U-047 (replaces the earlier ruling):** the 4x4 grouped design is rejected. The owner wants the temporary password as short as possible, human-memorable, and easy to read and write over the phone.
  - **Format:** Word-Word-NN, two short common words plus two digits, e.g. `Maple-River-42`, drawn from a frozen curated word list.
  - **Expiry:** a temporary password that is not used within **240 hours (10 days)** expires.
  - **Unchanged:** forced change at first sign-in, one-time display, secret hygiene, and the existing 5-attempt / 15-minute lockout.
- **D-10:** included in ALV-N027. It is a read-only guarantor account view with the Billing permission only, in a dedicated billing-presentation slice together with D-09 (billing sub-tabs) and F-193 (payment-method settings move out of the patient Billing tab).
- **Tab grouping (BR-3):** pending. The owner asked to see the original walkthrough wording (D-07, 2026-11-08) before deciding.
- **F-216 (owner's words, condensed):**
  - **Preflight:** before the unique index is applied, the upgrade preflight checks for duplicate baseline keys. If any exist, it stops before any schema change. The message names the duplicate key values and the record ids, with a display limit plus the total count.
  - **Backstop:** the migration has its own database-level duplicate check and fails transactionally with a stable error code.
  - **Nothing automatic:** nothing is deleted, hidden, renamed or retired automatically. Throwaway test databases are recreated.
  - **Cleanup script:** a separate, explicitly dev-only cleanup and report script. It reports only by default and needs an explicit option before it deletes.
  - **AlveraDev:** never modified automatically. The owner reviews its report, backs it up if needed, and runs the cleanup explicitly.
  - **After cleanup:** an ordinary unique index, with no legacy column and no bypass.
  - **Tests:**
    1. a clean upgrade succeeds;
    2. a database with duplicates refuses the upgrade, with no partial schema change and no data loss;
    3. the diagnostic names the duplicates;
    4. after the explicit cleanup, the upgrade succeeds;
    5. concurrent or direct-SQL duplicates are refused by the database.
- **Workspace grouping (BR-3), in progress (2026-11-27):**
  - **Structure:** the owner accepted the agent's security-aligned structure as "very promising":
    - 7 top-level tabs, one level of sub-tabs;
    - each group has a single set of viewers;
    - prescriptions and the composer stay as two sub-tabs (D-04 merge remains a later story, per N27-1).
  - **Tab 2:** named **"Visits"**, the owner's pick "for now" (alternatives considered: Care coordination, Visits & Orders). Sub-tabs: Appointments (new, F-083), Follow-ups, Referrals & labs.
  - **Mitigation the agent proposed:** a tab hint "Appointments, follow-ups, referrals & labs", and the referral/lab notices link directly to the sub-tab.
  - **Remaining names not yet confirmed:** the other top-level names and the chart sub-tab labels.
- **Workspace grouping (BR-3), names final for now (2026-11-27, owner).** These supersede "Visits" above. Labels are cheap to rename later. No extra tab: an 8th tab is considered only after a full walkthrough.

  **Top-level tabs:** Patient · Visits & Orders · Clinical · Tooth chart · Prescriptions · Documents & forms · Billing.

  | Tab | Sub-tabs |
  |---|---|
  | Patient | Summary (new) · Details · Household & guarantor · Record history (was "History") |
  | Visits & Orders | Appointments (new, F-083) · Follow-ups · Referrals & labs |
  | Clinical | Safety · Clinical notes (was "Clinical") · Diagnoses · Treatment plan |
  | Tooth chart | Odontogram · Periodontal |
  | Prescriptions | Prescriptions · Write a prescription (the composer until the D-04 story) |
  | Documents & forms | Documents · Forms |
  | Billing | D-09 sub-tabs + Guarantor account (D-10) |

  - Viewers follow the default permissions as analysed. A group with nothing visible disappears.
  - Still open: the Summary contents, the safety marker on Clinical, and tab counts (proposed as a later story).
- **Workspace tab layout selector (owner addition, 2026-11-27).**
  - **Control:** a "Tab layout" dropdown on the patient workspace tab bar, offering "Grouped" (the default, the grouping above) and "All tabs" (every visible tab at top level, no grouping). The dropdown is chosen over a checkbox because a third grouping may be added later.
  - **Layouts are data:** one tab list with its permissions, plus a small group-and-order table per layout. A future layout is a new table.
  - **Tab addresses do not depend on the layout:** bookmarks, notices, links and F5 work in every layout.
  - **No security change:** a layout only arranges the tabs that the role's permissions already allow. A test covers every role in every layout.
  - **Stored per user account on the server** (owner: "per user account"), so it follows the person across shared workstations.
    - **Agent proposal for the brief:** one forward migration adds a per-user preference store (`TabLayout`, allowed values validated on the server).
    - **Read:** delivered with `GET /api/auth/permissions`.
    - **Write:** a CSRF-protected self-only endpoint. A user can change only their own preference.
    - **Unknown or missing value:** "Grouped".
    - **No audit of this cosmetic preference:** agent proposal, for review.
  - **Theme:** stays per browser. Moving it into the same store is a possible later step, not in ALV-N027 (scope lock).
- **Open items closed (2026-11-27, owner):**
  1. **Patient → Summary sub-tab:** not added in ALV-N027. No finding requires it, and the patient header already shows the key context. The Patient tab therefore opens on Details. Whether to add it is reconsidered after the full walkthrough. Agent recommendation; the owner asked "do we need it, and why", answer pending.
  2. **Safety marker on the Clinical tab:** dropped, because it would duplicate the patient-header safety strip (`SafetyStrip`, shown to roles holding ViewClinicalDocumentation, with its "Open safety details" link), which is already visible on every workspace tab.
  3. **Tab counts and balance:** a deferred story, after all current in-hand work is finished.

## Addendum 2026-11-27 (3): answers to BRIEFING-R02 (owner)
- **U-047, the owner note routed by the reviewer:** the format stays **Word-Word-NN with random digits** (option A). The owner **explicitly accepts the documented ~26.6-bit risk**, including that the lockout does not protect against offline guessing of a stolen hash.
  - **Day-of-birth variant:** the owner first proposed making the digits the day of birth. The agent advised against it: staff accounts hold no date of birth, it would be guessable and weaker, and it would put personal data in a credential. The owner then chose A.
- **D-05 side menu (frozen):** the agent's proposal, with two owner changes:
  - **Find a patient** stands alone, as the most-used item;
  - **Reports** must sit in a group. The agent placed it in Daily work.

  Full table in brief revision 3, N27-S3-05.
- **Menu naming (owner, 2026-11-27, later the same day):**
  - The stand-alone entry reads **"Patients"** (not "Find a patient").
  - The patient group is renamed **"Patient management"**. The owner offered "Patient management" or "Patient administration"; the agent chose "Patient management" because ADMINISTRATION is already a group name. The owner's message said "4"; the agent read it as the patient group (item 3), since that is the heading that clashed.
- **Menu naming, final (owner, 2026-11-27):** the patient group is named **"Patient records"**. It replaces "Patient management".
- **Collapsible menu groups (owner, 2026-11-27):** option A. Groups collapse and expand; all open by default; the current page's group is always open; Dashboard and Patients never collapse; the state is remembered **per browser** (keyed by user), not on the server. Alternatives declined: B (always expanded), C (accordion). Recorded in brief revision 3, N27-S3-05.

## Addendum 2026-11-27 (4): U-047 phrase format (owner; Amendment A1)
- **Request:** while reviewing the 1,024-word list, the owner asked whether the words could come from two groups so that any word from the first and any from the second form a phrase with meaning. The agent confirmed it is a known technique (adjective + noun).
- **Options offered:** A 1,024 × 1,024 + 2 digits (26.6 bits); B 512 × 2,048 + 2 digits (26.6 bits); C 256 × 1,024 + 2 digits (24.6 bits); D 256 × 1,024 + 3 digits (~27.97 bits).
- **Special character:** the owner asked about 256 × 1,024 + 2 digits + a special character. The agent advised against it: a fixed symbol adds no strength; a random one from 8 adds 3 bits (~27.6) but is hard to name, find and type over the phone.
- **Decision: D, `Adjective-Noun-NNN`** (e.g. `Silver-Harbor-427`), ~27.97 bits, 13 to 17 characters. Recorded in the brief as Amendment A1 (section 0b and N27-S1-04), for independent review before the generator is written.


## Addendum 2026-11-27 (5): U-047 word lists after AMENDMENT-A1-R01 (owner)
- **Adjectives:** the owner reviewed all 256 and struck 43 (oaken, tufted, swanky, ... fond, kingly, focal, cubic, limber, twisty, inky, waxy), approving each replacement.
- **Nouns, 7 letters allowed:** fewer than 1,024 familiar 4-to-6-letter nouns pass every rule. The owner allowed 7-letter nouns **on one condition: only very common, very well-known words, nothing strange, odd or forgotten.** The longest password becomes 18 characters; strength is unchanged.
- **Noun list:** the owner approved the complete 1,024-word list. To reach exactly 1,024 the agent dropped "bracer", one of the 77 words it had flagged as weak.
- Recorded in the brief, section 0b (R02 resubmission), with the SHA-256 of both lists.

## Addendum 2026-11-27 (6): U-047 temporary-password reissue lifecycle (owner; Amendment A2)
- **Correction:** the current product issues an `Adjective-Noun-NNN` temporary password only when an account is created. Its existing **Issue password reset** action instead creates a one-hour, single-use reset token that lets the account holder choose a permanent password. The two mechanisms have different purposes and neither replaces the other.
- **Owner decision:** add a separate **Reissue temporary password** action for an account that is still awaiting its initial required password change (`MustChangePassword = true`). It is available before or after the original temporary password expires.
- **Reissue result:** the old temporary password stops working immediately; a new `Adjective-Noun-NNN` value is displayed once; its expiry becomes 240 hours from the reissue; the forced-change requirement remains; outstanding reset tokens and open sessions for the target are invalidated; and no secret is logged or audited.
- **Established accounts:** once the account holder has chosen a permanent password (`MustChangePassword = false`), temporary-password reissue is refused. Later recovery uses the existing one-hour reset token.
- **Reset path preserved:** issuing a reset token alone does not clear or extend the temporary-password expiry. Successfully completing the reset clears `MustChangePassword` and `TemporaryPasswordExpiresAtUtc` and leaves a permanent password.
- **Deployment Administrator:** the new action does not apply; its console-token recovery remains the only recovery path.
- **Owner intent:** the application must not preserve a missing onboarding operation merely because the current code does not yet contain it. Amendment A2 adds the operation as part of U-047.

## Addendum 2026-11-27 (7): U-014 money boxes (owner)
- **Question:** the 11 billing money boxes accept letters; block invalid characters while typing, or refuse on save?
- **Decision: refuse on save.** Typing is never blocked. On save, a box that is not dollars and cents (digits, at most two decimal places) shows "Enter an amount in dollars and cents, like 25.00" beside it and nothing is sent. The server check stays.

## Addendum 2026-11-28 (8): S3-12 patient appointments order (owner)
- **Question:** the brief said "newest upcoming first", which is unclear for future appointments; the code (b74a97a) lists upcoming appointments soonest first, then past ones most recent first. Keep the code or change it?
- **Decision: soonest upcoming first** (then past, most recent first). The code stands; the brief's N27-S3-12 wording is corrected. The Rebook link is the existing "Book another appointment" link (`/schedule?patient=<id>`).

## Addendum 2026-11-28 (9): S3-01 dashboard content (owner; Amendment A3)
- **"Alerts" (N27-9):** the owner first ruled that it means patient-safety alerts waiting for review, not notification-inbox items or backup status. After AMENDMENT-A3-R01 (CHANGES_REQUIRED), the owner removed the safety widget altogether (`docs/design/ALV-N027_AMENDMENT_A3_OWNER_DECISION_01.md`): patient-safety information stays in the patient's own safety panel; no replacement widget.
- **Dashboard:** today's schedule (ViewSchedule), my follow-ups due (ViewFollowUps), unread messages (exact count via a new optional `unread=true` filter on `GET /api/messages`), and the existing conditional setup notices. No capped list length is shown as a total; "today" is the practice day, never the browser's.
- Recorded in the brief as Amendment A3 (section 0d); **AMENDMENT-A3-R02 ACCEPTED** for S3-01 only.

## Addendum 2026-11-28 (10): S3-11 form presentation (owner; Amendment A4)
- **Owner:** keep the application-wide form-presentation work inside ALV-N027 as S3-11, before the remaining add/edit work (`docs/design/ALV-N027_S3-11_FORM_PRESENTATION_OWNER_DIRECTION.md`). Four patterns adopted: side panel, dialog, own page, inline.
- **Owner rulings:** message reply stays inline (row 42); prescriptions deferred to D-04 (rows 107-108); Patient Details becomes a read-only view plus an edit page (row 12); Calendar and Visit Board panels non-modal; discard question inside the surface; the document-filter fold is wanted later (U-056); the missing confirmations are for another story or session (U-057).
- Recorded in the brief as Amendment A4 (section 0e); **AMENDMENT-A4-R03 ACCEPTED**.

## Addendum 2026-12-01 (11): slice 5 Part 0 rulings (owner)
- **F-143 (N27-S5-08), owner-approved correction to the brief:** the brief and the survey named three sites that bypass the shared actor-name rule. Verify-first found only two: `ImportIntakeService` (import batch creator) and `ExportHistoryService` (export requester). The third, `AuthController.ListUsers` (`LinkedStaffDisplayName`), is not an actor name. It is null on purpose when an account has no linked staff profile, which drives the "Legacy account without a staff profile" label and the Practice Owner check, so it is **excluded** and stays unchanged. The two real sites use `ClinicalNames.ResolveAsync`: staff display name, else username or "Deployment Administrator"; "Unknown staff member" only when no account exists.
- **F-169:** Unhide is kept (not dropped or deferred). It needs a trigger migration under Addendum 03, an exception to "no migration".
- **F-136:** recall changes in the follow-up timeline under Addendum 04 (an index migration). Legacy rows are shown generically, and old audit text is never parsed.
- **F-132:** tests and documentation only. **F-135:** the reason is the opt-out reason only. **S5-12:** completion only (not Cancel); all recipients and due times of that task. **Q-5br:** a fixed field-name allowlist, never values. **Q-5bu:** answered, no change.

## Addendum 2026-12-09: U-051 story assignment (owner)
- **Story id:** U-051 is assigned to **ALV-N033**, plan item **64a**. The original U-051 ruling above is unchanged.
- **Order:** ALV-N027 → ALV-N033 → ALV-N029 → ALV-N028. The ALV-N028 integrated candidate includes ALV-N033 and ALV-N029.
- **Dependencies:** ALV-N027, ALV-N030-C01, ALV-N030-C02.
- **Approved briefing scope:** administrator-assisted staff MFA reset with re-authentication, a reason, server-side authorization, revocation of sessions and recovery codes, re-enrolment at the next sign-in, and privacy-safe audit.
- **Excluded:** self-service turn-off, self-reset, Deployment Administrator console recovery, and changes to enforcement policy.
- **For the brief:** it must settle the exact permission, the protected-account rules and the regression route before implementation approval.
- **ID note:** ALV-N031 was not used because the ALV-N021 records already use it (`docs/design/ALV-N021_PLAN_CHANGE_PROPOSAL.md`).

## Addendum 2026-12-10: setup wizard, staff profiles and pre-ALV-N028 order (owner)
- **Wizard and staff profiles before ALV-N028:** the guided Practice Setup wizard is **ALV-N034** (plan item 65f) and the staff-profile story (U-048) is **ALV-N035** (plan item 65e). Both come before ALV-N028.
- **Staff profile in the wizard (revised the same day):** the wizard launches with the existing staff profile; ALV-N035 is built after the wizard closes, with no overlap unless the owner explicitly approves it.
- **Order:** ALV-N034 → ALV-N035 → ALV-N036 → ALV-N031 → ALV-N032 → ALV-N028 (the appointment order follows OD-36 in the ALV-N021 record).
- **Estimate:** the wizard is the week-one target; 16 to 20 working days for all five (11 to 14 is a stretch target only).
- **Brief:** one combined brief, `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md`, approved in two separate review decisions: Part A (wizard) first, Part B (the other four) after.
- **Later stories:** ALV-N037 to ALV-N045 get ids now; release placement pending (plan, recorded later stories table).
- **Records:** the agent writes the plan, status and ledger entries; the independent reviewer checks them against the owner decisions.
- **Correction:** the 2026-12-09 ID note above was wrong. ALV-N031 is reserved for confirmation reminders in the ALV-N021 proposal, not used by another story; it now carries that story.
- **Source:** `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md`, section 11.
