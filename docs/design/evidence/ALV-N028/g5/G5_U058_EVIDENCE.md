# G5 evidence: U-058 (Outside parties page scrolled sideways at 375 px)

- Date: 2026-12-12. Session CC-20261123-q4vn. Owner assignment: OD-5.
- **Cause:** the five-column table on `ExternalPartiesPage.tsx` sat directly in the page and made it 121 px wider than a 375 px screen.
- **Fix:** the table is wrapped in the existing `alv-table-scroll` region (`role="region"`, label "Outside parties (table)", `tabIndex={0}`), the pattern already used on Users, Patients, Appointments and Delegation. The table now scrolls inside the region and the page itself does not scroll sideways. Nothing else on the page changed.

| Run | Result |
|---|---|
| vitest `src/pages/externalcases` (new: labelled, keyboard-reachable scrolling region) | 36/36; tsc clean; build OK |
| Playwright `form-presentation-F1.spec.ts` (desktop project, mocked API) with the new 375 px page test: no page overflow, region overflows with `overflow-x: auto`, Edit button reachable | 4/4 |
| NC: wrapper class removed | red: page overflow 121 px (the original finding), restored and rebuilt |
| Walkthrough external-cases (real backend) | 10/10 (0.8 min) |

- **Not done (scope):** the finding suggested checking other wide tables at the same time. That survey was not part of OD-5 ("U-058 fixed") and was not done. Any other page found to overflow should be logged as its own finding.
- Regression obligations: vitest `ExternalCaseScreens`; Playwright `form-presentation-F1.spec.ts`; walkthrough external-cases.
