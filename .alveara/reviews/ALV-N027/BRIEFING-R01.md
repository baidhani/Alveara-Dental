# ALV-N027 Pre-Implementation Brief R01 — Independent Review

**Decision:** CHANGES_REQUIRED

**Reviewed document:** `docs/design/ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` revision 1, dated 2026-11-26  
**Story:** ALV-N027, plan item 64 / PKG-13 and PKG-14  
**Implementation authorization:** **NOT GRANTED**

Revision 1 has strong traceability, sensible focused-proof boundaries and a useful slice structure. It is not yet implementation-safe. The items below must be settled in the brief before code or tests change.

## Accepted structure and rulings

The following do not need reconsideration:

- focused proof per slice, broad regression deferred to ALV-N028 and no release-certification claim;
- U-023 first;
- U-043, U-044, U-045, U-046, U-052 and U-053 in ALV-N027;
- U-053 blocks self-disable on the server for every role while preserving the existing last-admin, Deployment Administrator and Practice Owner rules;
- U-047 uses a cryptographic ambiguity-free 32-character alphabet, 16 random characters and four readable groups, preserving 80 bits and the existing one-time/forced-change/secret-hygiene rules;
- U-048 in a separate staff-profile story;
- U-051 in a separate security story after N027 and before N028;
- U-041 in ALV-N028;
- no new external service or network dependency;
- global visual work requires real-browser evidence in both themes, narrow and wide viewports and 200% zoom; and
- the owner must see each slice before its focused test run, with approval required for runs over five minutes.

## Required corrections

### BR-1 — Restore the billing presentation work required by the authoritative plan

Section 9 recommends excluding D-09 and D-10 because they are not individual register rows. That is not sufficient. The authoritative R05 plan explicitly assigns both to PKG-14 group C, and the earlier F-193 decision deferred the payment-method-settings move to N027 together with the billing sub-tabs.

Revision 2 must:

1. restore **D-09 billing sub-tabs** to N027;
2. include moving practice-wide payment-method settings out of every patient's Billing tab and into the appropriate practice/billing-settings location;
3. map D-09 and the F-193 residue to a slice and acceptance ids even though they are plan requirements rather than register rows; and
4. settle **D-10 guarantor account view** with the owner. The plan calls for delivery with least-privilege access. Either define its contents, permission boundary, navigation and tests in N027, or record an explicit owner-approved plan amendment assigning it to a named later story. It cannot be silently omitted because it lacks a register row.

Reviewer recommendation: include both D-09 and D-10 in N027, placing them in a dedicated billing-presentation slice so they do not enlarge the global-style or dashboard slices.

### BR-2 — U-023 must handle failure of the actual content request

A pre-check before Download or “Open in a new tab” does not satisfy “never shows raw JSON.” The file can disappear or become unreadable after the pre-check, and a direct new-tab navigation to the content endpoint will still render the endpoint's JSON error.

Define one client-controlled content path that handles the response from the **actual file request**:

- fetch the content through the authenticated client;
- open/download only after a successful content response;
- on `file_missing`, `file_corrupt` or another approved storage error, keep the user in the application and show the safe in-app explanation;
- never render a raw API body, storage path or server exception in a new tab; and
- preserve popup behavior safely, for example by opening a blank same-origin tab synchronously and either navigating it to a successful object URL or closing it on failure.

The focused browser test must remove or damage the file **after any metadata/pre-check step but before the content response**, proving the actual-request error path rather than only the ordinary missing-status path. Direct server responses may remain JSON for API callers; the application must not expose them as a document page.

### BR-3 — Freeze the complete patient-workspace grouping

The owner-approved N27-8 grouping is: **Clinical, Charting, Plans & Rx, Admin & Billing**. Section N27-S3-09 instead puts Treatment plan under Clinical, which conflicts with that ruling.

Revision 2 must list every existing patient tab under exactly one group, including at minimum:

- Diagnoses under Clinical;
- Odontogram and Perio under Charting;
- Treatment plans and Prescriptions under Plans & Rx; and
- Billing, Documents/Forms, Household and other administrative tabs under the owner-approved Admin & Billing structure as appropriate.

Freeze the labels, tab order, retained URLs/redirects and role-based visibility. Tests must assert the table for every default role, not only sample tabs.

### BR-4 — Freeze the specialty catalogue before migration code

“A searchable standard coded list” is not enough for a durable migration. Revision 2 must include or reference a versioned table containing every stable code and display label to ship: General Dentistry, Dental Hygiene and the selected ADA-recognized specialties, plus the separate Custom path.

It must define:

- stable internal codes that are not derived from mutable display text;
- the source and as-of date of the list;
- exact case/space-insensitive legacy matching rules;
- what happens when a previously standard entry is later retired or renamed; and
- how Custom text is validated and displayed.

No implementation agent may invent or update clinical specialty entries during coding.

### BR-5 — Resolve F-216's database mechanism before code

The brief promises both preservation of existing duplicate baselines and a unique index preventing new duplicates, but leaves the index mechanism to verify-first. A normal unique index cannot preserve rows that already duplicate its key. “Filtered or keyed so they do not fail” is not a design.

Revision 2 must choose and fully describe one enforceable model, including direct-SQL behavior. It must state:

- the exact uniqueness key, including normalized nullable filters;
- how legacy duplicates remain stored without creating a bypass for new inserts;
- how the database distinguishes a legacy exception from a new row;
- whether legacy rows can be edited and under what rule;
- the error code returned by the database and translated by the service; and
- migration Up/Down behavior and tests.

If there are no real duplicates outside disposable test data, the simplest acceptable alternative is to prove that fact, repair/reset only disposable fixtures and create an ordinary unique index. Do not add a permanent legacy-bypass mechanism merely to preserve test artifacts.

### BR-6 — Complete the date-format architecture and split the unrelated schema work

Every signed-in user needs the practice date format, but the brief defines only the administrator's setting write. Revision 2 must define the read path. Reviewer recommendation: add `practiceDateFormat` to `GET /api/auth/permissions`, beside `practiceTimeZoneId`, so every signed-in client gets the same validated setting without a new per-page call. Define the older-server/missing-value fallback as MM/DD/YYYY and keep the server as the setting authority.

Also specify:

- the exact existing permission used to change it;
- storage shape and allowed values;
- whether first-run setup creates the default or the migration/backfill does;
- how AuthContext/shared formatting receives and refreshes it;
- separate handling of date-only values, instants, times and durations; and
- the exact printed templates and pins expected to change.

Revision 1 also says “one migration per slice at most” but gives slice 6 two migrations. Do not combine unrelated baseline and presentation settings only to satisfy an arbitrary count. Split the current slice 6 into two coherent slices (reports/baselines and date-format presentation), or explicitly revise the migration rule and keep each migration independently testable. A seven-slice plan is acceptable.

### BR-7 — Strengthen proof for the global style change

Global raw `input`, `select`, `textarea` and `button` rules affect far more than the proposed ten visual pages. Keep the named real-browser visual matrix, but also run the complete mocked Playwright UI suite once on the final tree. This is frontend regression, not the deferred broad backend regression. If its estimate exceeds five minutes, obtain the owner's approval and run it once, not once per slice.

The real-browser matrix must include the named pages, both themes, 1280 px, 390 px and 200% zoom, with contrast measurements and axe results. The full mocked suite supplies breadth; the visual matrix supplies rendering evidence.

### BR-8 — Remove discretionary implementation decisions from acceptance rows

N27-S5-06 says the observation rows are “fixed where cheap, or recorded with a reason.” That lets the implementation agent decide product scope while coding. For each O-E7a/O-E8a/O-E8c/O-E9a/O-E10a row, Revision 2 must record one of:

- a defined correction and proof;
- verified current behavior accepted as designed; or
- an owner-approved named deferral.

Likewise, if F-158 verify-first concludes that a new read endpoint is required, stop before implementing it and amend/review the brief. A new route and its permission/data boundary must not be selected only in a handoff disclosure.

## Review route for Revision 2

No implementation is authorized. Submit a revised brief that answers BR-1 through BR-8 and preserves the accepted rulings above.

The revised brief may keep the focused-proof/no-broad-regression model. It does not need a full test run because this is still design review. Once approved, implementation may proceed slice by slice under the five-minute rule.

This decision does not authorize a push.
