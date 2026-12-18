# ALV-N037 — Safety: Alerts and Clearances tabs (U-009) — implementation review request R01

**Status:** implemented and verified on focused checks. **Not committed, not pushed, not marked complete.** `.colaberry/` untouched. N039 on hold.

| | |
|---|---|
| Branch | `feature/alv-n037-safety-tabs` (local only) |
| Base | `origin/main` = `ab6b40fbc123d33baa5d94eefb01450aa347f9ba` |
| Brief | `.alveara/reviews/ALV-N037-BRIEF/REVIEW-REQUEST-R01.md` (unchanged), approval recorded in `.alveara/reviews/ALV-N037-BRIEF/R01.md` |
| Client build verified | `9895da3d33e63f1a` (runner: "PASS client serving at start-up: 11 of 11 files match build 9895da3d33e63f1a") |
| Time spent | 11:55–12:15 CST, about 20 minutes wall-clock on 2026-12-18 for implementation and verification (excluding the brief) |

## Changed paths (working tree, uncommitted)

| Path | Change |
|---|---|
| `src/alveara-client/src/pages/safety/SafetyPanel.tsx` | Active + resolved alerts go into an **Alerts** tab and clearances into a **Clearances** tab, through the existing `PlanSectionTabs` (ALV-N038). The heading, intro, status line, conflict banner and "Not established" stay above and outside the panels. `?tab=clearances` is set with `replace`. Section markup, ids, handlers and wording are unchanged (only re-indented). |
| `src/alveara-client/src/pages/safety/Safety.css` | Tab row layout (no wrap, 44 px targets, horizontal scroll only within the tab row). On Safety only, the status line becomes `position: static` (see F-1). |
| `src/alveara-client/src/Safety.test.tsx` | Existing clearance and read-only tests open the Clearances tab first, keeping every assertion. 8 new tests in "ALV-N037 the Alerts and Clearances tabs". |
| `src/alveara-client/e2e/safety-real-backend.spec.ts` | Existing steps select the right tab before using a clearance control (assertions kept). 5 new steps after TRUST. |
| `.alveara/reviews/ALV-N037-BRIEF/R01.md` | Approval record (new). |
| `.alveara/reviews/ALV-N037/` | This request and `evidence/` (6 synthetic screenshots). |

No API, schema, server, clinical-rule, permission, audit or shared workspace-navigation change.

## Acceptance against the approved decisions

| Decision / condition | Result | Evidence |
|---|---|---|
| OD-1: tabs Alerts and Clearances, Alerts the default; heading "Active alerts and safety information" with allergies and medications in Alerts; strip unchanged; status line, conflict feedback and "Not established" outside the panels | PASS | Unit test 1; walkthrough TABS (status line and "Not established" checked as not inside any `tabpanel`); `n037-01-alerts-default.png` |
| OD-2: "Alerts (3 active)" counts alerts only (2 allergies + 1 medication not counted); "Clearances (2 open)" = Requested + Received; matches the strip; follows actions | PASS | Unit test 2 and 8; walkthrough TABS: 3→2 active after resolving an alert, 2→1 open after resolving the received clearance, strip text matched each time |
| OD-3: "Resolved alerts (n)" collapsed directly below the active section in Alerts; clearance list, history and actions in Clearances | PASS | Unit test 1; walkthrough TABS; chain stage 11 expectation (below) |
| Manual activation (arrows, Home/End move focus; Enter/Space select) | PASS | Unit test 3; walkthrough TABS (ArrowRight, Enter, Home, Space) |
| Both panels mounted; no extra Safety request on switching; open History stays open | PASS | Unit test 7; walkthrough: 0 `GET …/safety` while switching; `<details open>` kept |
| `?tab=clearances` with replace; direct link and refresh keep Clearances; `/safety`, unknown value and "Open safety details" show Alerts; Back leaves Safety | PASS | Unit tests 4–6; walkthrough TABS (history length unchanged; Back from Clearances returns to Clinical notes) |
| Same tab after an action, with the existing focus return and announcement | PASS | Unit test 8; walkthrough TABS (focus inside the selected panel, status line announces) |
| Writer and view-only, including acknowledge | PASS | Walkthrough ACCESS (extended to Clearances) and READ-ONLY: assistant sees both tabs and counts, acknowledges, 0 write controls |
| 8 accessibility combinations (2 tabs × 2 themes × 2 roles) | PASS | 8/8 with 0 critical/serious violations (28 passing rules each) |
| 390 px: no sideways scroll; live keyboard check, focus not obscured | PASS after F-1 | Alerts: 14 forward + 15 backward focus stops; Clearances: 10 + 11; all on screen and uncovered; `n037-390-*-live.png`, `n037-390-*-full.png` |
| Existing Safety unit tests, client checks, Safety + encounter-chart walkthroughs on a rebuilt client | PASS | Client unit suite 236 files / 3067 tests; `tsc -b` clean; oxlint clean on changed files; Safety walkthrough 16/16 (40 s); encounter-chart 2/2 |

## Findings and disclosures

- **F-1 (fixed, local to Safety).** At 390 px the sticky status line covered the focused Alerts panel and actions scrolled under it (walkthrough run 3, before the fix: covered by `p.alv-clinical__status`). Fix: `.alv-safety .alv-clinical__status { position: static; }`, as ALV-N042 did for Prescriptions. It is still the same `role="status"` live region, so announcements are unchanged. Run 4 after the fix: 0 obscured.
- **F-2 (test probe, not product).** The focus probe copied from ALV-N042 used `getBoundingClientRect()`. For "Change it in the clinical record", an inline link that wraps onto two lines, that rectangle starts left of the visible first line, so the probe hit the surrounding paragraph. The probe now checks the link's first line box (`getClientRects()[0]`, falling back to the bounding rectangle). The check is no weaker: it still needs the top edge and centre to be on screen and uncovered.
- **D-1 (brief wording).** Brief AC-5 said focus returns "to that tab's heading". The real, unchanged behaviour is that focus returns to the opener if it still exists, otherwise to the heading, which is now inside the same tab. The tests assert the real rule.
- **D-2 (walkthrough order).** The new walkthrough steps are placed after TRUST, on patient Cy, because TRUST counts every safety audit event in the run's database.
- **D-3 (my own tooling slip, repaired).** One edit through Windows PowerShell 5.1 garbled non-ASCII characters (`·`) in the spec and made run 2 fail. I restored the file byte-for-byte, and the diff shows no unintended changes. Product code was not affected.
- **D-4 (pre-existing, not changed).** ACCESS asserts the absence of a `link` named "Safety" for roles without access, but the workspace renders it as a `tab`, so that assertion cannot fail. I left it unchanged as out of scope and am logging it for an unassigned-findings entry if you want one.
- Vitest from Git Bash intermittently fails with "failed to find the runner". All Vitest runs were done from PowerShell.

## Impact outside this story

- **Chain stage 5** (lines 91–93, 168): opens `/safety` and expects Penicillin, Lisinopril and Anticoagulant on the default view. These are on Alerts, the default, so no change is expected.
- **Chain stage 11** (lines 251–252): clicks "Resolved alerts (n)", which is in default Alerts, so no change is expected. **Not run:** the chain stays for the final candidate.
- **Stage 13:** API only, not affected.
- **Final manual E2E wording:** step 4.06 should read "add an alert on **Alerts**; open **Clearances** and request a clearance". Add: the tab counts match the strip and follow actions; refresh on Clearances keeps it; Back leaves Safety; "Open safety details" shows Alerts; the 390 px check on both tabs.

## Not done (by order)

No commit, push, PR, PROGRESS.md entry, `.colaberry/` change or completion mark. No chain or integrated regression. N039 not started.

## Private evidence

Raw logs and full run output are under private evidence `ALV-N037-EV-IMPL`, listed in `MANIFEST.sha256` (62 files; manifest SHA-256 `5e8d8c51110143b99e3fc7e8a6d81cd7125e6127c4921ddb8d730436a615d8ef`). Runs: safety-run3 (before F-1, failing 390 px), safety-run4 (16/16), encounter-chart-run1 (2/2), vitest-full (3067/3067). Runs 1–2 are kept as the record of the locator and encoding diagnosis.
