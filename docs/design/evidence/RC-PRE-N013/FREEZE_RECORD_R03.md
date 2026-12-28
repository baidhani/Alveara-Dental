# RC-PRE-N013 freeze record, revision 03

**The candidate is the commit that adds this file.** A commit can't contain its own SHA, so the candidate is read from `HEAD` and reported outside the commit. Its parent is the R02 candidate **`26731ef70ee53db5a86dbc59657ac4830ac8738f`**, which descends through R01 `e42ed532` from the reviewed product baseline `8361b154b5b1ee1fe8830821619e2f7193ce0487` (FR-1 holds). Branch: `rc/pre-n013-freeze-r03` (local only). R02 (`rc/pre-n013-freeze-r02`, `26731ef7`), its passed Window 1 run and its failed Window 2 run are kept unchanged.

## Authority

The owner's order of 2026-12-21 authorizes this local replacement freeze and its clean-candidate preflight. It covers the reviewed test fixes, title-only expectations, a narrow environment-pin update and these records. **Neither official window is authorized by it**; Window 1 needs a separate Go. `FREEZE_RECORD_R01.md` and `FREEZE_RECORD_R02.md` stay in force for everything this record doesn't change.

## Why a replacement

The official Window 2 on R02 (run `20261221-125508-w2-d5b9499c`) failed at step M. Its diagnosis and the diagnostic runs that followed found tests made stale by product changes merged after R26: ALV-N037 (Safety sub-tabs), ALV-N038 (the treatment-plan "Patient copy" button) and ALV-N039 (patient-details focus after Save, closed menu groups, count pills on workspace tabs). The app behaved as approved in every case, so every fix is test-only. Details are in `WINDOW2_ATTEMPT1_FOLLOWUP1_R01.md`, follow-ups 1 to 4 (kept outside the candidate).

## Change against R02 (13 paths)

| Path | Change |
|---|---|
| `src/alveara-client/e2e/form-presentation-F6.spec.ts` | After Save, focus is expected on **Edit details** (ALV-N039 addendum R02), no longer on the Details heading. Title, assertion and header comment updated; the URL, notice, single-PUT and saved-field checks are unchanged. |
| `src/alveara-client/e2e/shell.spec.ts` | Pointer test: opens the Administration group (`openMenuGroupOf`) before clicking Component Showcase. Keyboard test: reaches Menu (at tablet width), Administration and Component Showcase by Tab and opens each with Enter, with focus checked at each step; no mouse clicks, scripted focus or direct navigation. Titles unchanged. |
| `src/alveara-client/chain/stage-01.spec.ts` | S01.0030 opens the Administration group (`openShellMenuIfFolded`, `openMenuGroupOf`) before asserting the Security administration link. |
| `src/alveara-client/chain/stage-05.spec.ts` | S05.0140: Alerts sub-tab selected with "Add an alert"; Clearances selected through the UI, then "Request a clearance"; the Billing absence check now looks for the workspace **tab** "Billing" (exact). Medication-provenance checks unchanged. |
| `src/alveara-client/chain/stage-07.spec.ts` | S07.0160: the exact "Patient copy" button (renamed by ALV-N038 `b18cf2d1`); every other assertion and the timeout unchanged. |
| `src/alveara-client/chain/stage-13.spec.ts` | Shared `tabsShown` (S13.0040, S13.0130): the exact tab count and each tab's exact accessible name, in order (`expectTabNames`), instead of raw text that includes the ALV-N039 count pill. The single-destination rule, the role matrix and the permission-denial checks are unchanged. |
| `docs/design/evidence/RC-PRE-N013/expectations/M.json` | 2 test titles replaced (the F6 Save-focus test, desktop and tablet); `note` records the freeze. 262 tests, 219 passed + 43 skipped, unchanged. |
| `docs/design/evidence/RC-PRE-N013/expectations/F-firefox.json` | 1 title replaced; `note` records the freeze. 131 tests (126 + 5 skipped), unchanged. |
| `docs/design/evidence/RC-PRE-N013/expectations/F-msedge.json` | 1 title replaced; `note`. 131 tests (129 + 2), unchanged. |
| `docs/design/evidence/RC-PRE-N013/expectations/F-chrome.json` | 1 title replaced; `note`. 131 tests (129 + 2), unchanged. |
| `docs/design/evidence/RC-PRE-N013/expectations/environment.json` | `allowedChangedPrefixes` gains exactly the four full chain spec paths above. `approvedImplementation` stays `8361b154`, and every other pin and allowlist entry is unchanged. There is no directory-wide entry and no product exception, and the checker is unchanged. The guard still rejects any other chain file. |
| `docs/design/evidence/RC-PRE-N013/FREEZE_RECORD_R03.md` | this record |
| `PROGRESS.md` | entry |

The reviewed diffs are byte-identical to those approved: e2e specs SHA-256 prefix `9d221f6d52559875`, stage-01 `428ce875d501fdb8`, stages 05/07/13 `b87ad4a621cd7874`.

Product code, migrations, product SQL, the plan, the caps, the chain manifest (`79963a7b…`), `X.json`, the other expectations and the R26 records are unchanged. The plan uses `{CANDIDATE}`, embeds no SHA, and names expectations by path only, so it is kept: **`stage2-plan.json` sha256 `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685`**.

## Diagnostic evidence behind this freeze (not certification)

All on the diagnostic tree (R02 plus these test edits, uncommitted):

| Step | Diagnostic result |
|---|---|
| M | PASS against the title-only M expectation: 262 tests, 219 passed + 43 skipped |
| V-1, V-2; F-firefox, F-msedge, F-chrome | PASS |
| 24 browser-variant and 63 W walkthroughs | 87/87 PASS |
| G migration rehearsal | PASS |
| X accumulated chain (`-RequireNoBlocking`) | **209 passed, 0 failed, 0 tracked exceptions, 0 blocked**; manifest check clean; SCAN-14E and TIMING-14F PASS on complete evidence; stages 8 (5/5) and 13 (19/19) complete |

**The Stage 2 evaluator refused to certify X**, correctly, because the chain host recorded the uncommitted tree (`26731ef7…+uncommitted-changes`), which is not a candidate. That diagnostic result is the reason to freeze, not a substitute for it. R03 needs its own official Window 1 and Window 2 on its own SHA. R02's Window 1 pass is evidence for R02 only.

## Required before Window 1

- Byte-exact checkout of this candidate, verified by a filename-safe sweep.
- `npm ci` from the committed lockfile; Debug API, ChainHost and test builds before R-2.
- The clean-candidate preflight: environment gate 30/30 against these pins; plan, coverage and chain-manifest checks; a fresh backend listing equal to the 7,665-case inventory and the seven-batch partition; Playwright listings for M, the three browser variants and the walkthroughs, reconciled with the expectations; Window 1 dry run; leak baseline.
