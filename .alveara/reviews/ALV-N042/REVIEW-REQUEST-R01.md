# ALV-N042 — Implementation review request R01

**Story:** ALV-N042 (one prescribing workflow), implemented as approved in brief R02 (`.alveara/reviews/ALV-N042-BRIEF/REVIEW-REQUEST-R02.md`, approval record `R02.md`).
**Branch:** `feature/alv-n042-prescribing-workflow` (local only). **Base:** `c0177c1b54e9aa91f1f0f895ba6458d58348c18a` (origin/main).
**State:** uncommitted working tree with nothing staged. Not committed, not pushed, no PR. `.colaberry/` untouched. N042 is not marked complete. N037, N039, regression windows and release work were not started.
**Server:** no API or schema change (`src/Alveara.Api*` untouched). N048 and N050 were not touched. No out-of-scope dependency was found.

## 1. Changed paths

Product (client):
- `src/App.tsx`: the routes `prescriptions/new` and `prescriptions/drafts/:draftId` (behind ViewPrescriptions); `prescription-composer` now redirects with replace.
- `src/pages/PatientWorkspacePage.tsx`:
  - the Prescriptions tab renders `PrescriptionsListPage`;
  - `PatientPrescriptionComposerTab` checks ManagePrescriptions first: without it, it does `Navigate replace` to the list before the composer mounts, so no draft is requested;
  - new `LegacyPrescriptionComposerRedirect`.
- `src/app/patientWorkspaceTabs.ts`, `src/app/workspaceLayouts.ts`: the "Write a prescription" tab is removed; the Prescriptions group is one tab, so no sub-tab row is drawn.
- **new** `pages/prescription/workflow/PrescriptionsListPage.tsx`: the one list. It has:
  - the banner and the status line;
  - New prescription, Drafts and "Continue draft {medication}" (writers only; drafts are requested only for writers);
  - the read-only safety panel (for everyone);
  - "Prescriptions on record";
  - print, amend, cancel and discontinue (logic moved unchanged);
  - focus and announcement after finalize. The history state is cleared so a refresh does not announce again.
- **new** `workflow/PrescriptionComposerPage.tsx`: the composer route.
  - **Ownership check:** shows "Loading the draft…" until the draft's `patientId` equals the URL patient and its `status` is `Draft`. Otherwise it shows a message and the list link: wrong patient, not found (404), no longer open (Finalized or Discarded), or could not load (with "Try again"). No `DraftComposer` is mounted, so no write is possible.
  - **Isolation:** the instance is keyed by (patient, generation), and requests are aborted on unmount. The only exception is the instance's own first save.
  - **First save** replaces `/new` with the draft URL and keeps the history state. The instance stays mounted.
  - **Close:** a composer opened from the list goes Back (`navigate(-1)`); one opened directly is replaced by the list.
  - **Finalize and discard** return to the list with replace. These navigations wait until `anyDirty` is false (the existing RestoreWizard/TemplateEditor pattern), so no false discard prompt appears.
  - **Focus:** the heading "Prescription composer" is focused when the composer opens.
- **new** `workflow/prescriptionRoutes.ts`: the URLs, the history-state types and the refusal wording.
- `workflow/PrescriptionRecordList.tsx`:
  - the list's accessible name is "Prescriptions on record";
  - the two amendment sentences (from the retired `PrescriptionList`);
  - `focusId`;
  - the empty-list text now reads "No prescription has been recorded…", because the list now holds quick entries too (it was the quick list's existing wording).
- `workflow/workflowRules.ts`: `parseDose` moved here unchanged from the retired form.
- **deleted:** `PrescriptionForm.tsx`, `PrescriptionsPanel.tsx`, `PrescriptionList.tsx`, `workflow/PrescriptionWorkflowPanel.tsx`. The quick form is no longer rendered anywhere, and its API is unchanged.

Tests:
- `workflow/PrescriptionWorkflowPanel.test.tsx` was re-homed as `PrescriptionsWorkflow.test.tsx` and now uses a memory router with the real `NavigationGuard`, the unsaved-changes registry and the workspace's per-patient key. It also holds:
  - the ported list, safety-panel and dose-box tests from the deleted `PrescriptionsPanel.test.tsx` and `PrescriptionList.test.tsx`;
  - the new ALV-N042 sections.
- **new** `src/App.prescriptionRoutes.test.tsx`: the real `<App/>` with effective permissions. The fake session's role is "FrontDesk", so nothing keys on a role name.
- `App.patientWorkspaceRoutes.test.tsx`, `app/workspaceLayouts.test.ts` and `PatientWorkspace.grouping.test.tsx` have updated tab expectations: one tab; All tabs now has 16.
- `test/formPresentationAllowlist.json`: the entry for the deleted `PrescriptionForm.tsx` is removed (row 107, D-04).
- Walkthroughs:
  - `e2e/prescription-workflow-real-backend.spec.ts`: re-pointed, with new steps.
  - `e2e/prescriptions-real-backend.spec.ts`: now the legacy-API spec.
  - `e2e/a3-display-real-backend.spec.ts`: locator update.
- Chain: `chain/stage-08.spec.ts` (two gotos) and `chain/stage-13.spec.ts` (TABS, plus the assistant old-URL redirect assertion).

Docs: `docs/PRESCRIPTION_WORKFLOW.md`, where it lives and the OD-1 note.

## 2. Results (focused, all on this working tree)

| Check | Result |
|---|---|
| `tsc -b` | pass |
| oxlint (changed files) | 0 new warnings. The first draft used ref reads during render and setState in effects; it was restructured, not suppressed. |
| Client unit, prescription folder and route tests | 74/74 |
| Client unit, full suite | **3058/3058** (236 files), 221 s. The first full run had 2 failures, both direct consequences of the change: All tabs 17→16, and the allowlist naming the deleted file. Both expectations were updated, and the rerun is green. |
| Repo checks `node --test tests/*.test.mjs tests/stabilization/*.test.mjs` | 251 pass, 1 skip (by design), 0 fail, 136 s |
| Client build | `npm run build`. The runner printed "PASS client serving at start-up: 11 of 11 files match build 75d70af93d88cea4" on every walkthrough. Only two test-only files changed after the build. |
| Walkthrough `prescription-workflow` | **20/20**, 62 s (third attempt, see §5) |
| Walkthrough `prescriptions` (legacy API) | **8/8**, 32 s |
| Walkthrough `a3-display` | **3/3**, 33 s |
| Chain stages 8 and 13 | updated and type- and lint-checked; **not run**. They run in the integrated regression on the release candidate, as approved. |

## 3. AC map

| AC | Evidence |
|---|---|
| 1 one tab | `App.prescriptionRoutes` (no "Write a prescription" tab, no "Prescriptions sections" row); `workspaceLayouts` (both layouts, every role); `grouping` (16); walkthrough THE SCREEN; chain s13 TABS (updated) |
| 2 writer/reader controls, no drafts request for readers | unit "one prescriptions list" (reader: `draftReads()` empty; writer: New prescription / Continue draft); walkthrough READ-ONLY (no New, Continue or Drafts; request log) |
| 3 composer URLs | `App.prescriptionRoutes`: writer by effective permission; a reader on `/new` and `/drafts/d1` is redirected with replace (history length) and makes **no** draft request; no View gives the existing denial. Walkthrough READ-ONLY: hygienist, both URLs, both themes, request log `[]`; front desk is denied on all 4 URLs. |
| 4 ownership | unit: 4 cases (another patient's, 404, Finalized, Discarded), plus loading and retry; `writes()` empty. Walkthrough DRAFT OWNERSHIP: Bo's draft under Ann's URL, an unknown id, a discarded draft; the request log shows GET only; Bo's draft is unchanged. |
| 5 isolation | unit: a deferred answer for draft A (p1) arrives after moving to draft B (p2), and A's medication never appears; a same-patient switch remounts. Walkthrough ROUTE-CHANGE ISOLATION: Ann's draft answer is held back while moving in-app to Bo's draft, and the late answer is ignored. |
| 6 first save, refresh, prompt | unit: URL replaced, `historyAction` REPLACE, **the same input element** (no remount), text kept, no re-read; refresh reopens; Back, the link and Close each ask, and "no" keeps the edits. Walkthrough A DRAFT: URL replaced, `history.length` unchanged, text kept, reload reopens. |
| 7 Back, link, Close | unit Close: list-opened is a POP, direct is a REPLACE. Walkthrough NAVIGATION: list-opened Close, then Forward or Back shows the composer is ahead, not behind; Back with edits asks and "no" stays; the link asks and "yes" leaves; direct Close leaves `history.length` unchanged. |
| 8 after finalize | unit: replace, record heading focused, message has `role=status`, state cleared. Walkthrough FINALIZING: list URL, focus, status; Back does not reopen the draft. |
| 9 one record list | unit: amendment sentences; a quick entry is amendable with no PDF buttons. Walkthrough AMENDING (both sentences), LEGACY (quick entry: "Amend it to add them…"); legacy spec CRITERION 1 (the API entry listed); a3-display F-106 |
| 10 wording unchanged | the re-homed ALV-016-C01 composer tests pass unchanged apart from navigation; walkthrough ALLERGY MATCH, UNREVIEWED, ACKNOWLEDGEMENT, FAILURE PATH |
| 11 PDF | walkthrough PRINTING (issue 201, a server PDF via `blob:`, `%PDF-` follow-up, no `window.print`) and CANCELLING (record copy). Refusal: unit tests (print_incomplete gives "Nothing was printed…", and the tab is closed) plus API `print_incomplete` in the LEGACY step. **No real-backend UI refusal step**; see §5. |
| 12 old URL | `App.prescriptionRoutes` (writer, reader; replace; denial without View); walkthrough NAVIGATION and READ-ONLY; chain s13 assistant (updated, not run) |
| 13 accessibility matrix | axe 0 critical or serious: list-writer and list-reader in light and dark; composer (THE SCREEN), incomplete, confirmation, list-changed and composer-problems in both themes; reader redirect checked in both themes with request log `[]`; unit jest-axe on the refusal page and existing pages |
| 14 390 px | walkthrough 390 px: no sideways scroll on the list, the composer, or the composer with problems; Tab order New → Continue draft → record action; composer heading focused; banner, safety panel and problems list present, and the problem button keyboard-focusable |

**STORY-016 proof map (§6 of the brief):**
- Composer equivalents pass: CRITERION 2 IN THE COMPOSER (new: 6000 mg named beside its box, typed text kept, "not a clinical dose limit", not-a-number caught, corrected to 300 and finalized), ALLERGY MATCH, UNREVIEWED and TRUST.
- Legacy spec: CRITERION 1 and TRUST through the API; a new ALLERGY RULES step through the API (match and unreviewed give 409 until own words are given; over the ceiling gives 400); FAILURE PATH through the API (503 `save_failed`, no row or audit, then the same request succeeds); REPLAY and APPEND-ONLY kept as is; READ-ONLY re-pointed.
- The five quick-form screen tests were retired in the same change. Their replacements passed in the same verification (workflow 20/20).
- Backend prescription test classes were not changed and not run (no server change).

## 4. Manual E2E wording changes (for the final manual pass)

- "Write a prescription" becomes "Prescriptions → New prescription" or "Continue draft {medication}".
- Remove the quick-form steps. Check that an existing quick entry shows "Amend it to add them; it cannot be printed until then."
- Add:
  - save a new draft and see the address change to `/drafts/…`, then reload it;
  - open an old `/prescription-composer` bookmark: it lands on the list;
  - as a hygienist, open a draft link: it lands on the list;
  - open another patient's draft link: "This draft does not belong to this patient.";
  - after Finalize, the new record is focused;
  - a 390 px pass over the list and the composer.

## 5. Failed, unverified and disclosed

- **Workflow walkthrough needed three attempts.** All three failures were test defects, each diagnosed before changing anything; no product change resulted.
  1. `getByLabel("Medication")` matched the safety panel's "Current medications" list (substring match), so the reader-redirect check counted it. The failure snapshot was the dentist's page; the reader's composer-absent assertion had already passed. Fix: `exact: true`.
  2. The regex `^(…|Close)` matched the shell's "Close patient" button. Fix: anchored names. The refusal page itself was correct.
  3. The 390 px step timed out because the theme switch sits in the collapsed menu at 390 px. Fix: the two-theme scan of the same composer-with-problems screen runs at the desktop size, after the narrow checks.
- A Vitest "failed to find the runner" fault appeared twice when the filters `src/app` and `src/App*` were combined. On Windows they match the same files case-insensitively. Running the files separately passes. Not a product issue.
- The PDF refusal UI path is proven in unit tests only, not in a real-backend UI step (unchanged from before N042).
- The frozen evidence file `docs/design/evidence/ALV-N028/stage1/expectations/C-5.json` lists the deleted `PrescriptionsPanel.test.tsx`. It was left untouched as history. If any future tool compares against it, the difference is expected.
- Historical handoff and gate docs that mention `prescription-composer` were not edited.
- 390 px visual note: the existing sticky status line overlaps the "Prescriptions on record" heading in the full-page capture. This is the existing `alv-clinical__status` behaviour; it was not changed.
- Decisions taken (implementation level, logged):
  - the read-only `PrescriptionSafetyPanel` is shown on the list for writers too, as it was on the quick tab;
  - the composer status line shows the amendment notice that the list used to show;
  - discard returns with replace;
  - `PrescriptionForm.tsx` was deleted rather than left as dead code.

## 6. Evidence (private)

Raw logs, screenshots and evidence JSON are in `[private evidence ALV-N042-EV-R01]`, which also holds `MANIFEST.sha256`. Key hashes:
- `prescription-workflow.log`: `de93a4fe…bfdc7`
- `prescriptions.log`: `f522b43c…18628`
- `a3-display.log`: `efc75370…991e7`
- `client-vitest-2.log`: `0c27006c…caa3cfd`
- `repo-checks.log`: `fdd7252a…d118`
- workflow evidence JSON: `a78fbb1f…8bf5`

None of this is in the working tree; the screenshots are synthetic patients only.
