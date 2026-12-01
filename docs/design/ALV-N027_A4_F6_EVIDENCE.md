# ALV-N027 Amendment A4 R03, slice F6 (own pages): evidence and inventory map

Session CC-20261123-q4vn. F6 rows: 60, 82, 12 (A4 R03 §3), approved by the owner on 2026-11-30 in the order 60 -> 82 -> 12 -> evidence. Each implementation commit was built and tested before the next row began. This file is the F6 evidence of A4 R03 §5.5: the inventory map, the run routes with their durations, the browser-spec results, and the deep-link and refresh checks. It is the input to F7, which maps every row of the whole inventory to its final state.

## 1. Inventory map

| Row | What | Final state | Commit |
|---|---|---|---|
| 60 | Form template editor | **Converted:** own page `/admin/form-templates/new` and `/admin/form-templates/:templateId`, under the list's `ManageFormTemplates` guard | 06a9932 (its mocked dialog step corrected in 37d06ae) |
| 82 | Restore wizard | **Converted:** own page `/admin/backup/restore?backupId={id}` or `?archiveRef={ref}`, under `ViewBackupStatus` and `ManageBackups` | 9948940 |
| 12 | Patient details | **Converted:** read-only Details view at the workspace index; own edit page `/patients/:patientId/details/edit` under `EditPatients` inside `ViewPatientRecords` | 37d06ae |
| 14, 15 | Guarantor; household member | **Unchanged in F6:** stay in their own "Household & guarantor" tab (F2 side panels), by the owner-approved correction of A4 R03 §1.4 (§2 below) | (F2) |
| 21 | Patient file and exports | **Unchanged (not a form):** stays on the read-only Details view | - |

No F6 row is deferred or blocked.

## 2. Owner decisions and corrections recorded in F6

- **A4 R03 §1.4 corrected (owner, 2026-11-30, row 12 Q2 (a)).** §1.4 placed the household and guarantor sections (rows 14, 15) on the Details view. They stay in their own workspace tab, the **authoritative presentation**, and are not duplicated on Details. This is an approved correction of §1.4, not an implementation deviation.
- **Patient status (owner, row 12 Q1 (a)).** Inactivate / Reactivate stays on the read-only Details view with its existing permission checks and behaviour.
- **Restore address (owner, row 82 Q1).** Exactly one parameter, built with URLSearchParams; a server-issued backup id or an archive ref from the archive list, never a path or a secret.
- **Focus on return (owner, row 60 Q2; row 82; row 12).** The saved or cancelled row or opener, or the page heading after a direct deep link or when the target is gone; post-render pending focus, no timers.
- **Server changes, each independently reviewed:**
  - Addendum 01 (`ALV-N027_A4_F6_ADDENDUM_01_BACKUP_SOURCE_ENDPOINT.md`, approved after two rounds): `GET /api/backup/backups/{id:guid}`, `ManageBackups`, minimal `BackupSourceDto`, `404 backup_not_found`, `no-store`.
  - Addendum 02 (`ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md`; R01 changes, R02 approved and then closed by its stop condition, R03 changes, R04 approved): the client page is served by a post-routing middleware only for an unmatched GET/HEAD outside `/api` that is not file-like; API answers no longer depend on a client build.

## 3. Run routes and durations

Real-backend walkthroughs run through `scripts/Invoke-RealBackendWalkthrough.ps1 -SkipBuild` (one config at a time); expected durations from the measured history (about 1 minute each), all within the 5-minute rule unless stated.

| Row | Run | Expected | Actual | Result |
|---|---|---|---|---|
| 60 | forms walkthrough, baseline at 0970ede | ~1 min | 55 s | 11/11 |
| 60 | forms walkthrough, after (final) | ~1 min | 58 s | 12/12 |
| 82 | auth walkthrough, baseline at 06a9932 | ~1 min | 58 s | 14/14 |
| 82 | `BackupApiTests` (owner-approved) | 3-6 min (unmeasured) | 103 s | 14/15 (U-075 found; kept) |
| 82 | Addendum 02 Rev 2 focused backend (owner-approved) | 5-8 min | 340 s | 33/35 (mechanism failed; kept) |
| 82 | Addendum 02 Rev 4 focused backend (owner-approved) | 6-9 min | 400 s | **51/51**, no residue |
| 82 | auth walkthrough, after (final) | ~1 min | 61 s | 15/15 |
| 12 | workspace walkthrough, baseline at 9948940 | ~1 min | 74 s | 15/15 |
| 12 | patients walkthrough, baseline after U-076 (620478a) | ~1 min | 33 s | 7/7 |
| 12 | workspace walkthrough, after (final) | ~1 min | 76 s | 16/16 |
| 12 | patients walkthrough, after | ~1 min | 42 s | 7/7 |
| 12 | auth walkthrough, after the dialog-step fix | ~1 min | 68 s | 15/15 |

Full client unit runs (about 220-225 s each) and the full mocked Playwright suite (about 25-50 s) ran at the end of every row; their results are in §5.

## 4. Browser proof

- **Mocked F6 spec** (`e2e/form-presentation-F6.spec.ts`, desktop and tablet): 10 tests, 20 runs, covering rows 60, 82 and 12 (open, save, Cancel and the leave question, focus return, deep link and refresh, 375 px with no horizontal scroll). Final: **20/20 in five consecutive runs**.
- **Real-backend scenarios** (each added on the unchanged product first, with hard business checks and soft A4 checks):
  - row 60 TEMPLATE PAGE (forms walkthrough): every soft check true after the conversion;
  - row 82 RESTORE PAGE (auth walkthrough): own URL, refresh, Cancel focus for both sources, the source endpoint, five invalid sources, 375 px - all true;
  - row 12 DETAILS PAGE (workspace walkthrough): read-only view, own URL, Details tab current, one save with the same fields, path and query clean after Save, heading and Edit details focus, deep link and refresh, declined leave, dentist denied with no update, 375 px - all true.

## 5. Suite results at each row's end (reported exactly)

| Row | Full client units | Known failures | Mocked Playwright |
|---|---|---|---|
| 60 | 2573/2575 | U-054 (1), U-072 (1) | 179 passed, 33 skipped |
| 82 | 2587/2589 | U-054 (1), U-072 (1) | 185 passed, 33 skipped |
| 12 | 2595/2596 | U-054 (1) | 191 passed, 33 skipped |

None of these is a green suite; every failure is a known, disclosed finding.

## 6. Deep-link and refresh checks (A4 R03 §5.5)

| Route | Through its opener | Direct deep link | Refresh |
|---|---|---|---|
| `/admin/form-templates/new` | proven (walkthrough, unit, mocked) | proven (unit, mocked) | - (a new template has nothing to reload) |
| `/admin/form-templates/:templateId` | proven | proven | proven |
| `/admin/backup/restore?backupId=…` | proven | proven | proven |
| `/admin/backup/restore?archiveRef=…` | proven | proven | proven |
| `/patients/:patientId/details/edit` | proven | proven | proven |

## 7. Findings during F6

| Finding | Status |
|---|---|
| U-073 calendar wrong-page navigation (F5) | unassigned; did not recur in F6 runs |
| U-074 intermittent practice-configuration save in the auth walkthrough | unassigned; not reproduced (3-run diagnostic) |
| U-075 unmatched `/api` GET answered with the client page when a build exists | **closed** by Addendum 02 Rev 4 (51/51) |
| U-076 stale patient-registration walkthrough (three out-of-date steps) | **fixed** test-only, 620478a |
| U-077 intermittent `AppShell.menuGroups` test under full-suite load | unassigned |
| Leave-question deadlock in dialog test steps (row 60 mocked test, row 12 scenario) | **diagnosed from a trace and fixed** in 37d06ae; the product's guard behaved correctly throughout. The row 60 test's earlier "await the dialog, then answer" correction (06a9932) still had the deadlock and is superseded. |

## 8. Disclosures

- Several runs were my own scenario or test mistakes, each kept as evidence and corrected before or after the conversion as recorded in PROGRESS (for example the template category value, the archive button's accessible name, the "Plano" city value, the MRN type comparison).
- Two statements of mine were corrected during F6: the backup test count (15, not 18) and the claim that the row 82 scenario had a leave-question step (it has none).
- An `AlveraTest_` database left by a run on 2026-11-16 remains on the local server, untouched; dropping it needs the owner's say-so.
- `e2e/auth-real-backend.spec.ts` (716 lines) is over the 500-line ceiling of CLAUDE.md; it was already over before F6, and a split is a separate change.
