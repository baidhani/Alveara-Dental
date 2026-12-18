# Review request R01: ALV-N042 pre-implementation brief (one prescribing workflow, D-04)

- **Status:** DRAFT for independent review. No product or test code was written; nothing committed or pushed.
- **Inspected:** `main` = `origin/main` = `c0177c1b54e9aa91f1f0f895ba6458d58348c18a` (the ALV-N038 merge; fast-forwarded 2026-12-18, nothing newer on `origin`). Client build served for the captures: `27e4b059c45b7d2b` (runner-verified, 11/11 files).
- **Scope lock:** D-04 only. No API, schema, permission, clinical-rule or audit change is proposed. ALV-N048 (medication reference checking) and ALV-N050 (hygienist edits to allergies and medications) are out of scope. N037, N039 and release work are on hold.
- **Screenshots** (synthetic data only: "Sample Patient", 555-010-0199, generated test accounts): `screenshots/` — current screens `dentist-desktop-1440-{1,2,3}-*.png`, `dentist-narrow-390-{1,2,3}-*.png`, `hygienist-desktop-1440-{1,2}-*.png`, `metrics.json`; proposed sketches `proposed-{desktop-1440,narrow-390}-{list,composer}.png` (static mock-ups, not product code; their yellow dashed boxes are annotations, and their step labels are illustrative — button wording stays as today unless OD-3 says otherwise).

## 1. Sources and what each says (documented intent)

| Source | What it says about D-04 / ALV-N042 |
|---|---|
| Execution Plan v4, "Recorded later stories" table | `ALV-N042 — One prescribing workflow (D-04)`; each later story needs its own approved brief. Items 37/38 (STORY-016, ALV-016-C01) define the prescription domain: drafts, finalization, amendment/correction "owned by the prescription domain", printable output, persistent safety panel, audit, no unsupported dose decision support. |
| Engineering & Product Reference v2 | REQ-016; STORY-016 acceptance (allergy and dosage-form check, correction prompt, logging with user and time); "dosage accuracy" bounded to structural checks; clinical safety precedes prescribing. |
| Backlog reconciliation 2026-12-10, row 17 | "D-04: one prescription workflow instead of the two entry paths (Prescriptions and Write a prescription)" — outside ALV-N027, own design (owner ruling N27-1). |
| Disposition register `D-04` | `DESIGN_DECISION_REQUIRED`, PKG-14, raw manual-E2E line 610, design note from the owner: `docs/PRESCRIPTION_WORKFLOW.md` states the composer sits "beside STORY-016's Prescriptions tab (the quick entry form, kept so that STORY-016's …". |
| ALV-N021 source appendix, Q-5al | The two tabs show the same record; "the quick form creates an incomplete, unprintable prescription (design note D-04: two entry points, one of which is incomplete)". |
| ALV-N027 decision record N27-1 / survey D-04 | Unification kept out of ALV-N027 as a separate story ("it touches ALV-N026's prescription work"); prescriptions and composer stay as two sub-tabs until then. |
| `docs/PRESCRIPTION_WORKFLOW.md` | "The two Prescriptions tabs coexist because STORY-016's contract is immutable; retiring the quick entry form is a later decision." |

**Not available to me:** the raw manual-E2E log line 610 (the owner's private file; only the register excerpt is committed), and the consolidated N037–N050 backlog document with the 5–9 working-day estimate (not in the repository or the archive branch). The estimate below takes the owner's 5–9 days as given.

## 2. How prescribing works today (verified on `c0177c1`)

**Entry points.** Patient workspace → **Prescriptions** group (grouped layout; `app/workspaceLayouts.ts`) with two sub-tabs, both gated by `ViewPrescriptions` (`App.tsx:336-337`, `app/patientWorkspaceTabs.ts:39-41`):

| Sub-tab (URL) | Component | What it offers |
|---|---|---|
| **Prescriptions** (`/patients/:id/prescriptions`) — the group's first, default sub-tab | `PrescriptionsPanel` → `PrescriptionForm` + `PrescriptionSafetyPanel` + `PrescriptionList` | STORY-016 quick form: medication, dose, unit, frequency, (review note). "Save prescription" posts `POST /api/patients/{id}/prescriptions` and records an **Active prescription with no instructions, quantity or refills** that **cannot be printed** (`print_incomplete`) until amended. The list ("Prescriptions on record") has **no actions** (no print, amend, cancel, discontinue) but shows amendment notes ("This is an amendment…", "Replaced by a later amendment…", ALV-N022 A3 F-106). |
| **Write a prescription** (`/patients/:id/prescription-composer`) | `PrescriptionWorkflowPanel` → drafts list, `DraftComposer` (inline), `PrescriptionRecordList` | ALV-016-C01 workflow: "Not configured" banner; Drafts ("Open draft X"); "New prescription draft"; the composer opens **inline on the same page** between Drafts and the list; "Finalized prescriptions" with Print (PDF), Record copy (PDF), Amend, Cancel, Discontinue, History. |

Screenshots: `dentist-desktop-1440-1-prescriptions-tab.png`, `…-2-write-a-prescription-tab.png`, `…-3-composer-open-draft.png`; narrow equivalents.

**Same records.** `GET /api/patients/{id}/prescription-records` (`PrescriptionRecordReader.ListAsync`) returns **every** prescription of the patient, STORY-016 quick entries included (shown as "Saved before instructions, quantity and refills were recorded. Amend it to add them"). The workflow list is therefore a superset of the quick list, except the two amendment sentences, which only the quick list shows.

**Trace (prescriber, dentist or admin):**
1. *Start*: "Write a prescription" → "New prescription draft" → composer (inline). *Resume*: "Open draft {medication}" (Drafts list; drafts are server-side, `PrescriptionDrafts`).
2. *Save*: "Save draft" (`POST/PUT prescription-drafts`, idempotency key; incomplete allowed).
3. *Review/finalize*: "Finalize…" runs `/check`; missing parts named; changed safety lists must be acknowledged ("I have read the changes", `safety_context_changed`); allergy match / unestablished list needs the prescriber's own words (`allergy_review_required`); then `FinalizeConfirmation` shows exactly what will be recorded → `/finalize`.
4. *Find*: "Finalized prescriptions" on the same tab (or the action-less list on the other tab).
5. *Amend*: "Amend X" → new draft opens in the composer; finalizing supersedes the original. *Cancel/Discontinue*: reason required, inline.
6. *Print*: "Print X (PDF)" (Active, complete only) or "Record copy of X (PDF)" → server issue (`POST /api/prescriptions/{id}/issues`, key) then `openPdf` (blob tab); refusals shown as "Nothing was printed. …".

**Roles (verified, `PermissionMatrix.cs`):** Dentist `ManagePrescriptions` + `ViewPrescriptions`; Hygienist and Assistant `ViewPrescriptions` only; Admin all; Front desk, billing, office manager none (tab hidden, API 403). `ManagePrescriptions` is grantable by policy (high-impact list, `PolicyWriteService.cs`), so the UI must keep keying on the **permission**, never the role name. Read-only users today still see a tab labelled **"Write a prescription"** (`hygienist-desktop-1440-2-…png`) that only says "You can read and print these but your role cannot prescribe" — a misleading label.

**Where the safeguards appear (verified):**
- *Allergy/medication warnings*: `PrescriptionSafetyPanel` beside both the quick form and the composer; header `SafetyStrip` on every workspace page; composer lists safety-list changes and blocks finalize until acknowledged.
- *Refusals*: per-field problems with focus to the summary; `concurrency_conflict`, `save_failed`, network messages; print refusals; end-reason refusals inline.
- *Audit*: server-side only (`PrescriptionDraftCreated/Changed/Discarded`, `…SafetyAcknowledged`, `PrescriptionRecorded`, `PrescriptionAmendmentStarted`, `PrescriptionSuperseded`, `PrescriptionCancelled/Discontinued`, issue events); no UI change affects them.
- *Unsaved changes*: `useUnsavedChangesWarning` in both the quick form and the composer (browser `beforeunload` + router `NavigationGuard`). A refresh in the composer today loses **which** draft was open (the composer is component state on `/prescription-composer`); the saved draft survives on the server and appears in Drafts.

## 3. Proposed workflow (recommendation)

**One tab, one place to start, one record list.** See `proposed-desktop-1440-list.png`, `proposed-desktop-1440-composer.png`, `proposed-narrow-390-list.png`, `proposed-narrow-390-composer.png`.

1. **Prescriptions** (single tab, `/patients/:id/prescriptions`). The Prescriptions group holds one tab, so no sub-tab row is drawn (existing behaviour for one-tab groups, `PatientWorkspacePage.tsx:141`). Page: heading, the "Not configured" banner, status line, **"New prescription"** (only with `ManagePrescriptions`), **Drafts** (only with `ManagePrescriptions`; "Continue draft {medication}"), **Prescriptions on record** = the workflow record list (`PrescriptionRecordList`) with its actions, plus the two amendment sentences now shown only by the quick list.
2. **Composer** on its own route: `/patients/:id/prescriptions/new` (before the first save) and `/patients/:id/prescriptions/drafts/:draftId` (after it). It is the existing `DraftComposer` with the existing `PrescriptionSafetyPanel`, unchanged rules, plus a "← Prescriptions" link. Saving a new draft replaces the URL with the draft URL (no extra history entry). **Amend** starts the amendment draft (unchanged API) and navigates to its draft URL.
3. **Review** stays the existing in-composer steps ("Finalize…" → check → acknowledge/own words → `FinalizeConfirmation`). No new screen.
4. **Issued record**: after finalizing, navigate (replace) to `/patients/:id/prescriptions`, focus the new record in "Prescriptions on record" and announce "… finalized and logged" in the status line. Print, record copy, amend, cancel and discontinue stay on the record card (unchanged server-issued PDFs).

**Existing entry points and URLs:**
| Today | Proposed |
|---|---|
| Sub-tab "Prescriptions" with the quick form | The single tab; the quick form is **removed from the screen** (OD-1). Its API (`POST /api/patients/{id}/prescriptions`) stays unchanged; quick entries already on record stay visible and amendable. |
| Sub-tab "Write a prescription" / `/prescription-composer` | Tab removed. The URL **redirects (replace)** to `/patients/:id/prescriptions`, so bookmarks and Back never land on a dead page. |
| Composer inline, state lost on refresh | Composer URL per draft: **refresh** reopens the same saved draft (typed-but-unsaved text is still protected by the browser prompt, as today); **Back** returns to the list (the unsaved-change guard asks first); **direct link** to a draft opens it for a user with `ManagePrescriptions`; a reader following it is sent to the list (recommended in OD-2; readers never see drafts today). A closed or unknown draft id shows "This draft is no longer open" with a link to the list. |
| "All tabs" layout | One "Prescriptions" tab instead of two. |

**Keyboard and narrow screen:** the page is a single column at 390 px (sketch); "New prescription" and "Continue draft" are the first controls after the status line; the composer's safety panel follows the form at narrow width (as today) while the header `SafetyStrip` stays visible above; focus moves to the composer heading on open and to the new record on return; every action stays a named button (no icon-only control).

**Preserved without change:** prescribing services and rules (`PrescriptionRules`, `PrescriptionWorkflowRules`), authorization (`ViewPrescriptions`/`ManagePrescriptions`, CSRF), allergy check and safety acknowledgement, draft/finalize/amend/cancel/discontinue rules, idempotency, audit, server-issued PDFs, wording of existing messages. **No dependency on an API, schema, permission or clinical-rule change was found.**

## 4. Acceptance criteria (proposed)

| AC | Observable result |
|---|---|
| AC-1 Single entry | The patient workspace shows exactly one prescriptions tab ("Prescriptions") in both layouts; no "Write a prescription" tab exists for any role. |
| AC-2 Start | A user with `ManagePrescriptions` sees "New prescription" on the Prescriptions page; it opens the composer at `/prescriptions/new` with the safety panel and banner. Without the permission the control, Drafts and change actions are absent (and the server still refuses). |
| AC-3 Draft continuity | After "Save draft" the URL is the draft URL; a reload reopens the same draft with its saved fields; "Continue draft X" on the list opens it; Back returns to the list; unsaved edits trigger the existing guard; a closed/unknown draft id shows a clear message and a way back. |
| AC-4 One record list | "Prescriptions on record" lists every prescription (quick entries included) with status, details, history, the two amendment sentences and the existing actions; nothing shown today on either tab is lost. |
| AC-5 Old URLs | `/patients/:id/prescription-composer` replaces itself with `/patients/:id/prescriptions`; Back does not return to the old URL. |
| AC-6 Warnings and refusals | All existing safety and refusal states still appear in the composer unchanged: safety-list change acknowledgement, allergy match / unestablished list needing own words, missing-field problems, concurrency, save failure, unreadable safety context, print refusals. |
| AC-7 Finalize and amend | Finalizing returns to the list with the new record focused and announced; Amend opens the amendment draft on its URL; finalizing it supersedes the original as today. Cancel/Discontinue still need a reason. |
| AC-8 Printing | Print (PDF) and Record copy behave as today: issue 201, server PDF on a `blob:` tab, refusal "Nothing was printed …" with no tab left. |
| AC-9 Roles | Dentist/admin full; hygienist/assistant read and print only (no New prescription, Drafts, Amend, Cancel, Discontinue); front desk/billing/office manager no tab and 403; a role granted `ManagePrescriptions` by policy gets the prescriber controls. |
| AC-10 Keyboard and narrow | At 390 px no sideways page scroll; all controls reachable in order by Tab; focus lands on the composer heading on open and on the record after finalizing; 0 critical/serious axe violations on list and composer, light and dark, prescriber and reader. |
| AC-11 Unchanged server | No change under `src/Alveara.Api*`; STORY-016 and ALV-016-C01 server tests unchanged and passing. |

## 5. Verification map

| AC | Existing proof to keep | New or changed focused proof |
|---|---|---|
| 1, 5 | `App.patientWorkspaceRoutes.test.tsx` (tab ids — update), `workspaceLayouts.test.ts` (paths — update) | route test: redirect replaces history; one tab in both layouts |
| 2, 9 | `PrescriptionWorkflowPanel.test.tsx` (30 tests; render/permission parts) | list-page unit tests per permission; walkthrough hygienist/front desk steps |
| 3 | `DraftComposer` behaviour tests in `PrescriptionWorkflowPanel.test.tsx` (move to the composer route) | unit: new→draft URL replace, reload by id, closed id; walkthrough: save, reload, continue, Back with guard |
| 4 | `PrescriptionList.test.tsx`, `PrescriptionsPanel.test.tsx` list parts (21 tests — retire or port with OD-1) | unit: amendment sentences on the unified list; `a3-display-real-backend` F-106 test (locators: list name "Prescriptions" → the unified list) |
| 6, 7, 8 | `prescription-workflow-real-backend.spec.ts` (15 tests: draft, finalize, allergy match, unreviewed, amend, cancel, print, failure path, legacy, read-only, acknowledgement, audit) | navigation updates only (`gotoComposer` → list + New/Continue); assert finalize returns to the list with focus |
| STORY-016 criteria | `prescriptions-real-backend.spec.ts` (10 tests; form-based) | with OD-1: the API-level criteria (replay, append-only, audit, refusals) stay; the screen criteria (check, correction prompt, allergy words, read-only) re-pointed to the composer |
| 10 | — | axe scans (list, composer; light/dark; prescriber/reader) and a 390 px overflow/keyboard check in the workflow walkthrough |
| 11 | backend prescription classes unchanged | `git diff --stat` shows no server path |

**Final manual E2E (affected steps):** wherever the script says "open Write a prescription" → "Prescriptions, then New prescription" (or "Continue draft"); "Prescription composer" heading → the composer page; the quick-form step (if any) is removed; add: reload a saved draft, old-URL redirect, read-only user sees no prescriber controls. **Integrated regression** waits for the release candidate that contains all selected pre-release stories.

## 6. Estimate

Starting point: the owner's backlog estimate of **5–9 working days**. Inspection narrows it to **6–7.5 working days**:
- **Implementation, 3–3.5 days:** single-tab layout and redirect; list page (merge the two lists' content, drafts, New/Continue); composer routes (new/draft id, URL replace on first save, closed-id state, focus and announcement on return); remove the quick form from the screen; keep CSS and wording.
- **Focused verification, 2–2.5 days:** port or retire 21 quick-panel tests and re-home about 30 workflow tests; three walkthroughs (`prescriptions`, `prescription-workflow`, `a3-display`) re-pointed; new axe and 390 px checks; client vitest and `tsc`.
- **Review rounds, 1–1.5 days.**

What moved it: no server, schema or permission work (removes the top of the range); the STORY-016 walkthrough and its 21 unit tests must be re-pointed rather than left untouched (keeps it above the bottom).

## 7. Owner decisions needed to approve this brief

- **OD-1 (required): retire the STORY-016 quick entry form from the screen.** Recommended: yes. The API stays, so the STORY-016 server contract and its backend tests are unchanged, but its screen walkthrough and 21 unit tests are re-pointed to the composer. Alternative: keep it as a secondary "Quick record (incomplete, cannot be printed)" action on the same page — not recommended, since it keeps D-04's incomplete entry path.
- **OD-2: composer on its own URL (recommended) versus inline on the list page.** Own URL gives refresh, Back and direct links (AC-3). Sub-question: may a reader open a draft URL read-only (recommended: no — the draft route needs `ManagePrescriptions`; a reader is sent to the list), matching today, where readers never see drafts.
- **OD-3: labels.** Recommended: tab "Prescriptions", buttons "New prescription" and "Continue draft {medication}"; all other wording unchanged.

No other decision is needed; nothing here touches N048 or N050.
