# ALV-N027 Amendment A4 F6 Addendum 02 — Independent Review R01

**Reviewed document:** `docs/design/ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md`  
**Review date:** 2026-11-30  
**Decision:** **CHANGES_REQUIRED**  
**Implementation status:** Not authorized. No implementation or test repair may continue until a corrected revision is independently approved.

## 1. Summary

The proposed boundary is directionally correct: an unmatched API address must not be answered with the single-page application's `index.html`, and the correction must preserve ordinary SPA deep links, static assets, valid API endpoints, authentication and authorization, CORS, and 404-versus-405 routing semantics.

The independent review does **not** approve the proposed implementation yet. The custom fallback pattern omits ASP.NET Core's built-in `nonfile` constraint. The custom-pattern overload of `MapFallbackToFile` uses the supplied pattern verbatim, so the proposed pattern can make a missing static asset such as `/assets/missing.js` eligible for the SPA fallback and return `index.html` instead of 404. The addendum also incorrectly describes inline regex route constraints as case-sensitive, lacks a negative missing-asset test, does not directly prove its CORS/preflight requirement, and proposes rerunning two existing tests without tightening assertions that encode the old environment-dependent behavior.

The API-boundary decision itself remains approved in principle. Finding U-075 remains assigned to this correction, and Addendum 01 Revision 3's requirement that a non-GUID backup path receive a routing-level 404 remains unchanged.

## 2. Required corrections

### CR-1 — Preserve the non-file boundary

The fallback constraint must retain `nonfile`. Use the semantic equivalent of:

```csharp
app.MapFallbackToFile(
    "{*path:nonfile:regex(^(?!api(/|$)).*$)}",
    "index.html",
    new StaticFileOptions { FileProvider = clientFileProvider });
```

The final syntax must compile and pass the boundary tests, but it may not omit `nonfile`.

Rationale: the custom `MapFallbackToFile` overload uses the supplied route pattern verbatim. ASP.NET Core's default overload registers `{*path:nonfile}` specifically so nonexistent file-like paths remain 404 rather than being handled as SPA routes.

Primary reference: Microsoft, `StaticFilesEndpointRouteBuilderExtensions.MapFallbackToFile`:
https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.builder.staticfilesendpointroutebuilderextensions.mapfallbacktofile

### CR-2 — Correct case-sensitivity and remove the inline flag

Remove the proposed inline `(?i)` flag and the statement that the regex is case-sensitive. ASP.NET Core constructs inline regex route constraints with `RegexOptions.IgnoreCase`, as well as compiled and culture-invariant options.

The API exclusion must apply to `/api`, `/API`, `/Api`, and other case variants. Add explicit mixed-case coverage.

Primary reference: Microsoft, `Routing in ASP.NET Core`, section "Regular expressions in constraints":
https://learn.microsoft.com/en-us/aspnet/core/fundamentals/routing

### CR-3 — Add the missing-static-asset negative control

In addition to proving that an existing asset is served, require:

- `/assets/missing.js` returns 404;
- its body is not the `index.html` marker;
- behavior is the same with and without a client build.

This test is mandatory evidence that CR-1 is effective.

### CR-4 — Prove CORS/preflight preservation directly

Requirement 8 currently has no direct test. Add a valid API endpoint `OPTIONS` request with an appropriate `Origin` and `Access-Control-Request-Method`, with and without a client build. Require the existing CORS/preflight response behavior to remain unchanged and prove the SPA fallback does not intercept it.

### CR-5 — Tighten existing fallback tests

Do not merely rerun tests whose wording or assertions encode the old environment-dependent result.

- Update `StorageIsolationTests` so it states and proves that the SPA fallback applies to eligible non-API, non-file paths, not "any unmatched path."
- Inspect `DeploymentSetupTests`. If it accepts either 404 or 405 solely because the presence of a client build previously changed API routing, replace that tolerance with the exact status required by the path and HTTP method under the corrected boundary.

These are test-contract corrections, not product-scope expansion.

## 3. Answers to the review questions

1. **Mechanism:** A regex-constrained `MapFallbackToFile` is acceptable and is preferred over a `MapWhen` branch, provided the corrected route retains `nonfile` and passes the required routing tests.
2. **Case:** Yes. The `/api` boundary is case-insensitive.
3. **Run scope:** The focused run list is sufficient after adding the missing-asset, mixed-case, CORS/preflight, known-route, authorization, SPA-deep-link, static-asset, 404 and 405 proof. The proposed 19–21 minute all-API run is not required for this addendum.

## 4. Approved direction retained

The following parts do not require redesign:

- unknown API GET/HEAD requests must return 404 rather than SPA HTML;
- known API endpoints, authentication, authorization, CSRF and startup-mode behavior remain unchanged;
- valid unsupported methods retain 405 semantics;
- valid SPA deep links outside `/api` continue to serve `index.html`;
- no `/api/{**rest}` catch-all endpoint is introduced;
- Addendum 01's non-GUID test remains strict and is not relaxed to accept HTML;
- the failed 14/15 `BackupApiTests` run remains immutable evidence;
- U-075 remains assigned to this F6 routing correction.

## 5. Required next step

Revise `docs/design/ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md` to incorporate CR-1 through CR-5 and return Revision 2 for final independent confirmation.

No implementation, product-code change, fallback-test repair, or continuation of row 82 is authorized by this review.
