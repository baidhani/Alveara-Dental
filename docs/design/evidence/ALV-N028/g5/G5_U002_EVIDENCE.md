# G5 evidence: U-002 (odontogram save line covered tooth tiles)

- Date: 2026-12-12. Session CC-20261123-q4vn. Owner assignment: OD-6 (narrowly scoped).
- **Cause:** `.alv-clinical__status` is `position: sticky; top: 0` on every clinical screen (ALV-005-C01, so a long note's "saved" state stays in view). The odontogram uses the same class, so the line stayed at the top of the window and covered the top row of teeth once the page was scrolled.
- **Fix:** in `Odontogram.css`, `.alv-odonto > .alv-clinical__status { position: static; }`. On the odontogram, each change saves when it is clicked, and there is no long note that would need the line kept in view. The line now sits in the page flow above the chart. Every other clinical screen keeps the sticky line.

| Run | Result |
|---|---|
| vitest `src/pages/odontogram` incl. new `OdontogramStatusLine.test.ts` (static on the odontogram; still sticky in Clinical.css) | 76/76 + 2 |
| Walkthrough odontogram-longitudinal with the new SCROLLED CHART test (short window, top tooth row scrolled to 10 px from the top edge, then no tooth rectangle intersects the save line) | 12/12 (~0.5 min) |
| NC: rule reverted to sticky and the `static` assertion disabled | red: the measurement found many tooth tiles at top 9.5 px under the line |
| Probe history | The first two versions of the geometry check passed even with the bug put back, because at the default window size the chart cannot scroll to the top edge. The final check uses a 420 px tall window and asserts the scroll actually reached the top. |

Regression obligations: vitest `OdontogramStatusLine`; walkthrough odontogram-longitudinal (SCROLLED CHART).
