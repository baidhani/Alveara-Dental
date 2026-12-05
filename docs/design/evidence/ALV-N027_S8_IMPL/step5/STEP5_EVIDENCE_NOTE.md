# ALV-N027 slice 8 step 5: evidence note (walkthrough display assertions)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:** implementation plan revision 4, step 5; reviews R12 (start step 5), R13 (walkthrough code and run set), R14 (auth failure), R15 (results accepted for evidence preparation).
- **Scope:** test-only. Nine walkthrough specs change their display assertions to the default practice date format (MDY). No product code changes.

## Inventory

- **Method:** the plan gave a count ("up to 13 specs") but no list, so the inventory was rebuilt from the specs.
  - ISO text appears in 51 specs. Most of it is input values, request data, injected clocks, `data-day` attributes, seed rows, or checks on API or database values; all of these stay ISO.
  - Every candidate display assertion was traced to its product site, and each site was confirmed to format through the slice 8 formatter.
  - The search also caught two non-ISO assertions the plan's count missed: the follow-up time, and the lab-case dates that used the browser locale.
- **Gap found late:** the first search for dates built from variables only looked at names like `day`, `date` and `dob`. It missed `inside` and `outside` in the auth walkthrough, which the auth run then exposed (below). A wider read-only search, run before the fix under R14, matched any template or `RegExp` built from any variable inside a check. It found no other gap: `notifications:99`'s `to` is a person's name, and `reports:212` is the CSV file name, which stays ISO.

| Spec | Lines | Product site | Change |
|---|---|---|---|
| `calendar` | 167, 259, 260, 297, 389, 390, 437 | `dayLabel`; `AppointmentPanel`/`AppointmentHistory` `when`; "Week of"; booking dialog | ISO to MDY, same text otherwise |
| `patient-registration` | 133 | `PatientRegistrationPage` "born …" | `03/09/1985` |
| `patient-workspace` | 212 | `PatientHeader` "DOB …" | `01/01/1980` |
| `practice-time-zones` | 97 (plus comment 11, evidence 109) | `FollowUpItem` `formatWhen` | `01/14/2030, 9:30:00 AM` |
| `reports` | 199, 288 | schedule drill label; `BaselineSection` | MDY |
| `schedule` | 174 | `SchedulePage` "Appointment booked" | MDY |
| `visit-board` | 504 | `VisitCardView` "Carried over from …" | regex `\d{2}/\d{2}/\d{4}` |
| `auth` | 716 (helper), 726, 736, 738 (725, 735, 737 before the helper line was added) | `AvailabilityTab` blocked-time cell (`localWhen`); `SchedulingPreviewTab` preview line | `mdy()` of the computed day; R14: the full Training line is checked absent |
| `external-cases` | 348–349 | `ExternalCaseDetailPage` "Went out" (`formatDay`) | browser locale to MDY |

**Left unchanged on purpose:**
- the schedule CSV file name and its "Downloaded …" message (built from the ISO inputs);
- the safety "Source" text (typed by the user);
- the safety "Supporting document … (2026-10-01)" (a server-built string; open finding U-095);
- the restore-drill label (already in print form);
- the mocked specs (ISO appears only as fixture data).

## Limits of two assertions (R13)

- **practice-time-zones:97** checks an **expected substring**, `01/14/2030, 9:30:00 AM`, in the follow-up item's text. It does not assert the item's whole text. The old `1/14/2030, …` would still have matched as a substring of the new text; the expected value was made exact so that it names the new format.
- **visit-board:504** is a **date-shape check**: `Carried over from \d{2}/\d{2}/\d{4} and still open.` It proves the MDY shape. It does not assert which day was carried over.

## Runs (full outputs in this folder)

This folder holds 12 files: 10 walkthrough logs (nine walkthroughs, with the failed auth attempt kept apart from its passing rerun), `S5-0-walkthrough-diff.txt` and this note. Each walkthrough ran alone through `scripts/Invoke-RealBackendWalkthrough.ps1` on its own fresh database. The first run built the chain host; the rest used `-SkipBuild`. Residue was checked before and after each run (agent-reported, and also written into each output file).

| File | Walkthrough | Result | Time |
|---|---|---|---|
| `S5-1-calendar.txt` | calendar (build) | 13/13 | 82 s |
| `S5-2-schedule.txt` | schedule | 10/10 | 49 s |
| `S5-3-reports.txt` | reports | 8/8 (F-157: 39 permissions calls, none over 1,000 ms; no rerun needed, R15) | 45 s |
| `S5-4-visit-board.txt` | visit-board, `-InjectedClockUtc 2030-01-14T13:30:00Z` | 18/18 | 95 s |
| `S5-5-patient-registration.txt` | patients | 7/7 | 42 s |
| `S5-6-patient-workspace.txt` | workspace | 16/16 | 78 s |
| `S5-7-practice-time-zones.txt` | practice-time | 2/2 | 36 s |
| `S5-8-external-cases.txt` | external-cases | 10/10 | 79 s |
| `S5-9-failed-auth.txt` | auth, first attempt | **15/16, stopped**: the preview check (line 735 then) still expected the ISO day | 67 s |
| `S5-9r-auth-rerun.txt` | auth, after the R14 fix | 16/16 (`previewShowsBlock`, `previewOmitsLater`, `previewOmitsReason` all true) | 67 s |

- **Final successful attempts:** 100/100 across the nine walkthroughs. The original auth 15/16 stays on record.
- **Every run:** residue `1 0 0` before and after; no run over 5 minutes; U-072 did not recur; no traces or API logs were captured.

## Disclosures

- **Renamed failed-auth log:** the first auth output was renamed from `S5-9-auth.txt` to `S5-9-failed-auth.txt` so the rerun could take its own name. Its content is unchanged.
- **The saved diff predates the auth fix:** `S5-0-walkthrough-diff.txt` was made for review R13, before the R14 auth fix (the shared `mdy()` helper, line 725 using it, and lines 735 and 737). The committed tree is the record.
- **Walkthrough artifacts are not in this commit:** screenshots and JSON were written to `Test-Data/Temp/walkthrough-output/s8-step5-*` (6.4 MB, untracked). They are kept, not deleted, by owner decision R16; the final verification manifest will say how they are retained or archived.
- **Evidence scan:** the outputs carry no secrets and no patient data. The only matches are test titles that mention "password".

## Committed-blob hashes (primary)

SHA-256 of each spec's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified against the commit afterwards.

| Spec | Committed-blob SHA-256 |
|---|---|
| `src/alveara-client/e2e/auth-real-backend.spec.ts` | `e29925e41ffeb8a6f52c3e3907bad8bba0320b08509e52ea6d0aa092758a5e83` |
| `src/alveara-client/e2e/calendar-real-backend.spec.ts` | `c2abb92a5c66eb8f982f567fbf00cc63cb83977f5ce8a58c82e989eabf2e38a7` |
| `src/alveara-client/e2e/external-cases-real-backend.spec.ts` | `c53b883ec5e41e336298519e87343013d398e3dd89f395fa7b0c7fe19c130733` |
| `src/alveara-client/e2e/patient-registration-real-backend.spec.ts` | `1ed192122c5de2eda5ebeddb14831bfe8881433a124732c6399066d853f0ddeb` |
| `src/alveara-client/e2e/patient-workspace-real-backend.spec.ts` | `6b4c4382f7657aac0b590148c3d2aa2bca5ddf50e1bbb02b185b2aa0f236a0f0` |
| `src/alveara-client/e2e/practice-time-zones-real-backend.spec.ts` | `9d163c5f32db3324fabc2992b43d342c7959ebc690cd132a3daef7740cb75edb` |
| `src/alveara-client/e2e/reports-real-backend.spec.ts` | `89812d75336c0f5c75be71270ae93195ed796b1a9ba6575853926b26c2d2ed28` |
| `src/alveara-client/e2e/schedule-real-backend.spec.ts` | `c659bac45d7b8d3448df2e08147304e98a65421c67bb363214dc5861801f3a6c` |
| `src/alveara-client/e2e/visit-board-real-backend.spec.ts` | `ee7ed6675947e1af972830225e1e3027e36065691c76cd72e1bd31a36510419a` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-STEP4B-COMMIT-R12 (`b83f4c74…12a7`), S8-STEP5-WALKTHROUGH-CODE-R13 (`d43f115a…ba2a`), S8-STEP5-AUTH-FAILURE-R14 (`d46e1a71…ad36`), S8-STEP5-RESULTS-R15 (`d66506e1…219c`), S8-STEP5-COMMIT-R16 (`a082ccee…46cd`).

## Not done (not approved)

The frozen final verification manifest and the campaign; push; checkpoint.
