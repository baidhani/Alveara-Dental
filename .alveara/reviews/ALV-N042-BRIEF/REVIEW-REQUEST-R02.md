# Review request R02: ALV-N042 pre-implementation brief (one prescribing workflow, D-04)

- **Status:** DRAFT R02 for independent review. Documentation and source inspection only. No product or test code was written; nothing committed or pushed. R01 (`REVIEW-REQUEST-R01.md`) and its `screenshots/` are preserved unchanged and still hold the current-screen evidence and the proposal sketches referenced here.
- **Base inspected:** `main` = `origin/main` = `c0177c1b54e9aa91f1f0f895ba6458d58348c18a` (the ALV-N038 merge; re-fetched for R02, unchanged).
- **Sources:** as R01 section 1 (Execution Plan v4 later-stories table and items 37/38; Engineering & Product Reference v2 STORY-016/REQ-016; backlog reconciliation row 17; disposition register D-04; ALV-N021 appendix Q-5al; ALV-N027 ruling N27-1; `docs/PRESCRIPTION_WORKFLOW.md`, `docs/PRESCRIPTIONS.md`). The **consolidated N037–N050 backlog** (owner's planning document, held in the owner's workspace, not in this repository) gives ALV-N042 a planning estimate of **5–9 working days**. The original private manual-E2E log is not cited and not used as evidence.
- **Scope lock:** D-04 only. No API, schema, permission, clinical-rule, audit or PDF change. ALV-N048 and ALV-N050 out of scope. N037, N039 and release work on hold.

## R01 → R02 changes

1. **Owner decisions recorded** (section 1): OD-1 retire the quick form from the screen; OD-2 dedicated composer routes requiring both permissions; OD-3 labels.
2. **Draft ownership guard** added (section 3): the client checks the draft's `patientId` and `status` before rendering fields or enabling actions; safe outcomes for wrong-patient, unknown and closed links; route-change isolation; proof with two synthetic patients.
3. **Navigation and continuity** specified (section 4): Back and the "Prescriptions" link from list-opened and direct-opened composers; `/new` → draft URL replace; refresh; unsaved-edits prompt; finalize return to the right patient's list with focus and announcement.
4. **STORY-016 proof map** added (section 6) before any test is retired, with retained legacy-API proof and chain stages 8 and 13; locator updates separated from behaviour changes.
5. **Accessibility matrix** corrected (section 7): list × {light, dark} × {writer, reader}; composer × {light, dark} × writer; reader direct-URL redirect with no draft request; 390 px checks and where safety and review safeguards appear.
6. Acceptance criteria rewritten (AC-1..AC-14), verification map, manual-E2E steps and estimate updated.

## 1. Owner decisions (approved for the brief)

| ID | Decision | Consequence in this design |
|---|---|---|
| OD-1 | Retire the STORY-016 quick form from the screen. Keep its API, existing records and original acceptance criteria. Existing quick entries remain visible and amendable, with the current PDF eligibility rules. | `PrescriptionForm` is no longer rendered anywhere. `POST /api/patients/{id}/prescriptions` and `/prescriptions/check` stay as they are. Quick entries stay in "Prescriptions on record" with "Saved before instructions, quantity and refills were recorded. Amend it to add them; it cannot be printed until then." and no Print/Record copy (unchanged `hasDetails` rule; server `print_incomplete`). |
| OD-2 | Composer routes `/patients/:id/prescriptions/new` and `/patients/:id/prescriptions/drafts/:draftId`; both need `ViewPrescriptions` **and** `ManagePrescriptions`. View-only → the Prescriptions list, with **no draft request**. No view access → existing denial. Old `/prescription-composer` redirects. | Route guard order: `RequirePermission ViewPrescriptions` (existing denial page) → client check `ManagePrescriptions`; if absent, `<Navigate replace>` to `/patients/:id/prescriptions` **before** the composer mounts, so no `GET /api/prescription-drafts/{id}` is sent. `/patients/:id/prescription-composer` → `<Navigate replace>` to `/patients/:id/prescriptions` for everyone with view access. |
| OD-3 | Labels "Prescriptions", "New prescription", "Continue draft {medication}". Safety, refusal and record-action wording unchanged. | Only these three labels change ("New prescription draft" → "New prescription"; "Open draft X" → "Continue draft X"; tab "Write a prescription" disappears). The list heading becomes "Prescriptions on record" for the unified list (the existing heading of the quick list); "Finalized prescriptions" (the composer page's heading) is retired with that page. |

**Dependency check:** none of OD-1..OD-3 or the design below needs an API, schema, permission or clinical-rule change. Permissions are read from the existing session (`hasPermission`), as `PatientWorkspacePage.tsx` does today.

## 2. Proposed workflow (unchanged from R01 except as noted)

Sketches: R01 `screenshots/proposed-{desktop-1440,narrow-390}-{list,composer}.png` (annotations superseded where R02 differs: the review button keeps its current label "Finalize…"; readers are redirected from draft URLs).

- **List** `/patients/:id/prescriptions` (the only tab in the Prescriptions group; no sub-tab row): heading "Prescriptions", "Not configured" banner, status line (writer: "Nothing is final until you finalize a draft."; reader: "You can read and print these but your role cannot prescribe."), **New prescription** (writer), **Drafts** with **Continue draft {medication}** (writer; the drafts request is made only for writers, as today), **Prescriptions on record** (`PrescriptionRecordList` with its actions, plus the amendment sentences from `PrescriptionList`: "This is an amendment; it replaces an earlier version (listed below)." and "Replaced by a later amendment (listed above).").
- **Composer** `/new` and `/drafts/:draftId`: the existing `DraftComposer` with `PrescriptionSafetyPanel`, the banner, and a "Prescriptions" link (to the list of the patient in the URL).
- **Review**: unchanged in-composer steps ("Finalize…" → check → acknowledge changes / own words → `FinalizeConfirmation`).
- **Issued record**: on the list, with all actions unchanged. Amend starts the amendment draft (unchanged API) and navigates to its draft URL.

## 3. Draft ownership: the draft must belong to the patient in the URL

**Verified today:** `GET /api/prescription-drafts/{draftId}` looks the draft up by id only (`PrescriptionWorkflowController.GetDraft`); the response's `draft` carries `patientId` and `status` (`"Draft" | "Finalized" | "Discarded"`, `prescriptionWorkflowApi.ts:15,35-37`). Every write (`PUT`, `/check`, `/acknowledge-safety`, `/finalize`, `/discard`) is also addressed by draft id and acts on the draft's **own** patient on the server, so a mismatched URL cannot write to the URL's patient — but it could show and let a prescriber change another patient's draft while the header names a different patient. The client must prevent that; no API change is needed.

**Rule (client, before anything is drawn):** the composer route loads the draft into a pending state that renders **no draft field and no composer action** (only "Loading the draft…"). Only when the response arrives **and** `draft.patientId === :id` **and** `draft.status === "Draft"` is `DraftComposer` mounted with it. Otherwise:

| Case | Outcome |
|---|---|
| `patientId !== :id` (wrong patient) | No draft field, medication name or action shown; message "This draft does not belong to this patient." with a "Prescriptions" link to `:id`'s list. No write request is possible (no composer mounted). |
| 404 `draft_not_found` (unknown id) | "This draft was not found." with the link. |
| `status` `Finalized` or `Discarded` (closed) | "This draft is no longer open." with the link; a finalized draft's prescription is on the list. |
| Network / 5xx | Existing wording "… could not be loaded … try again" pattern, no fields, a retry, the link. |

**Route-change isolation:** the composer instance is keyed by the patient id plus the draft it is working on (`key={`${id}:${draftId}`}`; for `/new` the key is `${id}:new` until the first save, and the replace to `/drafts/{savedId}` is recognised as the same instance because the composer itself created `savedId`). So moving between draft URLs (same or different patient) unmounts the previous composer; the in-flight request is aborted (`AbortController`, existing pattern) and a late response for an earlier key is ignored. A previously loaded draft can therefore never be visible under another route while the new one loads.

**`/new`:** no draft request; the composer starts empty for the URL's patient (`patientId` passed from the route, as today from the workspace).

## 4. Navigation and draft continuity

| Situation | Behaviour |
|---|---|
| Composer opened from the list (New / Continue / Amend) | A normal push. **Back** returns to the list; the **"Prescriptions" link** also goes to the list (push). With unsaved edits both ask the existing question ("You have unsaved changes. Discard them?", router `NavigationGuard`). |
| Composer opened directly (bookmark, pasted link, new tab) | **Back** leaves to wherever the browser came from (the app adds no history entry); the **"Prescriptions" link** always reaches `:id`'s list. Unsaved-edit prompt as above (`beforeunload` for leaving the app). |
| First save on `/new` | The URL is **replaced** with `/drafts/{newId}` (no extra history entry; Back from there behaves as for the origin of `/new`). Typed text is kept: the composer instance is not remounted for its own first save (section 3), proven by a unit test. |
| Refresh on `/drafts/{id}` | The saved draft reopens after the ownership check (section 3). Unsaved typed text is protected by the browser's leave prompt, as today. |
| Refresh on `/new` | Starts empty (nothing was saved); the browser prompt protects typed text. |
| Close | Returns to the list (replace when opened directly, back-equivalent push otherwise — implemented as navigate to the list). |
| Discard draft | Existing reason flow; then the list with the existing status text. |
| Finalize | After the existing confirmation succeeds: navigate (**replace**) to `/patients/{draft.patientId}/prescriptions` — the draft's verified patient, equal to `:id` — then focus the new record's heading and announce the existing finalize message in the status line. Back does not return to the closed draft. |

## 5. Roles

Unchanged server rules. Client: writer = `ViewPrescriptions` + `ManagePrescriptions` (dentist, admin, or any role granted it by policy); reader = `ViewPrescriptions` only (hygienist, assistant); no view (front desk, billing, office manager) = no tab, existing denial page on any prescriptions URL, server 403.

## 6. STORY-016 proof map (before retiring anything)

**Original STORY-016 criteria** (Reference v2): (1) allergy and dosage-form check when prescribing; (2) an incorrect entry prompts for correction; (3) every entry logged with user id and timestamp.

| Criterion / promise | Proof today | Proof after ALV-N042 | Kind of change |
|---|---|---|---|
| C1 allergy check (match → own words; unestablished list → own words) | `prescriptions-real-backend` ALLERGY MATCH, UNREVIEWED (quick form UI) | Server: `PrescriptionServiceTests`, `PrescriptionApiTests` (unchanged, cover the legacy check). Screen: `prescription-workflow-real-backend` ALLERGY MATCH, UNREVIEWED (composer) — already present; navigation updated. | locator/navigation (workflow spec); quick-form UI tests retired |
| C1 dosage-form check | quick form UI CRITERION 1/2 | Server: `PrescriptionRulesTests` (unchanged). Screen: composer dose problems (`PrescriptionWorkflowPanel.test` problems tests, re-homed) + **new** walkthrough step: an over-ceiling dose in the composer is named beside its box, typed text kept, the "not a clinical limit" wording shown, correcting it saves | new behaviour proof in composer (replaces quick-form UI proof) |
| C2 correction prompt | quick form UI CRITERION 2 | as above (composer) | same |
| C3 logged with user id and time | quick form UI CRITERION 1 + TRUST (audit log query) | `prescription-workflow-real-backend` TRUST (finalized prescriptions in the audit log with the dentist's id and time, no clinical content) — unchanged; **legacy API**: kept TRUST step saving via `POST /prescriptions` (API) and reading the audit log | legacy TRUST step: UI save → API save (behaviour change in the test's action, assertion unchanged) |
| Legacy API replay / append-only | `prescriptions-real-backend` REPLAY and APPEND-ONLY (API) | **kept as is** | none |
| Legacy API audit failure saves nothing | `prescriptions-real-backend` FAILURE PATH (UI save under the audit fault trigger) | **kept**, saving through `POST /prescriptions` under the same fault: 503 `save_failed`, no row, then the same request succeeds once the fault is removed; plus backend `PrescriptionApiTests` (unchanged) | test action UI → API (behaviour change), assertions unchanged |
| Read-only safety panel | `prescriptions-real-backend` READ-ONLY (hygienist sees safety panel, no form); `prescription-workflow` READ-ONLY | Reader list keeps the header `SafetyStrip` and the record list; **decision for reviewer note:** the read-only `PrescriptionSafetyPanel` shown today on the quick tab is kept on the reader's list page (same component, no form) so readers lose nothing; assertion re-pointed | locator/navigation |
| Amendment notes on the record list | `a3-display-real-backend` F-106 (list name "Prescriptions") | unified list shows both sentences; the list's accessible name becomes "Prescriptions on record" | locator update |
| Front desk has no tab and is refused | both READ-ONLY tests | unchanged | none |

`prescriptions-real-backend.spec.ts` therefore stays as a **legacy-API** spec (SETUP, REPLAY/APPEND-ONLY, FAILURE PATH via API, TRUST via API, READ-ONLY re-pointed); its five quick-form screen tests (THE SCREEN, CRITERION 1, CRITERION 2, ALLERGY MATCH, UNREVIEWED) are retired only after their composer equivalents above pass. Unit: `PrescriptionsPanel.test.tsx` (21) — form tests retired with the same mapping; list/safety-panel tests ported to the unified list; `PrescriptionList.test.tsx` ported.

**Chain (accumulated) references:**

| Where | Today | After | Kind |
|---|---|---|---|
| `chain/stage-08.spec.ts:92` | `goto …/prescription-composer`, then the Active Penicillin record shows the reviewed match | `goto …/prescriptions`; same locator and text | navigation only |
| `chain/stage-08.spec.ts:143` | `goto …/prescription-composer`, the Cancelled record shows the do-not-dispense text and no Print button | `goto …/prescriptions`; same assertions | navigation only |
| `chain/stage-13.spec.ts:63` (`TABS`) | Prescriptions group = [Prescriptions, Write a prescription] | [Prescriptions] only | expectation change (behaviour: one tab) |
| `chain/stage-13.spec.ts:412-414` | assistant `goto …/prescription-composer`, reads "You can read and print these but your role cannot prescribe.", no Start/New/Finalize/Save button | keep the old URL on purpose (proves the redirect for a reader), assert the URL ends `/prescriptions`, same text, same absent buttons | navigation proof added; assertions kept |

## 7. Accessibility and narrow-screen matrix

| Surface | Writer light | Writer dark | Reader light | Reader dark |
|---|---|---|---|---|
| Prescriptions list (drafts + records) | scan | scan | scan | scan |
| Composer (`/drafts/:id`, with safety panel and a problem shown) | scan | scan | — | — |
| Reader direct composer URL | — | — | redirect check: URL becomes the list, **no** request to `/api/prescription-drafts/*`, no draft field rendered | same |

Requirement: 0 critical or serious axe violations; each scan asserts the intended surface is visible and the theme attribute is set (N038 pattern).

**390 px:** no sideways page scroll on list and composer; Tab order reaches New prescription → Continue draft → record actions in reading order; focus lands on the composer heading on open and on the new record after finalize. **Where safeguards appear at 390 px (verified on today's composer, R01 `dentist-narrow-390-3-composer-open-draft.png`):** the patient-safety strip is at the top of every workspace page; the "Not configured" banner is above the form; the full `PrescriptionSafetyPanel` (allergies, medications, allergy check for this entry, what is not checked) follows the form; the composer's own messages (problems summary, safety-list changes to acknowledge, own-words request) appear inside the form above its buttons, and `FinalizeConfirmation` appears in place before recording. The design keeps that order; a focused check asserts the safety panel and the change/own-words messages are present and reachable by keyboard at 390 px.

## 8. Acceptance criteria (R02)

| AC | Observable result |
|---|---|
| AC-1 | One prescriptions tab ("Prescriptions") in both layouts for every role with view access; no "Write a prescription" tab. |
| AC-2 | Writers see "New prescription" and "Continue draft {medication}"; readers see neither, nor Drafts, Amend, Cancel, Discontinue; no drafts request is made for readers. |
| AC-3 | `/new` and `/drafts/:id` render the composer only for writers; a reader on either URL lands on the list with no draft request; no view access gets the existing denial. |
| AC-4 | Draft ownership: wrong-patient, unknown and closed draft links show only the stated message and the list link, no draft data, no composer action, no write request. |
| AC-5 | Route-change isolation: moving between draft URLs (two patients) never shows the earlier draft while the new route loads; late responses are ignored. |
| AC-6 | First save replaces `/new` with the draft URL keeping typed text; refresh restores the saved draft; unsaved edits trigger the existing prompt on Back, link and leaving the app. |
| AC-7 | Back and "Prescriptions" link behave as in section 4 for list-opened and direct-opened composers. |
| AC-8 | Finalize returns (replace) to the draft's patient's list, focuses the new record and announces the existing message. |
| AC-9 | One record list with every prescription (quick entries included), status, details, history, both amendment sentences and the existing actions; quick entries amendable and not printable (current rules). |
| AC-10 | Existing safety, acknowledgement, own-words, refusal and print wording unchanged and shown in the composer/list as today. |
| AC-11 | Print (PDF) and Record copy unchanged: issue 201, server PDF on a `blob:` tab; refusal "Nothing was printed…", no tab left. |
| AC-12 | `/prescription-composer` redirects (replace) to the list for anyone with view access. |
| AC-13 | Accessibility matrix (section 7): 0 critical/serious; reader redirect without draft request. |
| AC-14 | 390 px: no sideways scroll; keyboard order and focus as section 7; safeguards present and reachable. |

STORY-016's original criteria stay proven per section 6; no server file changes (`src/Alveara.Api*` untouched).

## 9. Verification plan

| AC | Unit (Vitest) | Real backend |
|---|---|---|
| 1, 12 | `App.patientWorkspaceRoutes.test.tsx`, `workspaceLayouts.test.ts` (expectations updated: one tab); new redirect test (history replaced) | chain stage 13 `TABS`; stage 13 assistant redirect |
| 2, 3 | new list-page and route-guard tests per permission set, asserting no `/prescription-drafts` call for readers | workflow spec READ-ONLY (hygienist) + new reader direct-URL step with request log |
| 4, 5 | new: two synthetic patients; wrong-patient, 404, Finalized, Discarded; a deferred response for draft A while navigating to draft B (B's patient) — A's medication never in the DOM, no write call | new walkthrough step: patient A's draft id under patient B's URL → message only, request log shows no PUT/POST to that draft |
| 6, 7, 8 | composer tests re-homed from `PrescriptionWorkflowPanel.test.tsx` (30) + new: URL replace on first save, reload by id, guard prompt, finalize navigation/focus | workflow spec A DRAFT (save, reload — already present, re-pointed), FINALIZING (assert return to list, focus) |
| 9 | ported `PrescriptionList` tests (amendment sentences on unified list) | `a3-display` F-106 (locator), workflow LEGACY step |
| 10, 11 | existing composer/print tests re-homed unchanged | workflow ALLERGY MATCH, UNREVIEWED, AMENDING, CANCELLING, PRINTING, FAILURE PATH, ACKNOWLEDGEMENT (navigation only) |
| STORY-016 | `PrescriptionsPanel.test.tsx` form tests retired after composer equivalents pass | legacy spec per section 6; backend prescription classes unchanged |
| 13, 14 | jest-axe on list and composer | axe scans per matrix + 390 px overflow/keyboard step in the workflow spec |

Focused runs: client vitest (prescription folder, routes, layouts), `tsc -b`, oxlint, and the walkthroughs `prescriptions`, `prescription-workflow`, `a3-display` on a rebuilt client (runner-verified build). Chain stages 8 and 13 are updated but run in the integrated regression on the release candidate, which also holds full regression for all selected pre-release stories.

**Final manual E2E — affected steps:** "Write a prescription" → "Prescriptions → New prescription" / "Continue draft {medication}"; quick-form steps removed (a quick entry already on record is checked for "Amend it to add them"); add: reload a saved draft; open an old `/prescription-composer` bookmark (lands on the list); a reader opening a draft link lands on the list; after Finalize the new record is focused on the list; 390 px pass over list and composer.

## 10. Estimate

Planning estimate (consolidated backlog): **5–9 working days**. R01 proposed 6–7.5. R02 adds the ownership guard and isolation (+0.5 day incl. tests), the two-patient walkthrough step and request-log checks (+0.25), and the legacy-spec conversion to API actions (+0.25), offset by no server work. **Revised: 6.5–8 working days** — implementation 3.5–4, focused verification 2–2.5, review 1–1.5. Still inside the planning range.

## 11. Remaining decisions or blockers

- None blocking. For the reviewer's attention (no owner decision needed unless the reviewer disagrees): the read-only `PrescriptionSafetyPanel` stays on the reader's list page (section 6) so readers keep what the quick tab showed them.
