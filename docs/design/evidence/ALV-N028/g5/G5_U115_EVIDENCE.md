# ALV-N028 preflight G5 - U-115 (dashboard widget warning: cancellation or real failure)

Session CC-20261123-q4vn, 2026-12-11. Added to the ALV-N028 preflight investigation list by the owner on 2026-12-11, with the instruction to tell a
navigation cancellation apart from a real load failure, and to fix any real failure before the regression freeze.

## Diagnosis
- The source is `src/pages/dashboard/useWidgetLoad.ts`. It already ignored a rejection after its own unmount (`live = false`), so a warning meant
  `fetch` rejected while the widget was still mounted.
- Temporary diagnostics (not committed; the file was restored from a copy) logged `err.message`, a `pagehide`/`beforeunload` flag,
  `document.visibilityState` and the path. Calendar walkthrough, 13/13, 76 s: one warning:
  `TypeError Failed to fetch leaving=true visibility=visible path=/`.
- Trigger: the PERMISSIONS test signs in (landing on the dashboard `/`), then `gotoCalendar` does a full-page `page.goto`. The browser fires
  `pagehide` and cancels the in-flight widget requests; `fetch` rejects with `TypeError` before React unmounts anything. The first U-069 run showed 3
  such lines (one per widget whose request was still open), this one 1; the count depends on timing.
- **Disposition: cancellation by navigation, not a widget failure.** No warning occurred while the page stayed open (`leaving=false`: none in the run).
  No genuine widget failure was found, so nothing needs fixing before the freeze.

## Change
`useWidgetLoad` keeps a module-level "document leaving" flag, set on `pagehide` and cleared on `pageshow` (back/forward cache restore). A rejection
while the document is leaving is treated like an unmount: no warning, no failed state. Any other rejection, including the same network `TypeError`
while the page stays open, a timeout abort, or a contract violation, still warns and shows the widget's failed state with Retry.

## Tests
- New `src/pages/dashboard/useWidgetLoad.test.tsx`:
  - a rejection after `pagehide` gives no warning and no failed state;
  - the same `TypeError` with the page open is a real failure (warned, failed);
  - after `pageshow`, real failures are reported again.
- Dashboard group 29/29; `tsc -p tsconfig.app.json --noEmit` clean.
- Negative control (flag check removed): the "unloading" test fails; restored.
- Calendar walkthrough with the fix: 13/13 (63 s wall); 0 widget warnings, 0 duplicate-key warnings.

## Limits
- No real-backend walkthrough asserts on the widgets' loaded content. The proof that none genuinely failed is the diagnostic run (the only warning
  was during unload) plus the existing mocked widget tests. A widget that fails while the page stays open is still logged and shown as failed,
  so a real failure cannot be hidden by this change.

---

## Owner check of 6cd2b11 (2026-12-11): interrupted widget after a back/forward-cache restore

The text above is kept as it was. The owner pointed out that a widget whose request was cut off during navigation would stay "loading" for good if
the browser restored that same page from the back/forward cache. The earlier `pageshow` test mounted a new widget, not the interrupted one.

### Reproduced
New test `the same interrupted widget loads again when the page is restored from the back/forward cache`: same hook instance, `pagehide`, request
rejected, `pageshow` with `persisted: true`. Before the fix it failed: the state stayed `loading` and there was no second request.

### Fix (`useWidgetLoad.ts`)
A rejection while the document is leaving now marks the load as `interrupted`. Each widget listens for `pageshow` while mounted; an interrupted
widget sends exactly one new request (`setAttempt`). A widget that was not interrupted is not reloaded. The listener is removed on unmount. The
module-level flag listener is registered first, so `documentLeaving` is already cleared when the reload runs.

### Tests
- Unit (`useWidgetLoad.test.tsx`): the interrupted widget is reloaded and loaded on restore (2 requests in total); a restore does not reload a widget
  that was not interrupted. Dashboard group 31/31; `tsc` clean.
- Negative control (no reload on restore): the restore test fails; restored.
- Browser (`e2e/dashboard-loading.spec.ts`, mocked suite):
  - (1) the unread-messages widget loads;
  - (2) its request is held in flight, a full-page navigation cuts it off, then Back: the widget ends loaded, with no "Loading…" and no widget
    warning. The spec removes Playwright's `--disable-back-forward-cache` default and records whether the page was really restored.
  - Chromium, desktop and tablet: 4/4 passed in 3.8 s; annotation `not restored (fresh load)`. Chromium does not cache a page that had a request
    in flight, so the path the browser takes is a fresh load, which works.
  - The restore path itself is proven by the unit test. Firefox and branded Edge record their own annotation in G10.

### G10
`e2e/dashboard-loading.spec.ts` is in the mocked suite, so G10 runs it in Firefox and branded Edge. It is also named in the regression ledger's
G10 obligation.
