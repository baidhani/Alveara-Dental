# ALV-N039 Phase B — pre-implementation brief (REVIEW-REQUEST-R03)

| Field | Value |
|---|---|
| Story | ALV-N039 Phase B: tab hierarchy and available counts |
| Supersedes | `REVIEW-REQUEST-R02.md`, for the Grouped sub-tab design only. R01, R02, `sketches/` and `sketches-r02/` are kept unchanged. |
| Status | Design brief and sketches only. No product or test code has been written. Waiting for an independent review. |
| Inspected SHA | `beee0740cec5fd995a5f3b0cf475a838aaf4830d`, the Phase A merge. `origin` was fetched before editing: local `main` equals `origin/main`, the checkout is on `main`, and the only change in the working tree is this untracked brief folder. Nothing new has arrived, so nothing affects the brief. |
| Unchanged from R02 | Count scope, placement, permissions, accessible name and description, and the zero/loading/failure/refresh/switch rules (R02 section 2); All tabs; boxed main tabs; out-of-scope list (Clinical notes deferred; no Billing balance, Patient Summary or summary endpoint; no change to the Safety strip or N037 counts) |

## Change summary

R02 sub-tabs read as text links with an underline. R03 turns them into **one continuous, lightly tinted strip**. The selected segment gets a **stronger fill across its full width**, a **3 px accent line on its bottom edge** and semibold text. Everything else stays as R02 had it:
- the strip is flush with the main row;
- the thin decorative rule stays at the strip's left edge;
- the strip background and the rule run through every wrapped line;
- the R02 count pills stay, kept with their labels.

Keyboard focus is a separate inset outline, so it can never be confused with selection.

## 1. What the reference contributed, compared with R02

| Aspect | R02 | R03 | From the reference? |
|---|---|---|---|
| Container | No background; the tabs float under the main row | Continuous tinted strip spanning the row and every wrapped line | Yes: the shared background strip |
| Selected tab | Semibold text plus a 2 px bar in the text colour; no fill | A filled segment (the full tab box) plus a 3 px accent line along its bottom edge, and semibold text | Yes: the filled, accented selected segment |
| Unselected tabs | Muted text, flat | Muted text on the strip, flat | Partly (the muted siblings) |
| Height | 40 px | 44 px (roomier, nearer the reference's proportion) | Partly |
| Icons | None | None (the reference's icons not adopted) | No |
| Colour | — | Alveara's info/accent tokens, not the reference's green | No |
| Rule, alignment, pills | Rule at the left edge, flush, neutral pills | Unchanged; the pill inside the selected segment switches to the surface colour so it stays distinct from the stronger fill | No |

## 2. Design

**Sketches** (`sketches-r03/`). All four required sketches use the same synthetic patient and the same selection: Grouped, **Visits & Orders → Follow-ups**.

| Sketch | Width and theme | Shows |
|---|---|---|
| `r03-grouped-desktop-1440-light.png` | 1440, light | strip, selected segment, pill `3` (surface pill on the selected fill); Prescriptions group tab pill `1` |
| `r03-grouped-desktop-1440-dark.png` | 1440, dark | the same with pill `12` |
| `r03-grouped-narrow-390-light.png` | 390, light | strip wrapped to two lines; strip and rule continue; `200+`; **focused unselected Appointments**, beside the rule, while Follow-ups stays selected |
| `r03-grouped-narrow-390-dark.png` | 390, dark | the same wrap and `200+`; **focused unselected Referrals & labs** at the start of the wrapped line (the wrap boundary) |
| `r03-grouped-desktop-1440-light-rule-hidden.png`, `r03-grouped-narrow-390-light-rule-hidden.png` | extra | the rule hidden: hierarchy check |

Source: `sketches-r03/sketch-r03.html`. It is rendered with the app's `tokens.css` and `tabs.css`, and all data is synthetic.

**Palette.** Existing tokens only; two derived values use `color-mix`, and no new hex values are introduced.

| Role | Light | Dark |
|---|---|---|
| Strip `--subtab-strip` | `color-mix(--color-info-bg 60%, --color-surface)`, about `#f2f7f9` | `color-mix(--color-surface 70%, --color-bg)`, about `#15202b` |
| Selected fill `--subtab-selected` | `color-mix(--color-info 14%, --color-surface)`, about `#e2e9ed` | `color-mix(--color-info 22%, --color-surface)`, about `#2d4455` |
| Accent line | `--color-info` `#2d5f7c` | `--color-info` `#78b4d6` (the same token as the main tab's accent bar) |
| Selected text / unselected text | `--color-text` / `--color-text-muted` | the same tokens |
| Rule (decorative) | `--color-border-strong` | `--color-border-strong` |
| Focus | `--color-focus-ring`, 2 px, inset by 4 px | the same token |
| Pill | R02 neutral `--color-border` fill; on the selected segment, `--color-surface` fill | the same |

These map to `--subtab-strip` / `--subtab-selected` custom properties scoped to `.alv-workspace-page`, so the shared `tabs.css` is still not edited.

**Measured contrast.** Computed values, measured on the rendered sketch:

| Pair | Light | Dark | Requirement |
|---|---|---|---|
| Selected text on selected fill | 13.37 | 8.49 | 4.5 (text) |
| Unselected text on strip | 5.12 | 6.69 | 4.5 (text) |
| Accent line on selected fill | 5.61 | 4.47 | 3 (non-text, the selection indicator) |
| Focus ring on strip / on selected fill | 4.92 / 4.32 | 8.67 / 5.31 | 3 (non-text) |
| Pill number on neutral pill / on surface pill | 12.64 / 16.46 | 9.98 / 13.12 | 4.5 (text) |
| Selected fill against strip | 1.14 | 1.63 | not required (a supporting cue; see OD-B8) |
| Strip against page surface | 1.08 | 1.06 | not required (decorative region) |
| Rule on strip | 1.66 | 1.89 | not required (decorative; R02 OD-B7, now recorded as decorative) |

**Telling the levels apart without colour.** Main tabs are separate boxed shapes with borders. Sub-tabs are segments of one shared strip with no individual borders.

**Selection without colour.** The selected segment differs by:
- its filled box;
- the 3 px bottom line (a shape);
- semibold weight;
- `aria-current="page"` for assistive technology.

**Rule hidden.** The rule-hidden sketches still read correctly. The tinted strip, the segmented shape and the selected segment carry the hierarchy, which confirms the rule is supporting only.

**Focus versus selection.**
- **Outline:** focus is a 2 px `--color-focus-ring` outline inset 4 px inside the tab box. It never overlaps the rule (which is outside the tab, with 4 px of strip padding), the strip edge or a neighbouring wrapped line.
- **Distinct from selection:** selection has no outline, and focus has no fill or bottom line, so a focused unselected tab and the selected tab look different at the same time (390 sketches).

**Wrapping.** The strip is one wrapping flex container. Its background and the left rule belong to the container, so they cover every wrapped line. Each tab is `white-space: nowrap`, so label and pill move together; `200+` is shown on a wrapped strip.

**Kept as before:**
- boxed main tabs;
- All tabs as one boxed level (no strip, no rule);
- labels, order, destinations, `role="tab"` / `aria-selected` / `aria-current`;
- keyboard order and saved layout behaviour;
- the patient header, the Safety strip and N037 counts.

## 3. Counts

The counts are unchanged from R02 section 2:
- **Follow-ups:** open tasks for the current patient, with `200+` only when `more` is reported.
- **Prescriptions:** open drafts for the current patient, requested and shown only with effective ViewPrescriptions **and** ManagePrescriptions. View-only users make no request.

Placement, descriptions and state rules are also unchanged:
- **Placement:** only on destinations, including the single Prescriptions tab.
- **Accessible name:** equal to the label, with the count as a description.
- **States:** a plain label at zero, while loading, after a failure, and without access.
- **Refresh:** after the user's own actions and on patient open, with no polling.
- **Patient switch:** counts are cleared at once and late responses are ignored.
- **Endpoints:** existing endpoints only.

## 4. Verification

### 4.1 Demonstrated by the sketches, not proof of the product

- strip appearance, selected fill and accent line, and the pill in light and dark at 1440 and 390;
- the strip and rule continuing on a wrapped line;
- a focused unselected tab beside the rule and at a wrap boundary, distinct from the selected tab;
- a readable hierarchy with the rule hidden;
- the contrast values above (computed from the sketch's rendered styles, with real tokens).

### 4.2 To be verified in the running app

These replace or extend R02's B-H and B-P checks.

| AC | Observable criterion | Test |
|---|---|---|
| B-H1 | Grouped sub-tab strip: left edge equals the main row's left edge (±1 px); background is `--subtab-strip`; the rule is on the strip's left edge | walkthrough bounding boxes and computed style, 1440 and 390, both themes |
| B-H2 | Wrapped strip at 390: the strip box covers every sub-tab box; the rule's height equals the strip height; no sub-tab sits outside the strip | walkthrough (Visits & Orders with `200+`, and Clinical) |
| B-H3 | Selected segment: `aria-current="page"`, background `--subtab-selected`, a 3 px bottom accent across the full segment width, semibold; no other sub-tab has a fill or accent | unit (class and attribute); walkthrough computed style |
| B-H4 | Focus distinct from selection: Tab onto an unselected sub-tab shows the focus outline, with no fill or accent on it, while the selected tab keeps its fill and accent | walkthrough keyboard, computed style, screenshot in both themes |
| B-H5 | Focus clearance: the outline box of the first sub-tab is right of the rule; the outline of the first tab on a wrapped line stays within the strip and does not overlap the line above | walkthrough bounding boxes at 390 |
| B-H6 | Hierarchy without the rule: with the rule hidden by a test style, the strip and selected-segment checks (B-H1 to B-H3) still hold | walkthrough step with an injected style |
| B-H7 | Contrast in both themes meets the table above (text 4.5; accent and focus 3) | unit contrast test in `styles/patientWorkspaceContrast.test.ts`, extended with the new pairs (existing pattern) |
| B-H8 | All tabs: one boxed level, no strip, no rule, unchanged labels and order | unit (extend `PatientWorkspace.grouping.test.tsx`) |
| B-H9 | Routes, direct links, sub-tab memory, layout preference and keyboard order are unchanged | the existing tests pass unchanged; direct links in both layouts |
| B-P1 to B-P3, B-C1 to B-C7 | As in R02 (pill fit on one line with the label; accessible name and description; count accuracy; access matrix; loading and failure; updates after actions; patient switch with a late response; no totals on groups) | as in R02 |

- **Affected walkthroughs:**
  - `patient-workspace-real-backend`: new steps.
  - `follow-ups-real-backend`, `prescription-workflow-real-backend`, `prescriptions-real-backend`, `billing-*` and `safety`: re-run only; names are unchanged.
- **Chain:** untouched.
- **Final manual E2E steps:** as in R02, plus:
  - the strip and selected segment in light and dark;
  - a focused unselected sub-tab beside the rule and on a wrapped line;
  - actual 200 % browser zoom (carried over).

## 5. Estimate

The total is unchanged at **5.0 days**. The richer strip adds about 0.25 day of CSS and verification (focus clearance, contrast pairs, the rule-hidden step). It is absorbed by the shared-count line, whose contrast-test work now lives with the hierarchy.

| Item | Implementation | Verification | Review | Total |
|---|---|---|---|---|
| Hierarchy (strip, selected segment, focus, wrap, contrast pairs) | 0.5 | 0.75 | 0.25 | **1.5** |
| Shared count work (pill, describedby, patient-keyed guard, refresh context) | 0.75 | 0.25 | 0.25 | **1.25** |
| Follow-ups count | 0.25 | 0.5 | 0.25 | **1.0** |
| Prescriptions count | 0.5 | 0.5 | 0.25 | **1.25** |
| **Total** | | | | **5.0** |

## 6. Remaining design decision

| # | Decision | Recommendation |
|---|---|---|
| OD-B8 | **Strength of the selected fill in the light theme.** Against the strip it measures 1.14:1, a gentle step (dark: 1.63:1). Selection does not depend on it: the accent line (5.61:1), the weight and the segment shape carry it. If a bolder fill is wanted, `color-mix(--color-info 20%, --color-surface)` (about `#d5dfe5`) is the next step. | Keep 14 % as sketched |

R02's OD-B7 is closed by the R03 instruction: the rule is decorative. No other decision is open.

No product or test code, Phase A records, `.colaberry/` or the private archive were touched. Nothing was committed or pushed, and no integrated regression or release work was done.
