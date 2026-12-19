# ALV-N039 review addendum R02: owner decisions after the Phase A implementation review

- Date: 2026-12-19
- Source: the owner's message of 2026-12-19 ("You have my Go to make the agreed ALV-N039 Phase A review fixes ..."), recorded by the implementation agent.
- Applies to: brief `.alveara/reviews/ALV-N039-BRIEF/REVIEW-REQUEST-R01.md` (SHA-256 `260c7756...309d3645c`, unchanged), its approval record `R01.md` (unchanged), and implementation review request `.alveara/reviews/ALV-N039/REVIEW-REQUEST-R01.md` (unchanged).
- Base: `080b846c7b585ac1e49a1ea4247d9068fa8537bf`; branch `feature/alv-n039-workspace-layout`.
- **Precedence:** where the decisions below differ from R01, they win. Everything in R01 not named here stands.

## What R02 supersedes

| R01 decision | Superseded by |
|---|---|
| OD-4: the expand/collapse-all toggle sits first in the menu, **in its own row above Dashboard and Patients** | **R02-1**: on the Dashboard row, Dashboard left and the toggle right; no separate row |
| OD-4: a collapsed current group shows a visible **"Current page"** text marker | **R02-1**: a compact, fixed-width **location marker icon** at the heading's trailing edge, described as "Contains current page" |
| OD-4: group preferences stay **per account and per browser** (remembered); navigation and reload open the current group | **R02-2**: the state is **temporary**; navigation and reload close every group except the destination's; nothing is stored |
| Phase A behaviour (not an R01 decision): after Save, focus goes to the visually hidden "Details" heading | **R02-3**: focus goes to the visible **Edit details** button; fallback the active layout's **Details** tab |

## Decisions

### R02-1: toggle on the Dashboard row; location marker

- Dashboard left, the icon-only expand/collapse button right, on the same row, on desktop and in the phone menu. The link and the button stay separate keyboard controls.
- Any group open: the button offers **Collapse all groups**; all closed: **Expand all groups**. The accessible label and tooltip follow the next action. Dashboard and Patients stay visible; focus stays on the toggle after activation.
- The "Current page" pill is replaced by a compact, fixed-width location marker icon at the trailing edge of a collapsed group heading that holds the current page, with the accessible description "Contains current page". Distinguishable without colour (shape). It must not make a heading wrap where it would otherwise fit. `aria-current` on the page link inside an open group is kept.

### R02-2: temporary sidebar expansion state

- On page navigation or reload: every group closes and only the destination's group opens. A standalone destination (Dashboard, Patients) starts with every group closed.
- Manual and bulk toggles apply while the user stays on the page. A Save that navigates follows the destination rule; a Save that stays on the page leaves the menu as it is.
- No sidebar expansion preference is read or saved. Other preferences, including the server-held Grouped / All tabs workspace preference, are unchanged. Permission filtering and the narrow-menu navigation behaviour are kept.

### R02-3: focus after saving Details

- After a successful **Edit details** save, focus returns to the visible **Edit details** button; if it is not available, to the **Details** tab of the active workspace layout.
- The "Patient details saved" announcement, the Details section's accessible name and the visually hidden Details heading are kept. The save-focus tests prove the new target and the fallback.

### R02-4: verification and the History overflow

- Focused verification only (listed in the owner's message, section 4). Real 200 % browser zoom where the environment allows; otherwise report the limit and label a narrow-viewport capture a reflow check.
- Recheck the 390 px Record history overflow with the long synthetic email against the pre-N039 build with the same data; fix it within Phase A only if it is an N039 regression.

### R02-5: scope

- Phase B and the Patient Summary stay deferred.
- **New Phase B design item (record only, not implemented): main-tab versus sub-tab visual hierarchy** in the Grouped layout.
- No badges, no balance changes, `.colaberry/` untouched; no closure, commit, push, PR, integrated regression or release work.
