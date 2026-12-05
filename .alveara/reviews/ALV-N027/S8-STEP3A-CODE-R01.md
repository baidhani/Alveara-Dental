# ALV-N027 slice 8 Step 3a code — review R01

- Date: 2026-12-04
- Tree reviewed: local `main` at `016ee81`, uncommitted Step 3a code and tests
- Review-record hash correction: Step 2 commit review R05 is `0a0a4680e5b1174770f3c3ff1bfe43cfbeb388ba3f2139332fdc72c5f9edda34`. The prior chat reply omitted `43c`; the review file itself is unchanged.
- Decision: **CHANGES REQUIRED before the Step 3a run set. No run or commit is approved by this review.**

The date-only display conversions are tied to the listed group C sites, and the type check is reported clean. ISO values used as state, URLs, inputs and comparisons remain in their data form. The four newly detected components have `useDateFormat()`. The proposed focused run set is proportionate, but one converted date is stored as formatted text.

## Blocking finding

`CalendarPage.tsx` sets `announcement` to a completed string in the booking callback, including `formatDateOnly(dateOf(a.startLocal))`, then renders that stored string in the status region. A later identity refresh changes the date-format store and rerenders `CalendarPage`, but the announcement string retains the format used at booking time. The Step 2 hook check sees the formatter call in the callback, so it cannot detect this stale-state behaviour. The approved slice 8 contract requires already-open date displays to update without navigation.

Keep the appointment (or its raw date/time parts) in state and format the announcement during render. Preserve the booking message, patient/provider, date and time content. Add a component test that books, verifies the MDY announcement, changes the format to DMY without booking or navigating again, and verifies the same announcement now has the DMY date and unchanged time. The test should also verify that the calendar's day heading updates in the same mounted screen. Keep all existing assertions and ISO data uses.

Show this narrow code and test correction before asking for the Step 3a runs. If another site stores a preformatted date string, apply the same principle and identify it explicitly. The earlier plan, push and checkpoint remain unchanged; ALV-N027 stays open.
