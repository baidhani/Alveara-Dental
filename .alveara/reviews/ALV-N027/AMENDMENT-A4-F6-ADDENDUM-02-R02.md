# ALV-N027 Amendment A4 F6 Addendum 02 — Independent Review R02

**Reviewed document:** `docs/design/ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md`, Revision 2  
**Review date:** 2026-11-30  
**Prior review:** `AMENDMENT-A4-F6-ADDENDUM-02-R01.md` — `CHANGES_REQUIRED`  
**Decision:** **APPROVED FOR IMPLEMENTATION**

## 1. Decision

Revision 2 resolves all five R01 corrections. The API boundary, the constrained SPA fallback, the affected existing-test corrections, and the focused evidence plan are approved for implementation.

This approval is narrow. It authorizes the fallback-boundary correction described in Revision 2 and the supporting tests only. It does not authorize another API catch-all, a `MapWhen` branch, broader routing changes, permission changes, client-route changes, or relaxation of Addendum 01's non-GUID 404 requirement.

## 2. R01 closure

### CR-1 — Closed: non-file boundary retained

The proposed fallback pattern now retains `nonfile`:

```csharp
{*path:nonfile:regex(^(?!api(/|$)).*$)}
```

Revision 2 also adds the required missing-static-asset negative control. A missing file-like path must remain 404 and must never receive the SPA marker.

### CR-2 — Closed: case behavior corrected

The incorrect case-sensitive statement and inline flag were removed. The design relies on ASP.NET Core's case-insensitive inline regex route constraint and adds explicit `/API` and mixed-case proof.

### CR-3 — Closed: missing-asset proof added

`/assets/missing.js` is tested with and without a client build. It must return 404 and not the SPA marker.

### CR-4 — Closed: CORS/preflight proof added

Revision 2 directly tests a valid API preflight request with an allowed origin and method, with and without a client build, and requires unchanged CORS behavior.

### CR-5 — Closed: existing tests tightened

- `StorageIsolationTests` is changed from the inaccurate "any unmatched path" contract to eligible non-API, non-file paths and explicitly proves the API blob guess is 404.
- `DeploymentSetupTests` replaces the old environment-dependent 404-or-405 tolerance with exact 404 expectations for the unowned API paths while preserving the no-account-created assertion.
- `StartupModeTests` is rerun unchanged unless implementation inspection finds an old environment-dependent assertion, in which case work stops and the deviation is reported before editing it.

## 3. Approved implementation contract

Implementation must preserve all of the following:

1. Unknown `/api`, `/api/`, and nested API GET/HEAD paths return 404, never client HTML.
2. Behavior is identical with and without a client build.
3. The boundary is case-insensitive.
4. Known API endpoints, authentication, authorization, CSRF, startup mode, and valid CORS/preflight behavior remain unchanged.
5. Unsupported methods on known API routes retain 405 semantics.
6. Eligible non-API SPA deep links still receive `index.html`.
7. Existing static assets remain served and missing file-like paths remain 404.
8. No `/api/{**rest}` endpoint is added.
9. Addendum 01's non-GUID backup-path test remains strict and is not changed to accept HTML.
10. U-075 is closed only after the approved focused proof passes.

The exact route syntax must compile and satisfy the approved tests. `nonfile` may not be removed. Any mechanism change or contract deviation requires another review before use.

## 4. Approved evidence scope

The focused backend run is sufficient:

- `ApiFallbackBoundaryTests`;
- `BackupApiTests` — all 15 tests, including the unchanged non-GUID test;
- `StorageIsolationTests`;
- `DeploymentSetupTests`;
- `StartupModeTests`.

The run must record the exact command, tree/commit, outcome, duration, and test-database counts before and after. The owner must approve the run after receiving its estimate because the combined duration is not yet measured. No all-`*ApiTests` or full backend run is required by this addendum.

The failed 14/15 `BackupApiTests` run remains immutable evidence and is not replaced or reclassified.

## 5. Stop conditions

Stop and return for review before continuing if:

- the proposed pattern cannot be registered as written or requires a different routing mechanism;
- a valid API endpoint, 405 response, CORS/preflight response, startup-mode rule, SPA deep link, or static asset changes unexpectedly;
- a missing asset receives client HTML;
- behavior differs by client-build presence or API path casing;
- an existing test requires a product-contract change beyond the corrections approved here;
- the focused run leaves a database, restore copy, process, or other test artifact.

Subject to those conditions, Addendum 02 Revision 2 is **APPROVED FOR IMPLEMENTATION**.
