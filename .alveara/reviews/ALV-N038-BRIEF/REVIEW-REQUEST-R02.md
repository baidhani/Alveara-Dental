# Review request R02: ALV-N038 pre-implementation brief (treatment-plan internal layout, U-012)

- **Date:** 2026-12-17. **Requested by:** the implementation agent, on the owner's instruction of 2026-12-17 to revise the brief as R02 with OD-1..OD-3 decided (documentation revision only; stop for independent review before implementation code).
- **Inspected:** `main` at `f3800c078c4f437e37ace58bf26c614a079e3914` (= `origin/main`), unchanged since R01. R02 and R01 are both **uncommitted**. R01 (`REVIEW-REQUEST-R01.md`) and its evidence (`screenshots/`, `screenshots/metrics.json`) are kept unchanged; R02 builds on them and **supersedes R01 where they differ**.
- **Scope lock (unchanged):** display/layout only. No API, schema, permission or action-wording change. ALV-N042, ALV-N037, ALV-N039 and release work are on hold.

## R01 -> R02 change summary

| Area | R01 | R02 |
|---|---|---|
| OD-1..OD-3 | open questions | **recorded as owner decisions** (section 1) |
| Patient copy | header action, placement only | header split into **view controls** (Patient copy, open to every reader, as today) and **plan-edit controls** (`canWrite`); preview replaces the tab area while open; closing restores the selected tab and returns focus to the Patient copy button; Print (PDF) explicitly kept on the server issue flow, with separate preview and PDF checks (section 3) |
| Tab activation | automatic | **manual**: arrows/Home/End move focus only, Enter/Space select; moving focus past Activity/Versions makes no request (section 4) |
| Two plans | implied | explicit scoping criteria and tests for two stacked plans (AC-6) |
| Mobile | "tab row one line" | before/after targets at 390 px against the R01 baseline, measured during implementation; estimate labelled as such in the header; focused tab scrolled into view (section 5) |
| Verification | list of affected files | criterion-by-criterion map; locator-only changes separated from new assertions; one stale print assertion found (section 7) |
| Estimate | 4.5–5 days | **5–5.5 days** (section 8) |

---

## 1. Owner decisions (2026-12-17)

- **OD-1 (decided):** plans stay **stacked**. Each plan has its own header and its own independent tabs. Collapsing cards and a plan picker are **deferred** (not in N038).
- **OD-2 (decided):** tabs **Procedures · Plan details · Activity · Versions**, in that order. **Procedures is selected by default.** Activity and Versions stay separate.
- **OD-3 (decided):** **Patient copy is a header action** that opens the preview below the header. Closing the preview restores the selected tab and returns keyboard focus to the Patient copy button.

## 2. Layout (R01 section 2, updated)

```
┌ Comprehensive care plan [In progress] [Just saved]                          ┐
│ Revision 3 · Reference code TP-12 · Patient's answer: Partly accepted        │
│ Estimated total (practice fees, not an insurance estimate): $485.00 for 4    │
│ procedures · accepted so far $270.00                                         │
│ (locked note / withdrawn note, when they apply)                              │
│ View:  [Patient copy]                                   <- every reader      │
│ Plan actions (only for people who may change plans):                         │
│   [Review and complete…] [Accept all unanswered] [Decline all unanswered]    │
│   [Add procedure] [Revise plan] [Rename plan] [Set reference code]           │
│   Withdraw plan                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│ [Procedures] [Plan details] [Activity] [Versions]    <- role=tablist, manual │
├──────────────────────────────────────────────────────────────────────────────┤
│ selected panel  (or, while open, the patient-copy preview instead)           │
└──────────────────────────────────────────────────────────────────────────────┘
```

The content mapping (R01 section 3) and the preserved guarantees (R01 section 4: state and lock, permissions, unsaved edits behind modal surfaces, reloads keyed by plan id, focus after save, unchanged workflows) stand as written, with the changes below.

## 3. Patient copy: access, preview and printing

**Today (verified):** `TreatmentPlanCard` draws "Show patient copy" whenever the plan is **not withdrawn**. The condition does not depend on `canWrite`, so a read-only role (for example the hygienist) can open it; `treatment-plans-complete` "a hygienist reads ... the patient copy" proves it. The server routes it uses (`POST /api/treatment-plans/{id}/copy-issues`, `GET /api/treatment-plan-copy-issues/{issueId}/pdf`, `GET /api/treatment-plans/practice-header`) require `ViewClinicalDocumentation` only. A withdrawn plan has no copy: there is no button, and the server refuses with `409 plan_withdrawn`.

**R02 design:**

- The header has two control groups. The **view group** (Patient copy) is drawn for every reader when the plan is not withdrawn, exactly as today. The **plan-edit group** (all D-03 groups) is drawn only under today's `change` / `locked` conditions. Patient copy is never placed in, or gated by, the edit group.
- The **Patient copy** button has `aria-expanded` and `aria-controls` pointing at the preview. When opened, the unchanged `TreatmentPlanPatientCopy` component renders directly below the header, **in place of the tab row and panel**, which are hidden but still mounted, so their state is kept. Focus moves to the preview region's heading.
- **Closing** (its "Close patient copy" button, or pressing Patient copy again) restores the tab row with the **same selected tab** and the same panel state, and returns focus to the **Patient copy button**.
- **Print (PDF) is unchanged:** one idempotency key per click; `issuePlanCopy` then `openPdf(planCopyIssuePdfUrl(issue.id))`; the server records the issue. On success the PDF opens in a new tab and the status reads "The patient copy was issued and opened as a PDF.". On refusal the pre-opened tab is closed, the status reads "Nothing was printed. {server message}" and no PDF is shown. No client-side page printing is reintroduced. The print stylesheet (copy only, black on white) is unchanged.
- Preview and PDF issuance are **separate checks** (AC-10a and AC-10b).

## 4. Tabs: keyboard and lazy loading (manual activation)

- `role="tablist"` named "Sections of {plan title}"; each tab is a `button` with `role="tab"`, an id, `aria-selected` and `aria-controls`; each panel has `role="tabpanel"`, `aria-labelledby` and `tabIndex=0`.
- **Tab** enters the tablist on the **selected** tab; the next Tab goes into the selected panel.
- **Left/Right** move focus to the previous/next tab and **wrap**; **Home/End** move focus to the first/last tab. **Moving focus selects nothing**: the panel does not change and **no request is made**.
- **Enter or Space** selects the focused tab (and a click selects it).
- **Activity** and **Versions** request their data the **first time they are selected** (`GET .../history`, `GET .../revisions`), never on focus. They keep today's refetch triggers (`rowVersion`, `currentRevision`) once loaded, and their existing loading and failure wording.
- Panels that have been selected stay **mounted but hidden**, so an opened revision, a comparison (and its chosen revisions), and a loaded activity list survive switching away and back, and survive the reload after a save (cards keyed by `plan.id`).
- **Two stacked plans:** each card owns its tab state, ids (`useId`-based, plus plan id) and requests. Arrow keys never move between two plans' tablists, and selecting Versions in one plan loads nothing for the other.

## 5. Mobile layout (390 px)

**R01 baseline** (current build, synthetic 4-procedure plan, `screenshots/metrics.json`, `narrow-390-*.png`):

| Distance from the plan heading | Today, panels closed | Today, history and activity open |
|---|---|---|
| to the first procedure | 335 px | 335 px |
| to the plan actions | 1,801 px | 2,926 px |

**Targets** (same seed, same viewport; measured during implementation by the same method):

- plan actions: **at most 400 px** below the heading, whatever tab is selected (today 1,801–2,926);
- first procedure in the default Procedures tab: **at most 650 px** below the heading (today 335; the header now carries the actions, so a rise is expected and accepted within this bound);
- no horizontal page scroll; the tab row is one line with `overflow-x: auto`, and each tab is at least 44 px high.

If the first-procedure target cannot be met with every action visible, the implementation **stops and reports the measured numbers**. It does not hide actions behind a menu on its own initiative, because that would be a design change needing owner approval.

**Estimate labelling:** the header line always reads "Estimated total (practice fees, not an insurance estimate): $X for N procedures · accepted so far $Y". The full existing wording (estimate label, source sentence) stays unchanged in Plan details. The patient copy keeps its own wording.

**Focused tab in view:** when arrow keys move focus to a tab outside the visible part of a scrolled tab row, that tab is scrolled into view (`scrollIntoView({ block: "nearest", inline: "nearest" })`) and its focus ring is fully visible.

Before/after screenshots and measurements at 390 px and 1440 px are recorded in the implementation evidence, next to the R01 baseline.

## 6. Acceptance criteria (replace R01 section 6)

- **AC-1 Default and header.** Every card shows its header and has Procedures selected on load, for each plan state: Proposed, In progress, locked (finished with completed care), and Withdrawn (with "Show withdrawn plans").
- **AC-2 Edit controls.** Every plan-level edit action offered today, under the same conditions, is in the header's plan-edit group and is visible on every tab. No wording or visibility rule changes.
- **AC-3 Mapping complete.** Every item in R01 section 3 is in its new place; nothing is missing.
- **AC-4 Keyboard (manual activation).** Tab lands on the selected tab; Left/Right move focus and wrap; Home/End go to the first/last tab; moving focus changes neither `aria-selected` nor the panel; Enter and Space select; then Tab enters the panel.
- **AC-5 Lazy loading.** Moving focus across Activity and Versions makes **no** history or revisions request. Selecting each makes exactly one, and shows today's loading and failure wording.
- **AC-6 Scoped state, two plans.** With two stacked plans: each tablist names its plan; selecting a tab, opening a revision or running a comparison in one plan changes nothing in the other; switching away and back keeps the open revision or comparison; after a save in plan A, A's selected tab and B's selected tab are both unchanged.
- **AC-7 Focus after save.** It is as today (the plan heading, or "Plans on record" after a plan withdrawal), and the selected tab is unchanged.
- **AC-8 Permissions and lock.** A read-only role sees no plan-edit group, but sees **Patient copy** and can open all four tabs. A locked plan shows only Revise anyway and Adopt (when adoptable), with no item controls. A withdrawn plan shows neither group (no Patient copy). Billing is still refused at the address.
- **AC-9 Unsaved edits.** While any side panel or dialog is open, the tab row and the header controls are inert; Escape and Cancel still ask the discard question.
- **AC-10a Preview.** Patient copy opens the preview below the header, hides the tab row and panel, and moves focus into the preview. Closing restores the same selected tab and panel state and returns focus to the Patient copy button. This holds for a writer **and** a read-only role.
- **AC-10b PDF issuance.** Print (PDF) issues on the server and opens the issued PDF (`application/pdf`) in a new tab, with the success status. On a server refusal, no PDF tab remains open, the status shows "Nothing was printed." with the server's message, and the preview stays open. The authorization of the routes is unchanged: no back-end diff.
- **AC-11 Mobile.** The section 5 targets are met at 390x844 and measured against the R01 baseline; there is no horizontal page scroll; the tab row is one line; a keyboard-focused tab is scrolled fully into view.
- **AC-12 Estimate wording.** The header total is labelled as a practice-fee estimate that is not an insurance estimate; the full wording is unchanged in Plan details.
- **AC-13 Accessibility.** There are no critical or serious axe violations in light and dark themes, on each tab, and with the preview open, for a writer and for a read-only role.
- **AC-14 No back-end change.** There is no diff under `src/Alveara.Api*`, and the same requests are made on page load as today (Activity and Versions are not fetched until selected).

## 7. Verification map

Story verification is **focused on this screen and its workflows**. Integrated regression is reserved for the release candidate that contains all the selected pre-release stories.

### 7a. Unit tests (vitest; about 2 min)

| Test file | Change | Proves |
|---|---|---|
| **new** `PlanSectionTabs.test.tsx` | new | AC-4 (every key, wrap, no selection on focus move), ARIA attributes, mounted-but-hidden panels, scroll-into-view call (AC-11 keyboard) |
| **new** `TreatmentPlanCard.layout.test.tsx` | new | AC-1 per state; AC-2/AC-8 control groups (writer, reader, locked, withdrawn); AC-5 (mocked API: no call on focus move, one on selection); AC-6 two cards in one panel; AC-10a open/close, restored tab and focus on the Patient copy button, for writer and reader; AC-12 header wording |
| `TreatmentPlanPatientCopy.test.tsx` | unchanged (renders the component directly) | AC-10b success and refusal, already covered: "prints from one button as a server PDF ... can be opened by a reader", "shows the server's reason and prints nothing when the copy is refused" |
| `TreatmentPlanRevisions.test.tsx` | locator: select the Versions tab instead of "Show revision history" | view and compare unchanged |
| `TreatmentPlansPanel.test.tsx`, `TreatmentPlanN023.test.tsx`, `TreatmentPlanN023Proof.test.tsx`, `TreatmentPlanRevise.test.tsx`, `TreatmentPlanReferences.test.tsx` | locator only where they read moved text (rationale, created-by, full estimate) or click show/hide buttons; I'll confirm the exact list by running the suite | behaviour unchanged |
| `ReviewComplete*`, `AdoptCompletion`, `Answers`, `ProcedureDialogs`, `Dialogs`, `ClinicalHistory`, `CompletionResultPanel` | expected unchanged | the workflows did not move |

### 7b. Real-backend walkthroughs (each about 1 min; run in groups under 10 min)

**Changed screens (locator changes plus new assertions):**

| Walkthrough | Locator-only changes | New assertions |
|---|---|---|
| `treatment-plans-complete` | REVISION (rationale and explanation are on Plan details), HISTORY (select Versions), PATIENT COPY and hygienist step ("Show patient copy" -> "Patient copy") | AC-10a focus return and restored tab; **AC-10b real PDF**: click Print (PDF), the popup response is `application/pdf`, and the issue is recorded (`copy-issues` returns 201); **AC-10b real refusal**: with the preview open, the plan is withdrawn through the API in another session, then Print (PDF) shows "Nothing was printed." and no PDF page stays open (server `409 plan_withdrawn`); AC-6 with this spec's two plans; AC-4/AC-5 on the real page (request log shows no history/revisions call on focus move); AC-11 at 390 px with before/after measurement and screenshots; axe per tab (AC-13). **Stale assertion fixed:** the print step asserts that "Print this page" is hidden, a button that no longer exists (so the check always passes); it becomes "Print (PDF)" and "Close patient copy" are hidden in print |
| `treatment-plan-integrity` | PATIENT COPY step label; FINISHED step reads the locked note from the header | AC-8 locked header (only Revise anyway / Adopt) on every tab |
| `treatment-plans` | ACCEPTANCE 3 (history and activity now on tabs); `toContainText("not an insurance estimate")` on the card stays true (header wording) | read-only role: Patient copy present, plan-edit group absent |
| `completion`, `completion-adoption` | Activity/Versions reads go through tabs, if they read them (confirm when editing) | none (their header actions are only moved) |

**Unaffected-by-design (run once, no edits expected):** `finalized-encounter`, `diagnoses`, `diagnoses-structure`, `billing`, `billing-ledger`, `billing-integrity`, `billing-statements`, `slice2-matrix`, `patient-export-package`. They use procedures, the default tab, or plan actions that only moved. A failure in any of them is treated as a regression and diagnosed, not loosened.

**Back-end:** no diff, so no back-end run. The copy-issue authorization is already covered by `TreatmentPlanCopyApiTests` and `TreatmentPlanCopyIssueOwnershipTests`, which are reused as evidence, not rerun.

**For the release candidate (not part of this story's verification):** the strict chain and Stage 2 steps that drive this screen run on the integrated candidate. The final manual E2E's treatment-plan steps get updated wording (tab names, Patient copy); I'll list the changes at N038 closure.

## 8. Estimate

| Work | Days |
|---|---|
| `PlanSectionTabs` (manual activation, scroll into view) + CSS | 0.5 |
| Card restructure: header with view and edit groups, 4 panels, preview swap and focus return, load on selection | 1.0 |
| Unit tests: two new files + locator updates | 1.0 |
| Walkthrough updates: real PDF success and refusal, two-plan scope, request-log checks, 390 px before/after measurement and screenshots, axe per tab; focused runs and fixes | 1.5 |
| Evidence, progress records, closure notes, manual-E2E wording | 0.5 |
| Independent review round(s) and corrections | 0.5–1.0 |
| **Total** | **5–5.5 working days** |

R01's 4.5–5 days rises by about half a day. What R02 adds: the real-backend PDF success and refusal steps (these did not exist for plans before), the two-plan scoping and request-log assertions, and the measured mobile comparison. The code itself is no larger. The risk that could add time: the 650 px first-procedure target at 390 px. If it cannot be met with every action visible, that becomes an owner decision (section 5) rather than more days.

## 9. Remaining decisions and blockers

- **No owner decision is open.** OD-1..OD-3 are decided.
- **Conditional:** if the mobile targets cannot be met with all actions visible, the implementation stops and brings the measurements to the owner.
- **No blocker** for review.

## Requested decision

Approve R02 (layout, sections 3–5, acceptance criteria and verification map), or request changes. Implementation, commits, pushes, official regression windows and release work stay on hold until then.
