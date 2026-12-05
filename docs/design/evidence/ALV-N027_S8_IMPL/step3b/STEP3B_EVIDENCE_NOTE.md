# ALV-N027 slice 8 step 3b: evidence note

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-05.
- **Plan:** `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 3, step 3 sub-step 3b (availability, blocked time, overlap notice, scheduling preview, patient appointments tab).
- **Reviews (committed byte-unchanged in `.alveara/reviews/ALV-N027/`):** step 3a commit review R07 (`S8-STEP3A-COMMIT-R07.md`, `f3c76ba6…`), 3b code review R01 (`S8-STEP3B-CODE-R01.md`, `375adf36…`), 3b results review R02 (`S8-STEP3B-RESULTS-R02.md`, `b52761a7…`).
- **Hashes:** committed-blob SHA-256 is primary.
- **Scope of this evidence:** focused 3b runs only. **The full client suite has not run for 3b.**

## Converted display sites (display only; ISO data, URLs, comparisons and inputs unchanged)

| # | Site | Was | Now |
|---|---|---|---|
| 1 | `AvailabilityTab.tsx:414` blocked time start cell | `startLocal.replace("T", " ")` | `localWhen(startLocal)` |
| 2 | `AvailabilityTab.tsx:415` blocked time end cell | `endLocal.replace("T", " ")` | `localWhen(endLocal)` |
| 3 | `AvailabilityTab.tsx:419` Remove button's accessible name | "Remove blocked time starting {ISO}" | "…starting {localWhen(startLocal)}" |
| 4 | `BlockOverlapNotice.tsx:37` overlap row "When" | local `time()` (removed) | `localWhen(startLocal)` + the end time |
| 5 | `SchedulingPreviewTab.tsx:20-24` `blockText` (preview block lines) | ISO start/end days | `formatDateOnly(sd)`, `formatDateOnly(ed)` (`sd`/`ed` stay ISO for the same-day comparison) |
| 6 | **`SchedulingPreviewTab.tsx:92` the preview range sentence (inventory gap 3)** | "…14 days, {from} to {to}" raw ISO | both dates through `formatDateOnly` |
| 7 | `PatientAppointmentsTab.tsx:60` When link text (gap 2 capture) | `startLocal.replace("T", " ")` | `localWhen(startLocal)`; the `/calendar?day=` href keeps the ISO day |

New display helper: `services/schedulingApi.ts` `localWhen(local)` = the date in the practice format + " " + the time ("01/14/2030 12:00").

`useDateFormat()` added to `AvailabilityTab`, `BlockOverlapNotice`, `SchedulingPreviewTab`, `ProviderBlocks`, `PatientAppointmentsTab` (126 rendering components, 0 findings).

## Inventory gap 3 (group C; not in proposal Appendix A)

`SchedulingPreviewTab.tsx:92` - "Blocked time is shown for 14 days, {from} to {to}" showed both dates raw. Appendix A listed only that file's lines 20-21. Found while preparing 3b; accepted as a valid gap by 3b code review R01. Like gaps 1 and 2 (step 3a), it displays plain day variables.

## Assertion changes (same element and date, ISO -> MDY; each tied to its site)

- `ConfigurationHubPage.test.tsx`: the preview block lines (site 5; dates relative to today, through `formatDateOnly`); the range sentence (site 6); the availability row `/01\/14\/2030 12:00/` (site 1); **new: the Remove button's exact name "Remove blocked time starting 01/14/2030 12:00" (site 3, code review R01)**; the overlap row `/01\/14\/2030 09:00–10:00 …/` (site 4).
- `PatientWorkspace.grouping.test.tsx` (site 7): link text "01/14/2030 09:00"; the ISO href check unchanged; title and comment now describe the formatted display (code review R01).
- Unchanged as data: the request URL `?from=…&to=…`, the POST body `"2030-01-14T12:00"`.

## Runs (00:19:16-00:20:06; all passed on the first run)

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| S3b-0-typecheck | `S3b-0-typecheck.txt` | exit 0 | 11 s | `6c89fb4b8ff8f75dbeacc9d3fdc471d4db0ffa511e8cf2166db2d994287a51d1` |
| S3b-1-guard | `S3b-1-guard.txt` | 10/10 | 8 s | `f89de69fedc740fa82f1d8ac53fb453d16781184489a0beb2c42e8595950f09a` |
| (list) | `S3b-1-hook-renderers.txt` | 126 components, 61 formatting functions, 0 findings | - | `c07754576b371e4f3d51a0e93d41bea64f5e937ef78fa94d6c066b712a5ed056` |
| S3b-K4 | `S3b-K4.txt` | 39/39 | 20 s | `ceda26808f06b6eb06aae3b7941152a9ce6f3802e903b09eca07ff6f2ce7ab6d` |
| S3b-G2 | `S3b-G2.txt` | 7/7 | 10 s | `1475557ddbd802e276fd0aa990d130171059ee08ec6577b85731e6b59b07792b` |

K4 = `ConfigurationHubPage.test.tsx`; G2 = `PatientWorkspace.grouping.test.tsx`.

## Carried forward

- Step 3c: `ScheduleView.tsx:59` (report day rows and "show the records: …" labels).
- U-094 stays open (no API or prose-parsing change in slice 8).
