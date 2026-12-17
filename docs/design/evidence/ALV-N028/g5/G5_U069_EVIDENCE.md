# ALV-N028 preflight G5 - U-069 (duplicate React keys for working-hour bands in the week view)

Session CC-20261123-q4vn, 2026-12-11. Decision OD-5.

## Cause
In the week view (and the all-providers columns), `CalendarGrid.shownWindows(day)` concatenated every shown provider's windows for the day. Two
providers working the same hours produced two identical bands, both keyed `08:00-17:00`, so React warned about duplicate keys (about 15 times per
calendar walkthrough). The two bands were drawn in exactly the same place.

## Change
`shownWindows` keeps one band per distinct `start-end` window for the day. The shaded area is unchanged (identical bands overlapped exactly), and
different windows on the same day are still drawn separately. The per-provider day-view columns are unchanged (`windowsFor`).

## Tests
- New `src/pages/calendar/CalendarGrid.weekBands.test.tsx`:
  - three providers with the same hours: one band per weekday, no "same key" console error;
  - different windows on one day stay two bands.
- `src/Calendar.test.tsx` "the week view > shades the hours nobody shown works ...": the assertion `toHaveLength(2) // both providers' 08:00-17:00`
  pinned the duplicate. It now asserts exactly `["08:00-17:00"]`, with a comment giving the reason. This is a diagnosed test correction, not a loosening:
  the assertion is now exact, on the window's text.
- Calendar group (`src/Calendar.test.tsx` + `src/pages/calendar`): 85/85; `tsc -p tsconfig.app.json --noEmit` clean.
- Negative control (de-duplication disabled): both new tests fail; restored (`grep` shows no residue).

## Real-backend calendar walkthrough (playwright.calendar.config.ts)
13 passed in 33 s (76 s wall, including the build and start). The log relays the browser console; it has 0 "same key" lines (the original finding
counted about 15). The runner wrote no output folder (it writes one only on failure); this summary is the record.

## Other observation (not U-069)
After the PATIENT OVERLAP + WEEK VIEW test, the log shows 3 `[console.warn] A dashboard widget could not be loaded TypeError`. This is a pre-existing
warning (present since the dashboard landed in e425a6d; also in the ALV-N027 BR7 and S7 final logs) and was never logged as a finding. Recorded as
U-115, unassigned.
