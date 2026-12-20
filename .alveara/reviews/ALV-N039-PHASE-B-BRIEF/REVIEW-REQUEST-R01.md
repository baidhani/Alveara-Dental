# ALV-N039 Phase B — pre-implementation brief (REVIEW-REQUEST-R01)

| Field | Value |
|---|---|
| Story | ALV-N039 Phase B: tab hierarchy and available counts (recorded as a Phase B design item in `ALV-N039-BRIEF/R02-ADDENDUM.md`; counts were deferred by `ALV-N039-BRIEF/R01.md`, OD-5) |
| Status | Brief only. No product or test code has been written. Waiting for an independent review. |
| Inspected SHA | `beee0740cec5fd995a5f3b0cf475a838aaf4830d`: local `main` matches `origin/main`. It is the N039 Phase A merge, which has parents `080b846c`… and `325df5a6`…. The checkout was clean. `main` had not moved since the merge, so no newer changes affect Phase B. |
| Out of scope | Billing balance badge; Patient Summary (still deferred, OD-7); any change to the patient header, the Safety strip or N037's Alerts and Clearances counts; integrated regression, the accumulated chain, release work |
| Sources read | Execution Plan v4 (workspace extension-point rule; "no fake counts"); Engineering & Product Reference v2 (no placeholder summaries); `ALV-N039-BRIEF/REVIEW-REQUEST-R01.md`, `R01.md`, `R02-ADDENDUM.md`; Phase A closure (`ALV-N039/R05.md`, `.alveara/EXECUTION_STATUS.json`); the code listed in the evidence column below |
| Phase A records | Not changed. This brief adds only this file and `sketches/`. |

## 1. Current state, checked in the code

| Item | Finding | Evidence |
|---|---|---|
| Tab rows | Grouped draws a row of groups. When the current group has more than one tab, a second row of its sub-tabs follows. Both rows use the same `.alv-tabs > .alv-tab` boxed style; the only difference is a -8 px top margin on the second row. So nothing beyond position separates the two levels, which is the R02 design item. | `PatientWorkspacePage.tsx` (tab bar), `styles/tabs.css`, `PatientWorkspace.css` (`.alv-workspace__subtabs`) |
| Single-tab groups | "Prescriptions" and "Billing" are groups that hold one tab, so they draw no sub-tab row. The group tab is the destination itself. | `app/workspaceLayouts.ts` (`GROUPED`) |
| All tabs | Every visible tab sits in one row of boxed tabs. There is no second level. | `workspaceLayouts.ts` (`ALL_TABS`) |
| Permissions | `hasPermission` reads the account's effective permission list from `/api/auth/permissions`, never a role name. A tab without its permission is removed before any layout arranges it. | `contexts/AuthContext.tsx`, `services/authApi.ts`, `visibleWorkspaceTabs` |
| Counts | None exist today. The registry's header comment forbids fake counts. | `app/patientWorkspaceTabs.ts` |

## 2. Proposed tab hierarchy

Sketches are synthetic: they use the app's own `tokens.css` and `tabs.css`, and the patient and figures are invented. Source: `sketches/sketch.html`.

| Sketch | Shows |
|---|---|
| `sketches/proposed-grouped-desktop-1440.png` | Grouped at desktop width, Visits & Orders open, Follow-ups selected with an open-count badge; the Prescriptions group tab (a single-tab group) carries the open-drafts badge |
| `sketches/proposed-grouped-narrow-390.png` | Grouped at 390 px: the main row wraps to four lines, the sub-tab row wraps to two, and the indent and rule carry onto the wrapped line |
| `sketches/proposed-grouped-desktop-prescriptions-1440.png` | Grouped with the single-tab Prescriptions group selected (no sub-tab row) |
| `sketches/proposed-alltabs-desktop-1440.png`, `sketches/proposed-alltabs-narrow-390.png` | All tabs at desktop width and at 390 px: one level, same badges on the same destination tabs |

**Grouped: main tabs (row 1).** These stay exactly as they are today: boxed tabs, with the selected one joined to the panel and carrying the 3 px accent bar.

**Grouped: sub-tabs (row 2).** The second row changes in five ways that do not rely on colour:

1. **Shape:** the sub-tabs are flat text tabs with no box and no raised background.
2. **Size:** they use the small font size, at 32 px high instead of 40 px. They still meet the 24 px minimum target size (WCAG 2.5.8).
3. **Indentation and a rule:** the whole row is indented, by `--space-6` at desktop width and `--space-3` at 390 px, behind a 3 px vertical rule. Because the row is a wrapping flex container, the indent and the rule also cover wrapped lines.
4. **Selected sub-tab:** it shows in semibold with a 2 px bar in the text colour beneath it, a different marker from the main tabs' joined-box style.
5. **Spacing:** the bottom border of row 1 separates the two rows; row 2 has no bottom border of its own.

The focus ring stays the standard one.

**Wrapping.** Each row wraps independently. Row 1 keeps its boxed look on every line. Row 2 keeps its indent and rule on every line, so a wrapped sub-tab line never looks like a main-tab line. At 390 px this was checked in the sketch: 7 groups over 4 lines, with the 4 Clinical sub-tabs over 2 lines.

**All tabs.** It keeps one level of boxed tabs, the main-tab style, with no change other than the badges. Nothing is indented because nothing is nested.

**Unchanged in both layouts:**
- **Content:** the tab labels, the group membership and order (`GROUPED` / `ALL_TABS`), and the permission filter.
- **Navigation:** URLs and direct links, sub-tab memory, and the selected patient.
- **Markup and behaviour:** `role="tab"`, `aria-selected` and `aria-current`, plus the keyboard behaviour: links in Tab order, with Enter to follow.
- **Saved preference:** the server-held layout preference.
- **Surroundings:** the patient header, the Safety strip, and N037's Alerts and Clearances counts.

**Code impact:** CSS for `.alv-workspace__subtabs` in `PatientWorkspace.css`, plus a modifier class on the second row. `tabs.css`, which is shared with Configuration, Notifications and Billing, is not edited, so other tab users are unaffected.

## 3. Available counts

### 3.1 Candidates against the real sources

| | Follow-ups | Prescriptions | Clinical notes (unsigned) |
|---|---|---|---|
| Label (visible) | `Follow-ups` + badge `3`; `200+` when the source reports `more` | `Prescriptions` + badge `1` | — |
| Meaning | Open follow-up tasks for this patient, whoever they are assigned to (status `Open`). Completed and Cancelled tasks are excluded. | Open (status `Draft`) prescription drafts for this patient. Finalized and Discarded drafts are excluded. A draft is per patient, not per author: any account with effective ManagePrescriptions sees the same drafts in the list today. | Not definable from the current source; see 3.3 |
| Data source | `GET /api/patients/{id}/follow-ups?status=open` returns `FollowUpPage { items, count, more }`. The server filters `Status == Open`. | `GET /api/patients/{id}/prescription-drafts` (default `includeClosed=false`) returns `{ drafts[] }`. The server filters `Status == Draft`. Count = `drafts.length`. | `GET /api/patients/{id}/encounters` returns `EncounterSummary[]` |
| Permission (server) | ViewFollowUps (same as the tab) | ViewPrescriptions | ViewClinicalDocumentation |
| Permission (badge) | Requested and drawn only when the Follow-ups tab is visible, which means effective ViewFollowUps | Requested and drawn only with effective **ManagePrescriptions**. This matches the list page, which asks for drafts only when `canPrescribe` and never shows them otherwise. A viewer-only account sees no badge and causes no request. | — |
| Patient scope | `PatientId == id`; `patient_not_found` → 404 | `PatientId == id`; patient required | — |
| Complete? | Complete up to 200. `PageAsync` takes 201 rows, trims to 200 and sets `more`. `count` is the trimmed length, so it is exact when `more` is false; otherwise the badge shows `200+`, never a false exact number. | Complete: no paging or limit (`ToListAsync`) | — |
| Request cost | One extra GET when a patient opens, and one after each refresh trigger. The payload is up to 200 full task views with names resolved, more than a count needs. On the Follow-ups tab it duplicates the panel's own request. | One extra GET when a patient opens (for prescribers only), and one after each refresh trigger. The payload is all open draft views, usually 0–2. It duplicates the list page's own request on the Prescriptions tab. | — |
| Ready? | **Yes** | **Yes** | **No: defer** |

### 3.2 Behaviour (both badges)

- **Placement:** each badge sits on the individual destination tab, in both layouts. In Grouped, Follow-ups is a sub-tab under Visits & Orders, so its badge is visible only while that group is open. Prescriptions is a single-tab group, and its group tab is the destination, so the badge sits there (**OD-B2**). Parent groups never carry an aggregate or a sum.
- **When shown:** only when the value is *current, permitted and greater than zero*. A badge is never drawn:
  - while loading;
  - after a failed load (the tab shows its plain label, and nothing claims "0");
  - for a zero count;
  - for a request whose patient is no longer the one on screen.
- **Stale responses:** counts are state keyed by patient id. Each patient switch aborts the earlier requests (`AbortController`) and clears the counts before the new patient's tabs paint, in the same layout-effect moment the workspace already uses to select the patient. A response is accepted only if its patient id and request generation match the current ones. So a late answer for patient A can never land on patient B's tab, even when the abort loses the race. This follows the guard pattern of `PatientContextProvider`, and N042 R02's "list on screen" check.
- **Refresh after an action:** the workspace exposes `refreshCount(kind)` through the existing outlet context, and each source calls it after its own change:
  - **Follow-ups:** `FollowUpsPanel`'s `done` (create, edit, complete, cancel) and `reload`;
  - **Prescriptions:** the composer after create, amend start, finalize and discard, and the list page after amend, cancel and discontinue (cancel and discontinue do not change drafts, so they need no call).

  Every patient open also refreshes both counts.
- **Disclosed limit:** a change made by another user appears at the next patient open or the next refresh trigger. There is no polling.
- **Accessibility:** the visible badge is `aria-hidden`. The count is exposed through `aria-describedby` ("3 open follow-ups", "1 open prescription draft"), so the tab's accessible **name stays exactly its label**. This keeps every existing name-based query intact, for example RTL's exact `getByRole("tab", { name: "Prescriptions" })` in `App.prescriptionRoutes.test.tsx`, and the walkthroughs that use `{ name: "Follow-ups" }`. The badge has a 1 px border in the text colour, so it does not rely on colour. Badge changes are not live-announced, to avoid noise.
- **Implementation shape:**
  - a small `useWorkspaceCounts(patientId, hasPermission)` hook, about 80 lines;
  - a `count` slot in the tab-rendering function;
  - no change to the server, the API or the permissions.

### 3.3 Clinical notes: recommend deferring

- The list source cannot identify an unsigned note. `EncounterSummary` carries `(Id, AppointmentId, EncounterAtUtc, Status, IsComplete, EntryCount, AddendumCount)`.
- A **signed** note stays in `Draft` status until it is finalized (`Encounter.cs`: "it is still a Draft to the database"; unsigning is allowed). Counting `Draft` would therefore count signed-but-unfinalized notes as "unsigned".
- The summary also has no author or assignee, so "work assigned to me" cannot be expressed at all.
- Getting a reliable count would need one of two changes:
  - (a) an additive `IsSigned` field on the summary, plus a decision between "all visible unsigned notes" and "mine";
  - (b) per-encounter detail calls, which cost N+1 requests and are rejected.

  Option (a) is an API contract change. It is **brought back for a separate decision (OD-B3)** and is not part of this brief.

## 4. Verification

| AC | Observable criterion | Test |
|---|---|---|
| B-H1 | Grouped: row 2 has the sub-tab modifier class, smaller size and indentation; row 1 is unchanged; the selected sub-tab keeps `aria-current="page"` | unit (class and role structure); walkthrough computed-style check (`padding-inline-start`, `border-inline-start-width`, font size) at 1440 and 390 |
| B-H2 | When wrapping at 390 px, every row-2 tab's left edge sits at or right of the rule; row-1 tabs start at the row's left edge | walkthrough at 390 (bounding boxes) plus a screenshot |
| B-H3 | All tabs: one row, no sub-tab modifier, labels and order the same as today | unit (existing `PatientWorkspace.grouping.test.tsx` extended) |
| B-H4 | Labels, URLs, direct links, sub-tab memory, layout preference, keyboard order and focus are unchanged in both layouts | the existing unit and walkthrough tests pass unchanged; a direct link to `/follow-ups` and `/prescriptions` in each layout |
| B-C1 | Follow-ups badge equals the number of open tasks; zero gives no badge; 201 open gives `200+` | unit (fake source: 0, 3, `more:true`); walkthrough with a synthetic patient carrying 3 open tasks plus 1 completed and 1 cancelled, so the badge reads 3 |
| B-C2 | Prescriptions badge equals the number of open drafts (finalized and discarded excluded); shown only with ManagePrescriptions | unit; walkthrough: a prescriber sees 1, a viewer-only account sees the tab without a badge and **no** drafts request is made (request log) |
| B-C3 | No badge while loading or after a failed load (500 or network); the plain label is shown | unit with a held response and a failing response |
| B-C4 | Count updates after an action: create a follow-up (3→4), complete one (→3), cancel one (→2); finalize or discard a draft (1→0, badge gone) | unit per trigger; walkthrough create/complete plus finalize |
| B-C5 | Patient switch: A's response held, switch to B, release A: B's tab never shows A's count, and B's own count appears | unit (held fake, two patients); walkthrough with the route gate pattern from Phase A R05 |
| B-C6 | Permissions: a role without ViewFollowUps sees no tab and makes no request; a front-desk account (no prescribing) gets no prescription badge; both badges show for a role holding both permissions | unit role matrix on effective permissions (no role names) |
| B-C7 | Accessibility: the accessible name equals the label; the description carries the count; the badge is not colour-only; both layouts at 1440 and 390 | unit (`toHaveAccessibleName`, `toHaveAccessibleDescription`); walkthrough axe check on the tab bar |
| B-C8 | No badge on any parent group in Grouped (Visits & Orders, Clinical and the others) | unit |

- **Affected walkthroughs:**
  - `patient-workspace-real-backend`: new steps for B-H1, B-H2 and B-C1–C7.
  - `follow-ups-real-backend` and `prescription-workflow-real-backend`: re-run only. They find tabs by name, and names are unchanged.
  - `prescriptions-real-backend`, `billing-*` and `safety`: re-run (shared tab bar).
- **Chain:** not touched. No stage asserts tab styling or counts.
- **Final manual E2E steps:**
  - both layouts at desktop and at 390 px, with the hierarchy readable on wrapped rows;
  - the badges with 0, 1 and several items;
  - a badge updating after adding and completing a follow-up, and after finalizing a draft;
  - switching between two patients with different counts;
  - a viewer-only account;
  - actual 200 % browser zoom (carried over from Phase A).

## 5. Estimate (working days)

| Item | Implementation | Verification | Review | Total |
|---|---|---|---|---|
| Hierarchy (CSS, modifier, tests, both widths) | 0.5 | 0.5 | 0.25 | **1.25** |
| Count infrastructure (hook, patient-keyed guard, describedby slot, refresh context) | 0.75 | 0.5 | 0.25 | **1.5** |
| Follow-ups count | 0.25 | 0.5 | 0.25 | **1.0** |
| Prescriptions count (incl. composer and list refresh triggers, permission check) | 0.5 | 0.5 | 0.25 | **1.25** |
| **Phase B as recommended** | | | | **5.0** |
| Clinical notes, deferred (if OD-B3 later adds `IsSigned`: server and contract change plus client) | | | | about 2.0, not included |

The infrastructure is needed once for any count. The hierarchy can ship alone (1.25 days) if the owner wants to split the work.

## 6. Owner decisions needed before coding

| # | Decision | Recommendation |
|---|---|---|
| OD-B1 | Sub-tab styling: flat, smaller, indented behind a vertical rule, with an underline bar on the selected sub-tab (sketches) | Approve as sketched |
| OD-B2 | The single-tab Prescriptions group carries the drafts badge on its group tab (it is the destination, not an aggregate). Follow-ups' badge is visible in Grouped only while Visits & Orders is open, because no aggregate goes on the group | Approve both as stated |
| OD-B3 | Clinical notes "unsigned" badge: defer. It needs an additive `IsSigned` field on `EncounterSummary` (an API contract change) and a choice between "all visible unsigned" and "mine" | Defer; decide separately |
| OD-B4 | Prescription drafts count means all open drafts for the patient (the same set the list shows any prescriber), shown only with effective ManagePrescriptions | Approve |
| OD-B5 | Refresh model: on patient open and after the user's own actions; no polling; other users' changes appear at the next open | Approve |
| OD-B6 | Use the existing endpoints (a client fan-out of 2 extra GETs per patient open, at most). No new summary endpoint | Approve; revisit only if the payload cost shows up in measurements |

No product code, tests, commits, pushes, PRs, integrated regression, chain runs or release work were done for this brief.
