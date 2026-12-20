# ALV-N039 Phase B — pre-implementation brief (REVIEW-REQUEST-R02)

| Field | Value |
|---|---|
| Story | ALV-N039 Phase B: tab hierarchy and available counts |
| Supersedes | `REVIEW-REQUEST-R01.md` (kept unchanged, with its `sketches/`) |
| Status | Brief only. No product or test code has been written. Waiting for an independent review. |
| Inspected SHA | `beee0740cec5fd995a5f3b0cf475a838aaf4830d` (the Phase A merge). Before R02, `origin` was fetched again and local `main` equals `origin/main`, so `main` has not moved and nothing new affects the brief. |
| Out of scope | Clinical notes count (deferred); Billing balance badge; Patient Summary; any new summary endpoint; changes to the patient header, the Safety strip or N037's Safety counts; integrated regression, the accumulated chain, release work |

## Changes from R01

1. **Indent removed:**
   - The sub-tab strip now aligns with the main row. A thin 2 px rule sits at the strip's left edge, followed by 8 px of padding, which clears the 2 px focus ring and its 2 px offset.
   - The rule continues along wrapped sub-tab lines.
   - R01's indentation checks (B-H1, B-H2) are replaced.
2. **Roomier sub-tabs:** the sub-tabs are now 40 px high, with body-size text instead of R01's 32 px small text. They stay flat, and the selected one is semibold with a 2 px underline bar in the text colour. No icons are added.
3. **Count pill redesigned:**
   - **Look:** a compact, softly filled, neutral pill after the label (the `--color-border` fill with `--color-text`), replacing R01's outlined pill.
   - **Fit:** label and pill never split on a wrap. `1`, `12` and `200+` are shown.
4. **Owner decisions recorded:**
   - Follow-ups and Prescriptions are approved; Clinical notes is deferred.
   - The Prescriptions count requires **both** effective ViewPrescriptions and ManagePrescriptions.
   - Existing endpoints only, with no polling.
   - This closes R01's OD-B2 to OD-B6.
5. **New contrast and focus checks** cover both themes.
6. **Estimate:** confirmed at 5.0 days, with the split slightly rebalanced (section 5).

## 1. Tab hierarchy (revised)

| Sketch (`sketches-r02/`) | Shows |
|---|---|
| `r02-grouped-desktop-1440-light.png`, `r02-grouped-desktop-1440-dark.png` | Grouped at desktop width in both themes: boxed main row; aligned flat sub-tab strip with the rule; Follow-ups selected with pill `3` (light) or `12` (dark); the Prescriptions group tab with pill `1` |
| `r02-grouped-narrow-390-wrapped-light.png`, `r02-grouped-narrow-390-wrapped-dark.png` | Grouped at 390 px: the sub-tab strip wraps to two lines, and the rule runs the full height; Follow-ups carries `200+`, which stays with its label; keyboard focus on the first sub-tab, Appointments, with the ring clear of the rule |
| `r02-grouped-narrow-390-clinical-light.png` | Grouped at 390 px, Clinical open (4 sub-tabs wrapping), Prescriptions pill `12` on the wrapped main row |
| `r02-grouped-prescriptions-1440-light.png` | The single-tab Prescriptions group selected: no sub-tab strip, and the pill sits on the destination tab |
| `r02-alltabs-desktop-1440-light.png`, `r02-alltabs-narrow-390-light.png`, `r02-alltabs-narrow-390-dark.png` | All tabs: one boxed level, no rule; pills on Follow-ups (`12`, `200+`) and Prescriptions (`1`) |

The source is `sketches-r02/sketch-r02.html`, rendered with the app's `tokens.css` and `tabs.css`. All data is synthetic.

**Grouped:**
- **Main row:** unchanged. Boxed tabs, with the selected one joined to the panel and carrying its accent bar.
- **Sub-tab strip:**
  - **Shape:** flat tabs (no box, no fill), 40 px high, padding 8 × 12 px.
  - **Position:** left-aligned with the main row (no margin); a 2 px `--color-border-strong` rule on the strip's left edge, followed by 8 px padding.
  - **Selected sub-tab:** semibold, with a 2 px underline bar in `currentColor`.
- **Telling the levels apart:**
  - box versus flat, and joined-box versus underline;
  - the rule;
  - the strip sitting directly under the main row's bottom border.

  None of these cues depends on colour.
- **Wrapping:** each row wraps independently. The strip is a wrapping flex container with the rule on its border, so the rule spans every wrapped line.

**All tabs:** one boxed level, with no strip and no rule. Only the pills are added.

**Preserved:**
- labels, group membership and order;
- routes and direct links, sub-tab memory, permissions;
- `role="tab"` / `aria-selected` / `aria-current`, and keyboard order;
- the server-held layout preference;
- the patient header, the Safety strip and N037's Safety counts.

**Code impact:** `.alv-workspace__subtabs` in `PatientWorkspace.css`, plus a modifier class, plus the pill class. The shared `tabs.css` is not edited.

## 2. Count pills and the approved counts

**Pill:**
- **Look:** a compact pill after the label, softly filled and neutral: `--color-border` background, `--color-text` number, `--font-size-xs`, semibold, tabular figures, 20 px high, 24 px minimum width, 7 px side padding.
- **Content:** no colour carries meaning; the number is the content.
- **No split on wrap:** the tab is `white-space: nowrap`, so label and pill never separate. The tab wraps as a unit.
- **Measured contrast:**

  | Theme | Number on fill | Requirement |
  |---|---|---|
  | Light | 12.6:1 (`#16202b` on `#dde2e8`) | 4.5:1 |
  | Dark | 10.0:1 (`#e7ecf2` on `#2a3946`) | 4.5:1 |
- **Accessible name:**
  - The visible pill is `aria-hidden`, and the tab's accessible name stays exactly its label.
  - The count is the tab's description through `aria-describedby`: "3 open follow-ups", "1 open prescription draft", "more than 200 open follow-ups".

| | Follow-ups (approved) | Prescriptions (approved) |
|---|---|---|
| Counts | Open tasks (`Open`) for the selected patient; Completed and Cancelled excluded | Saved open drafts (`Draft`) for the selected patient; Finalized and Discarded excluded |
| Source | `GET /api/patients/{id}/follow-ups?status=open` → `{ items, count, more }` | `GET /api/patients/{id}/prescription-drafts` → `{ drafts[] }`, count = length (unpaged, complete) |
| Pill text | `count`; `200+` **only** when `more` is true (server cap 200) | length |
| Access | Effective ViewFollowUps (the same as the tab) | Effective **ViewPrescriptions and ManagePrescriptions**, checked before requesting; a view-only user makes no draft-count request |
| Placement in Grouped | The **Follow-ups** sub-tab under Visits & Orders; the group carries no total | The single **Prescriptions** tab (it is the destination) |
| Placement in All tabs | The Follow-ups tab | The Prescriptions tab |

**Behaviour (both counts):**
- **Plain label:** shown while loading, after an error, at zero, and when access is absent.
- **Patient switch:**
  - Counts are keyed by patient id and are **cleared immediately**, in the same layout effect that selects the patient.
  - In-flight requests are aborted.
  - A response is applied only if its patient id and request generation are still current, so late responses are ignored.
- **Refresh:** on patient open, and after the relevant actions. There is no polling.
  - **Follow-ups:** create, edit, complete, cancel and reload in the panel.
  - **Prescriptions:** create draft, start amendment, finalize and discard, in the composer and the list page.

  The trigger is a `refreshCount(kind)` passed through the existing workspace outlet context.
- **Server and permissions:** no new endpoint, no server change, no permission change.

## 3. Verification (revised)

| AC | Observable criterion | Test |
|---|---|---|
| B-H1 (replaces R01 B-H1) | Grouped: the sub-tab strip's left edge equals the main row's left edge (±1 px); the rule is at the strip's left edge; sub-tabs are flat; row 1 is unchanged | walkthrough bounding boxes and computed style at 1440 and 390; unit for the modifier class and role structure |
| B-H2 (replaces R01 B-H2) | At 390 px with a wrapped strip, the rule spans the full strip height (the rule's box height equals the strip height) and every sub-tab starts right of the rule plus its padding | walkthrough at 390 (Visits & Orders with `200+`, Clinical) |
| B-H3 | Selected sub-tab is clear: `aria-current="page"`, semibold, 2 px bottom bar present; no other sub-tab has the bar | unit; walkthrough computed style |
| B-H4 | Keyboard focus near the rule: focusing the first sub-tab shows the full focus ring with no overlap on the rule (outline box left ≥ rule right) | walkthrough with keyboard Tab, bounding box check, screenshot in both themes |
| B-H5 | All tabs: one boxed level, no strip, no rule; labels and order unchanged | unit (extend `PatientWorkspace.grouping.test.tsx`) |
| B-H6 | Routes, direct links, sub-tab memory, layout preference and keyboard order are unchanged in both layouts | the existing unit and walkthrough tests pass unchanged; direct links to `/follow-ups` and `/prescriptions` in each layout |
| B-P1 | Pill fit: `1`, `12`, `200+` render on one line with their label at 1440 and 390; label and pill share the same line box | walkthrough (pill top equals label line) |
| B-P2 | Pill contrast: number on fill ≥ 4.5:1 in light and dark | unit contrast test in `styles/patientWorkspaceContrast.test.ts` (existing contrast pattern) |
| B-P3 | Accessible name equals the label; the description carries the count wording | unit `toHaveAccessibleName` and `toHaveAccessibleDescription`; walkthrough axe on the tab bar |
| B-C1 | Follow-ups pill equals the open count; Completed and Cancelled excluded; zero gives no pill; `more:true` gives `200+` | unit (fakes 0, 3, `more`); walkthrough with a synthetic patient carrying 3 open tasks plus 1 completed and 1 cancelled |
| B-C2 | Prescriptions pill equals the open drafts; Finalized and Discarded excluded | unit; walkthrough |
| B-C3 | Access matrix: without ViewFollowUps there is no tab and no request; with ViewPrescriptions only there is no pill and **no** drafts request (request log); with both permissions the pill appears; effective permissions only, no role names | unit role matrix; walkthrough request log for a view-only account |
| B-C4 | Plain label while loading and after a 500 or network failure | unit (held and failing fakes) |
| B-C5 | Updates after actions: follow-up create (3→4), complete (→3), cancel (→2); draft finalize or discard (1→0, pill gone) | unit per trigger; walkthrough create/complete and finalize |
| B-C6 | Patient switch: counts clear at once; A's held response released after switching to B is ignored; B's own count appears | unit (two patients, held fake); walkthrough with the Phase A R05 route-gate pattern |
| B-C7 | No pill or total on any parent group | unit |

- **Affected walkthroughs:**
  - `patient-workspace-real-backend`: new steps.
  - `follow-ups-real-backend`, `prescription-workflow-real-backend`, `prescriptions-real-backend`, `billing-*` and `safety`: re-run only; tab names are unchanged.
- **Chain:** not touched.
- **Final manual E2E steps:**
  - both layouts at desktop and at 390 px, in light and dark;
  - a wrapped strip with its rule;
  - pills at 1, a multi-digit count and `200+`;
  - updates after a follow-up action and after finalizing a draft;
  - a patient switch;
  - a view-only prescriptions account;
  - keyboard focus on the first sub-tab;
  - actual 200 % browser zoom (carried over from Phase A).

## 4. Estimate (working days)

Five days is confirmed; within it the split is rebalanced:

| Item | Implementation | Verification | Review | Total |
|---|---|---|---|---|
| Hierarchy (aligned strip and rule, wrap, focus, both themes) | 0.5 | 0.5 | 0.25 | **1.25** |
| Shared count work (pill, describedby, patient-keyed guard, refresh context, contrast test) | 0.75 | 0.5 | 0.25 | **1.5** |
| Follow-ups count | 0.25 | 0.5 | 0.25 | **1.0** |
| Prescriptions count (two-permission gate, composer and list triggers) | 0.5 | 0.5 | 0.25 | **1.25** |
| **Total** | | | | **5.0** |

## 5. Open decisions before coding

| # | Decision | Recommendation |
|---|---|---|
| OD-B7 | **Contrast of the thin rule.** `--color-border-strong` measures 1.8:1 against the surface in both themes, below the 3:1 non-text guideline (WCAG 1.4.11). This is acceptable only if the rule is treated as a decorative supporting cue: the hierarchy is already carried by flat versus boxed, the underline and position. The alternative is `--color-text-muted` (about 5:1), which is a visibly heavier line. | Keep `--color-border-strong` and treat the rule as decorative. Say so if the heavier rule is preferred. |

No other decision is open. The design and count decisions in the owner's R02 instruction are recorded above.

No product code, tests, commits, pushes, PRs, `.colaberry/` changes, integrated regression, chain runs or release work were done for this revision.
