# ALV-N037 — Pre-implementation brief R01: Safety tab layout (U-009)

- **Story:** ALV-N037. Execution Plan v4, "Recorded later stories": *Safety tab layout: separate Alerts and Clearances, keep the summary (U-009)*.
- **Inspected:** `main` at `ab6b40fbc123d33baa5d94eefb01450aa347f9ba`. Local `main` was fast-forwarded to `origin/main`; it includes the ALV-N042 merge.
- **State:** brief only. No product or test code changed. Nothing committed or pushed. `.colaberry/` untouched. ALV-N039 on hold.
- **Scope lock:** client layout only. API, schema, clinical rules, permissions, audit and the wording of every action stay as they are.

## 1. Sources read

| Source | What it says for N037 |
|---|---|
| `GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, "Recorded later stories (ALV-N037 to ALV-N045)" | The scope line quoted above; each story needs its own approved brief. |
| `GPT Docs/Alveara_Dental_Engineering_Product_Reference_v2.md` | No N037- or U-009-specific rule. The general rules apply: words and not colour alone, "nothing listed does not mean none", permissions decide controls and never data. |
| N037–N050 backlog: the plan's two later-story tables, plus `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md` item 13 and its U-009 row | "Separate later design story". No estimate in the files; the **1–2 working days** planning range is from the owner's order. |
| `docs/stabilization/UNASSIGNED_FINDINGS.md`, U-009 | Alerts and clearances share one crowded page, so important items are pushed down. Suggested fix: sub-tabs Alerts and Clearances, with the summary strip above both. Assigned to ALV-N037. |

## 2. The current screen

Screenshots use synthetic data. One patient has:
- 3 active alerts (Critical, High, Moderate) and 1 resolved alert;
- 2 allergies and 1 medication;
- 4 clearances: requested, received, resolved and cancelled.

Files in `screenshots/`: `dentist-desktop-1440-current.png`, `dentist-narrow-390-current.png`, `assistant-desktop-1440-current.png` (read-only), and `metrics.json`. They were captured through the walkthrough runner on build `573da88afb4d4c38`, which is built from the same source tree as `ab6b40fb`; the runner confirmed it served that build. The temporary capture script was deleted and never committed.

### Where things are now

The route is `/patients/:id/safety`; Safety is the first sub-tab of the **Clinical** group. The panel is `SafetyPanel.tsx` (257 lines).

| # | Block (top to bottom) | Belongs to | y at 1440 px (page 2,668) | y at 390 px (page 4,020) |
|---|---|---|---|---|
| 0 | **Header safety strip** (`SafetyStrip`, in the patient header on every patient screen): counts, highest severity, unacknowledged alerts, items needing review, gaps, "Open safety details" | the **patient safety summary** | top | top |
| 1 | h2 "Patient safety details", intro, status line (`role=status`, sticky), conflict banner | neither (page frame) | 458 | 871 |
| 2 | "Not established" (gaps) | neither (summary-like) | 634 | 1,106 |
| 3 | "Active alerts and safety information": clinician alerts **and** allergies and current medications read from the clinical record, most urgent first; severity, kind and status badges; Acknowledge, Change, Resolve, History; "Add an alert" (side panel) | Alerts | 783 | 1,318 |
| 4 | "Clearances": every clearance in any state; Mark as received, Attach/Replace document, Resolve, Cancel clearance, History; "Request a clearance" (side panel) | Clearances | **1,823** | **2,813** |
| 5 | "Resolved alerts (n)", collapsed, with Reopen | Alerts | **2,622** | **3,981** |

Observations:
- **Clearances are below the fold.** They start two desktop screens down, and three-plus phone screens down.
- **Resolved alerts are separated from the alerts.** They sit after every clearance, at the very bottom.
- **"Not established" and the page frame belong to neither section.**
- **The Alerts list is not only alerts.** It also contains the allergies and medications read from the clinical record. This matters for the tab label (OD-1).

### How users reach Safety now

| Entry | Target | Needs a particular tab or record? |
|---|---|---|
| Header strip, "Open safety details" (`SafetyStrip.tsx:80`), on every patient screen, including an open encounter | `/patients/:id/safety` | Everything the strip lists below its headline (unacknowledged alerts, items needing review, gaps) is alerts content. The headline's "n clearances open" count is not tied to any link. **Lands on Alerts.** |
| Workspace sub-tab "Safety" | same | no |
| Visit board card: "Safety alert on file", "Clearance open" | **plain text, not a link** | no |
| Notifications, follow-ups, work queue (`NotificationLinkService.cs`) | no safety links (documents, follow-ups or the patient only) | no |
| Direct URL or bookmark | same | no |
| Return after saving (side panels and dialogs) | `returnFocusTo` the "Active alerts…" heading (`alv-safety-active`) or the "Clearances" heading (`alv-safety-clearances`), plus `focusHeadingIfLost` | It must stay inside the tab where the action was made. |

No existing link needs to land on a particular record. Only a future link to a clearance would want `?tab=clearances`, and the proposed address supports that.

## 3. Proposal: the smallest change that solves U-009

Sketches (annotated mock, same synthetic data): `proposed-desktop-1440-alerts.png`, `proposed-desktop-1440-clearances.png`, `proposed-narrow-390-alerts.png`, `proposed-narrow-390-clearances.png`.

**Layout:**
1. **Unchanged:** the header safety strip, as the patient safety summary on every screen.
2. **Above both tabs, unchanged:** h2, intro, status line, conflict banner, and "Not established".
3. **New tab row** "Patient safety sections", with two tabs:
   - **Alerts**, the default: rows 3 and 5. "Resolved alerts (n)" moves up, directly under the active list and its "Add an alert". It stays collapsed.
   - **Clearances:** row 4, with its list, actions, dialogs, history and "Request a clearance".
4. **Tab component:** reuse `PlanSectionTabs` from ALV-N038 unchanged (WAI-ARIA tabs, manual activation, Left/Right/Home/End, the focused tab scrolled into view). There is one data read as now (`GET …/safety`), so both panels mount at once. The unselected panel is `hidden`, not unmounted, so the "just saved" highlight, open History disclosures and side-panel focus targets survive a tab switch.

**Kept exactly:**
- urgency badges and severity order;
- Acknowledge, Change, Resolve, Reopen;
- the clearance workflow and its refusals;
- the read-only rendering (`ManageClinicalNotes` decides write controls; `ViewClinicalDocumentation` decides Acknowledge);
- the conflict banner, the dialog message routing and the safety-changed event that refreshes the strip;
- every audit event, since no API changes.

**Default tab: Alerts.** Everything urgent is there: severity, unacknowledged items, needs-review. The strip's link and the existing chain and walkthrough steps all expect to see alerts, allergies and medications first. No current route or workflow suggests Clearances as the default.

### Behaviour

| Situation | Result |
|---|---|
| Arrive from the strip, the sub-tab, or `/safety` directly | Alerts tab. No change to the strip link. |
| `/safety?tab=clearances` (direct, bookmark, future link) | Clearances tab. |
| Unknown `?tab=` value | Alerts; the address is left as typed. |
| Switch tab | The address updates with **replace** (`?tab=clearances`; Alerts has no parameter). This is the same pattern as the Practice configuration page (`ConfigurationHubPage`, F-200). |
| Refresh | Stays on the same tab. |
| Back | Leaves the Safety screen, to the previous page. It does not step back through tabs, matching Configuration and ALV-N038's tabs. |
| Open side panel or dialog | Modal. The tab row cannot be reached until it closes, and the existing unsaved-changes question is unchanged. No new guard. |
| Return after saving | The panel closes and focus goes to that tab's heading, as now. The status line above the tabs announces the result. |
| Switch patient | The workspace remounts for the new patient on Alerts, as now. |
| Safety strip refresh after a change | Unchanged (`announceSafetyChanged`). |

### Owner decisions needed to approve the brief

- **OD-1 — Tab labels.** Recommended: **"Alerts"** and **"Clearances"**, keeping the existing in-panel headings ("Active alerts and safety information", "Clearances"). The panel heading already says the list includes allergies and medications. Alternative: "Alerts and safety information", which is long on a phone.
- **OD-2 — Counts in the tab labels.** Recommended: yes, in words: **"Alerts (6 active)"** and **"Clearances (2 open)"**. The numbers come from data already on screen (active entries; clearances Requested or Received), so no API change is needed. Without counts, an open clearance is hidden behind an unselected tab, and only the strip headline mentions it. Alternative: no counts. A counts style for the workspace tabs is ALV-N039's question; this would be local to Safety and can be aligned later.
- **OD-3 — Resolved alerts placement.** Recommended: directly under the active alerts, inside Alerts. Alternative: keep it last in the Alerts tab after "Add an alert". The difference is cosmetic.
- **Informational, not a decision:** Safety is already a sub-tab of Clinical, so this adds a third tab row (Clinical › Safety › Alerts/Clearances). The two-tab row is small and labelled, and the alternative of moving Safety out of Clinical is ALV-N039 territory.

## 4. Acceptance criteria and focused verification

### Acceptance criteria

| AC | Criterion (observable) |
|---|---|
| AC-1 | The Safety screen shows the heading, intro, status line and "Not established" above a tab row named "Patient safety sections" with tabs Alerts and Clearances. The header strip is unchanged. |
| AC-2 | Alerts (default) holds the active alerts and safety information (alerts, allergies, medications) with every badge and action, "Add an alert", and "Resolved alerts (n)". Clearances holds every clearance, its actions and history, and "Request a clearance". Nothing appears in both tabs. |
| AC-3 | Tab behaviour: manual activation, only the selected tab in the Tab order, and Left/Right/Home/End move focus. The selected tab is `aria-selected` and owns its `tabpanel`. |
| AC-4 | Address: `?tab=clearances` opens Clearances, and refresh keeps it. Switching uses replace. Back leaves the screen. An unknown value shows Alerts. The strip link lands on Alerts. |
| AC-5 | A writer (Dentist) can do every existing action in its tab, with unchanged wording, refusals and conflict handling. After each save the side panel or dialog returns focus to that tab's heading, and the status line announces the result. |
| AC-6 | A read-only role (Assistant, Hygienist) sees both tabs and can acknowledge, but has no add, change, resolve, request or clearance actions. Front desk, office manager and billing are refused as now. |
| AC-7 | Switching tabs keeps what was opened (History disclosures, the just-saved highlight) and makes no new request. |
| AC-8 | (If OD-2 is approved) Tab counts match the data and update after an action, e.g. "Clearances (2 open)" becomes "(1 open)" after a resolve. |
| AC-9 | At 390 px: no sideways scroll; the tab row is reachable; and nothing focused (tabs, alert and clearance actions) is covered by the sticky status line, using ALV-N042's live probe. If it is covered, the fix stays local to Safety. |
| AC-10 | Accessibility: axe finds 0 critical or serious issues for both tabs, writer and read-only, in light and dark themes (8 combinations), at desktop width. |
| AC-11 | No API, schema, permission or audit change: the server diff is empty, and the walkthrough's TRUST step still passes. |

### Proof map

**Unit tests** (`src/Safety.test.tsx`, 426 lines, 20 tests):
- **Updated:**
  - the 5 clearance tests, the read-only test and the axe test, which first select the Clearances tab (about 7 tests, locator-only changes);
  - the resolve/reopen test, which only checks that "Resolved alerts" now sits in Alerts.
- **New:**
  - the tab structure and default (AC-1, AC-2);
  - keyboard (AC-3);
  - URL, refresh and an unknown value (AC-4, with a memory router);
  - focus returning to each tab's heading after save (AC-5);
  - panels kept with no extra request (AC-7);
  - counts (AC-8);
  - read-only in both tabs (AC-6);
  - jest-axe on both tabs.

**Walkthrough `safety-real-backend.spec.ts`** (12 steps):
- **Updated:**
  - the CLEARANCES step selects the Clearances tab before "Request a clearance", and adds a refresh check that it stays;
  - the ACCESS step covers read-only in both tabs.
- **New steps:**
  - TABS (default, keyboard, address, Back);
  - a patient with active and resolved alerts and several clearances, as in the brief's synthetic seed;
  - 390 px (overflow, keyboard reach, the occlusion probe);
  - the AC-10 axe matrix.
- **Unchanged:** ALERT LIFECYCLE, KEYBOARD, CONCURRENCY and TRUST (Alerts is the default).

**Other walkthroughs and chain:**
- Walkthrough `encounter-chart-real-backend.spec.ts`: the strip link lands on Alerts and sees Penicillin. Expected unchanged; run it to prove that.
- Chain stage 5 (`/safety`, Penicillin, Lisinopril, Anticoagulant on the default tab) and stage 11 ("Resolved alerts (n)" click, now inside Alerts): read as **unaffected**. Type-checked; run later in the integrated regression.
- Stage 13 uses the API only.

**Locator and navigation changes:** clearance actions now need a tab selection first, and "Resolved alerts" moves within the Alerts tab. Heading ids `alv-safety-active` and `alv-safety-clearances` are kept, so focus targets don't change.

**Final manual E2E** (manual E2E plan step 4.06):
- "Safety tab: add an alert and a clearance" becomes "…add an alert on **Alerts**; open **Clearances** and request a clearance".
- Add:
  - refresh on Clearances stays there;
  - Back leaves Safety;
  - the strip link opens Alerts;
  - (if OD-2) the counts change after resolving a clearance;
  - a 390 px pass.
- Step 4.07 (direct URL refused for front desk and billing) is unchanged.

## 5. Estimate

| Part | Days | Drivers |
|---|---|---|
| Implementation | 0.75–1 | Restructure `SafetyPanel` into a frame plus two panels; reuse `PlanSectionTabs` unchanged; URL parameter as in Configuration; counts (OD-2); move "Resolved alerts". If the sticky status line covers focus at 390 px (as on Prescriptions in ALV-N042), make it static for Safety only. |
| Focused verification | 0.75–1 | About 7 unit tests re-pointed and about 9 added; the safety walkthrough updated, plus 4 new steps (tabs, mixed patient, 390 px, the 8-combination axe matrix); runs: Safety unit tests, full client vitest, tsc, lint, build, walkthroughs `safety` and `encounter-chart`, repository checks. |
| Review and closure | 0.25–0.5 | One review round, plus closure records. |
| **Total** | **1.75–2.5 (expected 2)** | — |

The total is slightly above the backlog's 1–2 days. The drivers are the 390 px occlusion check that ALV-N042 showed is needed, the accessibility matrix across both roles and themes, and the URL behaviour.

Shared navigation impact is low:
- no workspace tab, route or layout change;
- the strip link is unchanged;
- no chain stage expected to change.

The accumulated chain and the integrated regression wait for the candidate that contains all selected pre-release stories.

## 6. Risks and limits

- **Hidden open clearances:** an open clearance moves out of view by default. OD-2 counts and the strip headline ("n clearances open") are the mitigation.
- **Three tab levels:** see the informational note under section 3; ALV-N039 may revisit Safety's place.
- **Unchanged content:** clinical wording and the safety rules stay as they are. Any finding outside this layout is logged as a new U-nnn, not fixed here.

## 7. Evidence

The screenshots and `metrics.json` in `screenshots/` are synthetic and contain no paths or credentials. The raw capture log stays private as `[private evidence ALV-N037-BRIEF-CAPTURE]`.
