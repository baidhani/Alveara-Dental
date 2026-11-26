# ALV-N027 pre-implementation brief (revision 1): messaging, follow-ups, reports, navigation, configuration and onboarding

**Story:** ALV-N027, plan item 64 (R05 PKG-13 and PKG-14). **Session:** `CC-20261123-q4vn`. **Date:** 2026-11-26.
**Base:** `c636667` (origin/main `959b457`). ALV-N030, ALV-N030-C01 and ALV-N030-C02 are COMPLETE.

**Sources:**
- Finding survey: `docs/design/ALV-N027_FINDING_SURVEY.md` (`48330fd`), read-only, at `173a4dd`.
- Owner decision record: `docs/design/ALV-N027_OWNER_DECISION_RECORD.md` (`d459025`), plus its addendum of 2026-11-26.
- Plan text: `docs/design/MANUAL_E2E_STABILIZATION_PLAN_R05.md`, lines 436-515.
- Register: the 70 rows of `docs/stabilization/DISPOSITION_REGISTER.json` with `homePackage` PKG-13 (24 rows) or PKG-14 (46 rows). They were reconciled on 2026-11-26: every row appears in section 3.
- Walkthrough findings: `docs/stabilization/UNASSIGNED_FINDINGS.md`, rows the owner assigned to ALV-N027.

**Review route:**
- Focused proof per slice. `fullRegression: DEFERRED_TO_ALV-N028`; not release-certified.
- Two-stage review only if a slice's change risk independently requires a broad regression (section 8 names the one candidate).
- No implementation code is written before this brief is independently approved.

## 0. Gates before code
1. This brief is independently approved.
2. Each slice starts with its "verify first" items (section 4). A verify step that contradicts this brief stops the slice; the brief is corrected and the change is disclosed before code.
3. The code of each slice is shown to the owner before its focused test run (standing rule). Runs over 5 minutes need the owner's approval.
4. The PDF templates are SHA-pinned (ALV-N026). Slice 6 changes printed dates, so it must re-pin them, and it discloses each changed pin.

## 1. Scope rulings already made (owner)
- **In scope:** PKG-13 groups A and B; PKG-14 groups A (residue), B, C, D and E; owner-assigned U findings: U-010, U-013, U-014, U-021, U-023 (**first**), U-024 to U-031, U-034, U-035, U-043, U-044, U-045, U-046, U-047, U-052, U-053.
- **Out of scope:**
  - D-04 (prescription workflow unification) and E-01 (tooth drawings): N27-1, both separate stories.
  - U-033 (server folder browsing): needs its own security design.
  - U-009, U-012: later design stories.
  - U-018, U-019, U-041: ALV-N028.
  - U-032: its own data-source story.
  - U-048: the staff-profile story.
  - U-051: the staff MFA recovery story, scheduled after ALV-N027 and before ALV-N028.
- **Already delivered by ALV-N030 and its companions:** F-016 / PD-04 (in-app staff accounts, forced change, the register endpoint's off switch, Practice Owner, Deployment Administrator). Its only residue here is F-018.
- **Fixed rules carried in:**
  - PD-31: providers are Dentist and Hygienist; specialty is a standard coded list plus "Other / custom".
  - PD-34: "Deactivate / Inactive / Reactivate" in user-facing text only.
  - PD-37: MM/DD/YYYY (default), YYYY-MM-DD and DD/MM/YYYY; print always uses "14 Mar 1985"; a practice setting.
  - N27-2 to N27-9 as recorded.
  - Messages never become clinical documentation (plan acceptance).

## 2. Cross-cutting rules for every slice
- **Wording, not identifiers:** PD-34 and the other wording changes touch user-facing text only. API codes, audit event names, enum values and database values are unchanged.
- **Audit:** every new refusal or setting change writes an audit row that holds ids and rule codes only, never a password, temporary password, MFA secret, message body or note text.
- **Migrations:** forward only; one per slice at most; each names its rollback test and joins `RealMigrationInventory` if it calls the real migrator.
- **External calls:** none are added. The story is local-only.
- **Errors:** no empty `catch`. Client fetch failures show a message (U-021 removes one silent catch).
- **Accessibility:** every new control has an accessible name. Every visual slice is checked in a real browser at 1280 px and 390 px, and at 200 % zoom, in both themes. A pure CSS change cannot be proven by unit tests alone (lesson from ALV-N023).

## 3. Finding-to-slice map (every register row and every assigned U finding; each has exactly one slice and one acceptance id)
Verdict words as in the survey.
- **Proof** gives the kind of test:
  - **U**: server unit or integration test;
  - **C**: client component test (vitest);
  - **B**: real-browser check (Playwright or a recorded owner walkthrough step);
  - **W**: walkthrough recheck only (no code change expected).

| Finding | Verdict | Slice | Acceptance id | Proof |
|---|---|---|---|---|
| U-023 | CONFIRMED (owner: first) | 1 | N27-S1-01 | U + C + B |
| U-043 | CONFIRMED | 1 | N27-S1-02 | U + C |
| U-053 | CONFIRMED | 1 | N27-S1-03 | U + C |
| U-047 | CONFIRMED | 1 | N27-S1-04 | U |
| U-052 | CONFIRMED | 1 | N27-S1-05 | C + B |
| F-018 | CONFIRMED | 1 | N27-S1-06 | C |
| F-016 | delivered by ALV-N030 | 1 | N27-S1-07 (register closure note, no code) | none (cites ALV-N030 approval) |
| F-096, F-176, F-194, D-01 | CONFIRMED / DECISION made | 2 | N27-S2-01 | C + B |
| F-139, F-167, F-168 | CONFIRMED | 2 | N27-S2-02 | C + B |
| U-044 | CONFIRMED | 2 | N27-S2-03 | B (contrast measured) |
| U-028 | CONFIRMED | 2 | N27-S2-04 | B |
| U-035 | CONFIRMED | 2 | N27-S2-05 | C + B |
| U-013, U-014 | CONFIRMED | 2 | N27-S2-06 | B |
| F-075 | CONFIRMED | 2 | N27-S2-07 | C |
| F-019 | CONFIRMED | 2 | N27-S2-08 | C |
| F-020 | CONFIRMED | 2 | N27-S2-09 | C |
| D-02 | DECISION made (N27-8) | 2 | N27-S2-10 | C + B |
| F-213, F-215 | CONFIRMED | 2 | N27-S2-11 | C + B |
| F-161 | CONFIRMED | 2 | N27-S2-12 | B (390 px, 200 %) |
| F-162, F-163 | NOT_REPRODUCED | 2 | N27-S2-13 | B recheck; fixed only if reproduced |
| F-008, U-045 | CONFIRMED / DECISION made (N27-9) | 3 | N27-S3-01 | C + B |
| U-046 | CONFIRMED | 3 | N27-S3-02 | C + B |
| F-034 | DECISION made (N27-6) | 3 | N27-S3-03 | C |
| F-035 | CONFIRMED | 3 | N27-S3-04 | C |
| D-05 | DECISION made (N27-8) | 3 | N27-S3-05 | C |
| F-022, F-031, F-159, O-G1b | ADDRESSED / PARTLY | 3 | N27-S3-06 | C (menu per role, table-driven) + U (System Status API for non-admin) |
| O-G1a | NOT YET CHECKED | 3 | N27-S3-07 | C |
| F-158 | CONFIRMED | 3 | N27-S3-08 | U + C |
| D-07 | DECISION made (N27-8) | 3 | N27-S3-09 | C + B |
| D-08 | DECISION made (N27-8) | 3 | N27-S3-10 | C |
| F-083 | CONFIRMED | 3 | N27-S3-11 | C |
| F-200 | CONFIRMED | 3 | N27-S3-12 | C |
| F-160 | CONFIRMED | 3 | N27-S3-13 | C |
| U-034 | owner ruling | 3 | N27-S3-14 | C |
| U-024 | CONFIRMED | 3 | N27-S3-15 | C |
| U-029 | CONFIRMED | 3 | N27-S3-16 | U |
| U-030 | CONFIRMED | 3 | N27-S3-17 | C |
| U-031 | CONFIRMED | 3 | N27-S3-18 | C |
| F-134, Q-5bv | CONFIRMED / ANSWERED | 4 | N27-S4-01 | C |
| F-169 | DECISION made (N27-2) | 4 | N27-S4-02 | U + C |
| F-140 | CONFIRMED | 4 | N27-S4-03 | C |
| F-141 | CONFIRMED | 4 | N27-S4-04 | C + B |
| F-142 | DECISION made (N27-3) | 4 | N27-S4-05 | U + C |
| Q-5bw | DECISION made (N27-5) | 4 | N27-S4-06 | U (optional subject kept, asserted) |
| Q-5by | ANSWERED | 4 | N27-S4-07 | U (existing behaviour asserted) |
| F-143 | CONFIRMED (3 places) | 4 | N27-S4-08 | U |
| F-132 | CONFIRMED | 4 | N27-S4-09 | U + C |
| F-135 | CONFIRMED | 4 | N27-S4-10 | U + C |
| F-136 | CONFIRMED | 4 | N27-S4-11 | U + C |
| Q-5bo | DECISION made (N27-4) | 4 | N27-S4-12 | U |
| Q-5bx | ANSWERED | 4 | N27-S4-13 | C (help text) |
| Q-5br | CONFIRMED | 4 | N27-S4-14 | U |
| Q-5bt | ANSWERED by code | 4 | N27-S4-15 | W |
| Q-5bu | ANSWERED (by design) | 4 | N27-S4-16 | none: recorded as answered; a sliding session is a security-posture change outside this story |
| F-023, F-024 | DECISION made (PD-31) | 5 | N27-S5-01 | U + C |
| F-025, O-E6a, O-E6b | CONFIRMED | 5 | N27-S5-02 | C |
| F-026 | DECISION made (N27-7) | 5 | N27-S5-03 | U + C |
| F-027 | CONFIRMED | 5 | N27-S5-04 | C |
| F-028 | CONFIRMED | 5 | N27-S5-05 | U |
| O-E7a, O-E8a, O-E8c, O-E9a, O-E10a | OBSERVATION | 5 | N27-S5-06 | C, or a recorded "no change" ruling per row |
| O-E8b | OBSERVATION (= Q-5bu) | 5 | N27-S5-07 | none: cross-reference to N27-S4-16 |
| PD-34 | DECISION made | 5 | N27-S5-08 | C (text sweep) + U (identifiers unchanged) |
| U-025, U-026 | CONFIRMED | 5 | N27-S5-09 | C |
| U-027 | owner: presentation only, MRG-1 stands | 5 | N27-S5-10 | C + U (merge result unchanged) |
| U-021 | CONFIRMED | 5 | N27-S5-11 | C |
| U-010 | CONFIRMED | 5 | N27-S5-12 | build (warning count) + U |
| F-216 | CONFIRMED | 6 | N27-S6-01 | U |
| F-217 | CONFIRMED | 6 | N27-S6-02 | U |
| F-157 | NOT_REPRODUCED | 6 | N27-S6-03 | W re-measure; budget test only if reproduced |
| Q-5ce | ANSWERED | 6 | N27-S6-04 | C |
| case 12.02 | NOT YET CHECKED | 6 | N27-S6-05 | U |
| PD-37 (PKG-14 E) | DECISION made | 6 | N27-S6-06 | U + C + print test |
| D-04, E-01 | out of scope (N27-1) | none | N27-X-01 | register note, no code |

**Count check:**
- All 70 register rows appear above: every F, D, E, Q and O id of PKG-13 and PKG-14. F-016 has a closure note.
- All 22 assigned U findings appear above.
- Case 12.02 and PD-37 have their own rows.

## 4. Slices (one pattern at a time; each is committed as wip, its code is shown before its run, and each ends with a focused run)

### Slice 1: accounts and safety corrections (U-023 first)
**Verify first:**
- `DocumentEntries.tsx:77` and the picture's "Open in a new tab" path.
- `StartupModeMiddleware` allow-list.
- `AccountService` disable path and `AccountTargetRules`.
- `StaffMemberService.GenerateTemporaryPassword`.
- The MFA page markup.

- **N27-S1-01 (U-023):** a download or open of a document whose file is missing never shows raw JSON.
  - Every download and open path goes through the existing pre-check that the Open button uses. A 409 `file_missing` shows the existing "file is missing" message in the page.
  - The server's response stays unchanged, and it is still audited as today.
  - Tests:
    - C: plain Download and "Open in a new tab" both pre-check;
    - U: the 409 body holds no path or exception text;
    - B: one browser check with a removed file.
- **N27-S1-02 (U-043):** `GET /api/health` passes `StartupModeMiddleware` in every mode (Setup, InstallationIncomplete, UpgradeRequired, Normal).
  - It returns the same minimal body as today, with no mode detail and no data.
  - The client's connection check then reads a running server as reachable. No client special-casing of 503 bodies is added (fix at the source, owner ruling).
  - Tests:
    - U: health is 200 in each mode, and every other non-allow-listed `/api` route is still 503;
    - C: the setup page with a healthy server shows no unavailable banner;
    - C: with the server unreachable, the banner still shows.
- **N27-S1-03 (U-053):** no signed-in account may disable itself, whatever its role.
  - **Server:** the self check moves ahead of the administrator shortcut in `ApplyTargetRulesAsync`. When `actorId == target.Id` and the action is Disable, the server throws `AccountTargetNotAllowedException("self_disable")` for every role. The existing refusal path then refuses with the existing status and code, changes nothing, and writes the existing refusal audit row (actor id, target id, rule code `self_disable`; no other data).
  - **Other accounts:** another authorized account can still disable it, subject to the existing last-administrator, Deployment Administrator and Practice Owner protections, which are unchanged.
  - **Client:** on the signed-in account's own row, Disable is disabled with the visible text "You cannot disable your own account." It is associated with the control by `aria-describedby`.
  - Tests:
    - U: an administrator, the Deployment Administrator and the Practice Owner each disabling themselves are refused, the account stays enabled, and exactly one audit row holds only ids and the rule;
    - U: a second administrator disabling the first still succeeds, and the existing owner and last-admin refusals are unchanged;
    - C: the own-row control is disabled with the explanation, and other rows are unaffected.
- **N27-S1-04 (U-047):** `GenerateTemporaryPassword` returns four groups of four characters joined by `-`.
  - The characters come from the 32-character alphabet `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no 0/O, 1/I/L), each chosen by `RandomNumberGenerator.GetInt32(32)`. That is 16 × 5 = **80 bits**.
  - **Disclosure:** the current 16-character, 57-symbol value is about 93 bits. The owner accepted 80 bits explicitly.
  - Unchanged: the hyphens are part of the password as typed; one-time display, forced change at first sign-in, no logging, and the existing password policy (19 characters ≥ 12).
  - Tests:
    - U: the format regex, alphabet membership, 10 000 samples with no repeat and every symbol used;
    - U: the generated value passes the password policy and signs in once, then the forced change applies;
    - U: no log line contains it (the existing secret-hygiene test is extended).
- **N27-S1-05 (U-052):** spacing only on the Multi-factor authentication page: below the amber notice, between the two buttons, and below the success message.
  - It uses existing spacing tokens, with no change to text, order, routes or calls.
  - Tests: C, the existing MFA page tests pass unchanged; B, one browser screenshot comparison at 1280 px (the gap is measured, not eyeballed).
- **N27-S1-06 (F-018):** a "Back to users" link on the User details page.
- **N27-S1-07 (F-016):** the register row is closed against ALV-N030's approval. No code.

**Focused run:** the account, startup-mode, staff-member, MFA-gate, document-download and audit-immutability groups, with their client tests. Expected under 5 minutes, using the measured durations of those groups.

### Slice 2: shared visual foundation (one global change, then page checks)
**Verify first:**
- `styles/global.css`, the shared `Button` and `FormField`, and `ConfigEntityPanel`.
- Count the raw `<button>` and `<input>` uses again (survey: 59 and 81 files).

- **N27-S2-01:** themed base styles for `input`, `select`, `textarea` and `button` in `global.css`, from tokens, in both themes. Raw controls then match the shared ones without a per-page edit.
- **N27-S2-02:** notification toggles get spacing and a theme-aware style; the urgent banner colours come from tokens (F-139, F-167, F-168).
- **N27-S2-03 (U-044):** link colour token; links on the dark background meet WCAG AA 4.5:1, measured in the browser.
- **N27-S2-04 (U-028):** a styled file input with spacing.
- **N27-S2-05 (U-035):**
  - empty status boxes are not rendered;
  - the export result is a message, not button-styled;
  - the "Open the existing patient" link uses the link token.
- **N27-S2-06 (U-013, U-014):** define the missing `alv-dx__field` style; money inputs get a bounded width (U-014 (a)). U-014 (b) is verified in this slice and fixed in the same pattern.
- **N27-S2-07 (F-075):** one busy pattern: the shared Button `busy` state (disabled with a spinner and an accessible "working" name) and a list-reload indicator.
- **N27-S2-08 (F-019):** read-only styling for `FormField` (no editable affordance; `aria-readonly`).
- **N27-S2-09 (F-020):** opening `ConfigEntityPanel`'s add or edit form scrolls it into view and focuses its first field.
- **N27-S2-10 (D-02):** one tab component pattern with a visible shape and selected state, and `role=tablist` semantics. Adopting it on every page happens in slice 3.
- **N27-S2-11 (F-213, F-215):** the permission matrix gets a sticky header and caption, and only non-default cells are marked.
- **N27-S2-12 (F-161):** a collapsible menu below a declared breakpoint; no horizontal page scroll at 390 px or 200 % zoom.
- **N27-S2-13 (F-162, F-163):** rechecked at real widths and recorded; fixed only if they reproduce.

**Proof:**
- C: the shared component tests.
- B: one Playwright visual pass of about 10 named pages at 1280 px and 390 px in both themes, with axe and no new violations.
- The page list is fixed in the slice's first commit.

**Focused run:** client vitest plus that Playwright pass. Its time is estimated before the run; if over 5 minutes, the owner is asked.

### Slice 3: navigation, dashboard, menus and workspace structure
**Verify first:**
- `DashboardPage.tsx`, `PatientHeader.tsx` and `moduleRegistry.ts`.
- The approved owner-creation call (ALV-N030-C01 / U-046 single owner-creation call).
- `ReportsHubPage.tsx:59` and `ConfigurationController.cs:250`.

- **N27-S3-01 (F-008, U-045):** a real dashboard replaces the ALV-N001 placeholder and its subtitle.
  - Widgets, each shown only with its permission (N27-9): today's schedule, my follow-ups due, unread messages, alerts, and for administrators the Practice Owner / setup notices.
  - No widget makes a call its viewer is not allowed to make. The test asserts that per role.
- **N27-S3-02 (U-046):** the Practice Owner notice has a button "Add Practice Owner".
  - It opens the existing owner-creation form and submits through the **already approved owner-creation endpoint** (ALV-N030-C01). No new endpoint, no new permission, no second ownership mechanism.
  - Tests: C, the button calls the existing client function; U, an existing owner-creation test is re-run unchanged as proof that nothing new exists server-side.
- **N27-S3-03 (F-034):** the patient bar is hidden on administration, report and registration routes, by a route-context flag.
- **N27-S3-04 (F-035):** Register patient never shows a previously selected patient.
- **N27-S3-05 (D-05):** a grouped menu from `moduleRegistry` groups. The groups are proposed in the slice's first commit and shown to the owner before tests. Menu entries still obey permissions.
- **N27-S3-06 (F-022, F-031, F-159, O-G1b):** a table-driven menu-per-role test against the permission matrix (chain row 1.07), plus a server check that a non-administrator cannot read System Status administrator sections.
- **N27-S3-07 (O-G1a):** no user-facing message names an internal permission code. Find, reword and test.
- **N27-S3-08 (F-158):** the Schedule report loads providers for any role allowed to view that report.
  - Through the existing scheduling provider list, if verify-first shows it exposes only display data under a report or scheduling permission. Otherwise through a new read-only endpoint, permission-gated, that returns ids and display names only.
  - Tests: U, permitted 200 and unpermitted 403; C, the filter.
- **N27-S3-09 (D-07):** workspace tabs grouped (Diagnoses and Treatment plan under Clinical), using the slice 2 tab pattern. Existing tab URLs keep working or redirect.
- **N27-S3-10 (D-08):** create forms open from an "Add …" button rather than being shown blank.
- **N27-S3-11 (F-083):** a workspace Appointments tab (the patient's appointments, with a rebook link to the scheduler).
- **N27-S3-12 (F-200):** "Go to …" links where a tab tells the user to use another tab.
- **N27-S3-13 (F-160):** a not-found id shows "Not found" with no Retry.
- **N27-S3-14 (U-034):**
  - the Clinical record copy moves to the Clinical tab;
  - Export patient file and Download readable record move to a labelled "Patient file and exports" section in Details.
- **N27-S3-15 (U-024):** the import success panel shows the MRN and not the internal Patient ID.
- **N27-S3-16 (U-029):** audit rows show a resolved name (the ALV-N025 naming rule) instead of "EntityType guid", with the id only as a fallback.
- **N27-S3-17 (U-030):** the manager's matrix view shows only the part they can change as editable and labels the rest read-only.
- **N27-S3-18 (U-031):** the badge names its case.

**Existing specs affected:** `shell.spec.ts` (dashboard text) and specs that click renamed tabs. Their updates are selector or text only, each listed.

**Focused run:** client tests, the touched server tests, and the affected Playwright specs. The estimate is stated first.

### Slice 4: messaging, notifications and follow-ups (PKG-13 A)
**Verify first:**
- `NotificationBell.tsx` and `NotificationsPage.tsx`.
- `MessageService.cs` and `MessagesPage.tsx`.
- `ImportIntakeService.cs:137`, `ExportHistoryService.cs:40` and `AuthController.cs:307`.
- `FollowUpsPanel.tsx`, `PatientRecallCard.tsx` and `RecallAdminService.cs`.
- `FollowUpService.WorkQueue.cs:80` and `ExternalCaseService.cs:103,127`.

- **N27-S4-01 (F-134, Q-5bv):** after the page's own actions, the bell and the banner refresh at once, through a shared refresh signal. Polling stays at 60 s.
- **N27-S4-02 (F-169, N27-2):** a Show hidden view and Unhide, reversible and audited (ids only), plus a confirmation on Clear history. Nothing is deleted.
- **N27-S4-03 (F-140):** Reply pre-fills To with the original sender. There is no Reply all (survey recommendation, unchanged).
- **N27-S4-04 (F-141):** the thread reads as a conversation:
  - own messages are aligned on one side;
  - each message shows its sender and time;
  - plain text only. It stays a message, never clinical documentation.
- **N27-S4-05 (F-142, N27-3):** Sent rows name the recipients (up to 3, then "+k") and who has read the message. The data comes from the existing read records.
- **N27-S4-06 (Q-5bw, N27-5):** the subject stays optional; a test asserts it.
- **N27-S4-07 (Q-5by):** the existing behaviour (one `MessageReceived` notice per recipient) is asserted.
- **N27-S4-08 (F-143):** all three places use the shared actor-name rule (`ClinicalNames.ResolveAsync`: display name, else username). "Unknown staff member" appears only for a missing account.
- **N27-S4-09 (F-132):** system-created follow-up tasks appear under Closed and All, or carry an explanation. The exact filter is identified in verify-first.
- **N27-S4-10 (F-135):** removing the opt-out clears the stored reason, on the server and in the client.
- **N27-S4-11 (F-136):** recall-plan changes show in the Follow-ups timeline.
  - They are read from the existing `RecallPlanChanged` audit rows (field names only, no values), so there is **no migration**.
  - If verify-first shows that the audit rows cannot be read safely in the timeline's permission scope, the slice stops and the brief is corrected.
- **N27-S4-12 (Q-5bo, N27-4):** completing a task marks its own due notice read, in the same transaction. It is idempotent: a repeated completion changes nothing.
- **N27-S4-13 (Q-5bx):** help text: "one reminder per task and due time".
- **N27-S4-14 (Q-5br):** the lab-case "Edited" history names the changed fields, never their values.
- **N27-S4-15 (Q-5bt):** recheck in the walkthrough.
- **N27-S4-16 (Q-5bu):** recorded as answered.

**Focused run:** notification, message, follow-up, recall and external-case groups, plus client tests. Real-backend specs (notifications, follow-ups, work-queue, external-cases) only within the 5-minute rule, otherwise with the owner's approval.

### Slice 5: practice configuration, wording and merge presentation
**Verify first:**
- The provider and staff-profile model.
- `AvailabilityTab.tsx`, `SchedulingPreviewTab.tsx`, `ProcedureCatalogPage` and `ProcedureCatalogService.cs:133`.
- Every user-facing "Inactivate", by grep.
- The merge review page.
- `UnscheduledTreatmentJobs.cs:121`.

- **N27-S5-01 (F-023, F-024, PD-31):**
  - **Who may be a provider:** only staff whose account role is Dentist or Hygienist can be marked provider. The server enforces this (400 with a field error); the client offers it only for those roles.
  - **Specialty:** a searchable standard list. Choosing a value stores a stable code; "Other" requires free text and is labelled "Custom".
  - **Migration:** one forward migration adds `SpecialtyCode` and `SpecialtyCustomText`. Existing free-text values map to a code only on an exact case-insensitive name match, otherwise to Custom, and the count of each is reported. Rollback test included.
  - **Existing providers:** existing provider flags on other roles are **not** removed by the migration. They are listed in the migration report and shown as "needs review" in configuration (no silent change to scheduling). This is an assumption; see section 9.
- **N27-S5-02 (F-025, O-E6a, O-E6b):** the window row error clears on change, revert and save; Save is disabled for an invalid row.
- **N27-S5-03 (F-026, N27-7):** the Scheduling preview shows blocked time from the existing blocked-time data. Read-only, no new write path.
- **N27-S5-04 (F-027):** "Add a procedure" moves to the top.
- **N27-S5-05 (F-028):** the duplicate-code message uses the code system's display name.
- **N27-S5-06 (O-E7a, O-E8a, O-E8c, O-E9a, O-E10a):** each is fixed where cheap, or recorded with a reason in the evidence. Nothing is left silent.
- **N27-S5-07 (O-E8b):** cross-reference to Q-5bu.
- **N27-S5-08 (PD-34):** a sweep of user-facing text: "Inactivate" becomes "Deactivate" on buttons and messages, "Inactive" is the status label, and "Reactivate" is the reverse action.
  - A U test asserts that the API codes, audit event names and enum values are byte-identical.
  - A C test asserts the visible words.
- **N27-S5-09 (U-025, U-026):**
  - the duplicate-pair actions say where a merge happens;
  - the swap control's label and help text match what it does;
  - the different-person checkbox is out of the red warning.
- **N27-S5-10 (U-027):** one field table with a radio per record, presentation only. The U test asserts the merge request sent and the result are identical to today's for the same choices (MRG-1).
- **N27-S5-11 (U-021):** the practice-header fetch failure shows "The practice header could not be loaded" on the preview. No silent catch.
- **N27-S5-12 (U-010):** CS8604 is resolved by an explicit null check with defined behaviour (a task without a source key is not the same episode), plus a U test.

**Focused run:** configuration, provider, procedure-catalogue, merge, recall-job and migration groups, plus client tests.

### Slice 6: reports, measurement and the date-format setting
**Verify first:**
- `MeasurementBaselineService.cs:23-89` and `MeasurementComparisonService.cs:22`.
- `MetricDefinitions.cs:29-45`.
- The 21 client files that format dates directly.
- The Typst templates and their pins.

- **N27-S6-01 (F-216):** a second baseline with the same name, period and filters returns 409 with a readable message.
  - Enforced in a transaction with a re-check, plus a filtered unique index in one forward migration.
  - Existing duplicates are kept (append-only reporting history) and counted in the migration report. The index is filtered or keyed so that they do not fail it. **The verify step decides how, and it is disclosed.**
- **N27-S6-02 (F-217):** the overlap message reads "Your baseline period must end before the period you are comparing it to."
- **N27-S6-03 (F-157):** re-measured once in the walkthrough. A latency budget test is added only if it reproduces.
- **N27-S6-04 (Q-5ce):** the metric says "notes at least 7 days old", and "Not available" explains why.
- **N27-S6-05 (case 12.02):** a reconciliation test: report totals equal the sum of the transactions that produced them, for a fixed seeded period.
- **N27-S6-06 (PD-37):**
  - **Setting:** a practice setting `DateFormat` (MM/DD/YYYY default, YYYY-MM-DD, DD/MM/YYYY), stored by one migration with a default row. It is changed only with practice-configuration permission and audited (old and new value; not sensitive).
  - **Screens:** every screen formats dates through the one shared formatter. The 21 direct callers are converted, and a guard test fails on any new direct `toLocaleDateString` / `toLocaleString` / `Intl.DateTimeFormat` date use in `src/` outside the formatter.
  - **Print:** every printed material uses the unambiguous form "14 Mar 1985", whatever the setting. The affected Typst templates are changed and **re-pinned**, with each pin change disclosed.
  - **Date-only values** keep the PKG-04 correctness rules (no time-zone shift).

**Focused run:** measurement, reports, formatter, setting, PDF-template pin and time-culture guard groups, plus client tests.

## 5. Permissions and audit summary
- **New permissions:** none. F-158 uses an existing report or scheduling permission (decided in verify-first and disclosed).
- **Audit:**
  - **Reused:** the account-target refusal row (U-053, rule `self_disable`), extended to administrators.
  - **New:** notification unhidden (F-169), date-format changed (PD-37).
  - **Unchanged:** the recall-plan audit, now read by the timeline. Everything else.

## 6. Schema (forward migrations only)
| Slice | Migration | Rollback test |
|---|---|---|
| 5 | Provider specialty code plus custom text (PD-31) | yes, added to `RealMigrationInventory` if it uses the real migrator |
| 6 | Baseline uniqueness (F-216) | yes |
| 6 | Practice date-format setting (PD-37) | yes |

No other slice changes the schema. F-169 uses the existing hidden flag. If verify-first finds it missing, the slice stops and the brief is corrected.

## 7. Tests: shape and limits
- Every acceptance id has at least one test named in section 4, plus a failure path where one exists: a refusal, an unreachable server, an invalid input, or a duplicate.
- Each slice's focused run is estimated before it starts. Runs of 5 minutes or less proceed; anything longer, or any chain or broad run, needs the owner's approval.
- No slice runs a broad regression unless section 8 is triggered.
- **Walkthrough:** one owner walkthrough at the end of the story covers the B and W items not proven by Playwright. It gets a step-by-step guide on a throwaway database. AlveraDev is never used.

## 8. Change risk and the review route
- **Default:** focused proof per slice; a single review after slice 6; broad regression deferred to ALV-N028.
- **One candidate for an independently required broader run:** slice 2's global base styles touch every page.
  - **Mitigation:** the declared visual page pass.
  - **The reviewer decides** whether that is enough, or whether slice 2 needs the full Playwright UI suite. If it does, it is run once on the final tree with the owner's approval, never per slice.

## 9. Open questions for the reviewer and owner
1. **D-09 and D-10** (billing sub-tabs, the guarantor account view) are named in the R05 PKG-14 group C text but are **not** register rows for PKG-14.
   - **Recommendation:** out of ALV-N027, recorded as a later billing-presentation item unless the owner assigns them.
2. **PD-31 existing providers** of other roles: listed for review rather than removed (N27-S5-01).
   - **Recommendation:** keep this, because removing them could silently break existing schedules.
3. **F-158 endpoint choice:** decided in verify-first, with the existing endpoint preferred.

## 10. Assumptions (logged; 4 of the 5 allowed)
1. U-043: health passing in every mode exposes no data, because its body is a constant status.
2. U-053: "disable" means the Disable action only. Self role change and self session revoke are unchanged (the owner ruled on disable).
3. U-047: hyphens are typed as part of the password. Stripping them would lower the effective entropy only if users omitted them, and they are shown grouped.
4. F-136: the audit rows are a sufficient source for the timeline; this is verified first and stops the slice if not.
