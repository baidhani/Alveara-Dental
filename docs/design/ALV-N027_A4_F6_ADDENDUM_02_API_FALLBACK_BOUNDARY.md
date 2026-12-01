# ALV-N027 Amendment A4 R03, slice F6, Addendum 02: the API boundary of the client fallback

**Status:** APPROVED FOR IMPLEMENTATION (independent review R04, 2026-11-30; .alveara/reviews/ALV-N027/AMENDMENT-A4-F6-ADDENDUM-02-R04.md; Q1 and Q2 accepted), Revision 4. Earlier reviews: R01 CHANGES_REQUIRED; R02 APPROVED, closed by its stop condition; R03 CHANGES_REQUIRED. Session CC-20261123-q4vn. Finding: **U-075, assigned to this F6 routing correction** (closed only after the approved focused run passes and leaves no residue).

This document describes **one current design** (§§2-8). The superseded mechanisms and their evidence are historical only (§9).

## 1. Why

Addendum 01 Revision 3 (approved) requires a non-GUID `GET /api/backup/backups/{id}` to receive a routing-level 404 without reaching the action. That requirement stays.

The authorized run of `BackupApiTests` (HEAD 06a9932 plus the uncommitted row 82 changes; 103 s; 14/15) failed there: `GET /api/backup/backups/not-a-guid` answered 200 with the client's `index.html`. Cause, pre-existing: `Program.cs` serves the built client and registers `app.MapFallbackToFile("index.html", …)` whenever a build exists (`wwwroot`, or `src/alveara-client/dist` in the repository layout). That fallback answers every unmatched GET/HEAD path, `/api/...` included, so API behaviour depends on whether a client build is present.

## 2. Requirements

1. **The client build never alters the routing result for an API-space request** (`/api`, `/api/`, `/api/...`, any letter case). For every such request the status is the same with and without a client build, and the body is never the client page:
   - a genuinely unowned API path answers **404**;
   - a request for which routing selects its method-not-supported endpoint answers **405**. This includes a path whose shape matches an existing route that lacks the method, even when that route's constraints would fail - for example `HEAD /API/nothing/here` against the GET-only `api/{route:regex(...)}/{id:guid}` templates of `ExternalCasesController`;
   - the row 82 non-GUID path stays a strict **404** and never reaches the action.
2. Every valid API endpoint works unchanged.
3. Authentication, the password-change and MFA-enrolment gates, authorization (`RequirePermission`), antiforgery/CSRF, rate limiting, the deployment guard and the startup-mode gate are unchanged.
4. CORS and preflight (`OPTIONS`) for valid API endpoints are not intercepted.
5. Client deep links outside `/api` that routing does not own (for example `/calendar`, `/admin/backup/restore?backupId=…`) still return the client page when a build exists, for GET and HEAD (§3.3).
6. Static client assets are unaffected: an existing asset is served; a **file-like** path (the exact ASP.NET Core `nonfile` rule, §3.2) that is not an existing file answers 404 and never the client page, with or without a build.
7. No fallback endpoint, no `/api/{**rest}` catch-all and no `MapWhen` branch is added; the endpoint set is the same with and without a client build.
8. The correction applies to every host that runs this `Program` (the API host, `WebApplicationFactory<Program>` test hosts and the chain host).

## 3. Design

### 3.1 Mechanism: a post-routing middleware, not a fallback endpoint

The `MapFallbackToFile(...)` registration is removed. In its place, **inside the existing client-build block** of `Program.cs` (`if (Directory.Exists(clientBuildPath) && File.Exists(Path.Combine(clientBuildPath, "index.html")))`), **after** `UseDefaultFiles` and `UseStaticFiles`, one middleware is registered that serves the client page only when routing selected no endpoint at all.

Placement and order: `WebApplication` adds routing implicitly at the start of the pipeline and endpoint execution implicitly at its end, so middleware registered with `app.Use…` runs after routing has selected an endpoint (or none) and before the endpoint executes. The client-build block is registered after `SafeExceptionHandlingMiddleware`, `StartupModeMiddleware`, `UseHttpsRedirection`, `UseCors`, `UseAuthentication`, `PasswordChangeGateMiddleware`, `MfaEnrollmentGateMiddleware`, `UseAuthorization`, `UseAntiforgery`, `UseRateLimiter`, `DeploymentGuardMiddleware` and `MapControllers`, so the new middleware runs after all of them, exactly where the static-file middleware runs today. Nothing before it moves.

Eligibility - all must hold; otherwise the middleware calls the next delegate unchanged:

1. `context.GetEndpoint() is null` - routing matched nothing. When routing matches a path but not the method it selects its 405 endpoint, so `GetEndpoint()` is not null and the 405 passes through untouched; CORS preflight matches its endpoint metadata as today.
2. the method is GET or HEAD;
3. the path is not in the API space: `!path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase)` (covers `/api`, `/api/`, `/API/...`);
4. the path is not file-like under the exact `nonfile` rule (§3.2).

Because no endpoint is added, the endpoint set, and so every API-space 404/405, is identical with and without a client build by construction (requirements 1 and 7).

### 3.2 The exact `nonfile` rule

A named helper, `ClientShellPaths.IsFileLike(PathString path)`, reproduces ASP.NET Core's `FileNameRouteConstraint` (`nonfile` is its negation) on the **final URL segment**: the path is file-like when the final segment contains a dot that is followed, somewhere after it, by at least one character that is not a dot.

```
final segment = text after the last '/'
dot = first '.' in the final segment; none -> not file-like
file-like = some character after that dot is not '.'
```

So `/route` and `/route.` are not file-like (eligible); `/folder.name/route` is not file-like (only the final segment counts); `/route.name.`, `/.well-known` and `/assets/missing.js` are file-like (404, never the client). `Path.HasExtension` is not used: it disagrees on `/route.name.`. The helper is checked against the framework's constraint in the implementation step; any disagreement stops the work.

### 3.3 The client-shell response contract

The middleware owns what `MapFallbackToFile` used to do for eligible requests:

- the `IFileInfo` for `index.html` is read from the client file provider **per request**; if it no longer exists (removed after start-up), the middleware calls the next delegate, so the request ends as the ordinary 404, never a 500;
- **GET**: 200, `Content-Type: text/html; charset=utf-8`, `Content-Length` = the file's length, body = the file, sent with `SendFileAsync(fileInfo, context.RequestAborted)`;
- **HEAD**: 200, the same `Content-Type` and `Content-Length`, **no body**;
- **Not promised (stated, not silent):** range requests, `ETag`, `Last-Modified` and conditional (304) responses for the client shell. The product does not rely on them for `index.html`; the client's hashed assets keep full static-file semantics through `UseStaticFiles`, unchanged. This is a deliberate narrowing of the shell response only.

## 4. Tests

### 4.1 `src/Alveara.Api.Tests/ApiFallbackBoundaryTests.cs`

Two hosts: one with a temporary client build (`ClientBuildPath` = a folder holding an `index.html` with a marker and `assets/marker.js`), one with no client build (`ClientBuildPath` = an empty folder). Every API-space case asserts **the same status on both hosts**, the no-build host's status being the routing baseline, and that the body never contains the marker. "Unknown" is never assumed to mean 404.

Routing-equivalence matrix:

| Request | Expected on both hosts |
|---|---|
| `GET` and `HEAD` `/api/nothing`, `/api`, `/api/`, `/api/no/such/path/at/all/here/x`, `/API/no/such/path/at/all/here/x`, `/Api/` | 404 (shapes owned by no route) |
| `GET /api/backup/backups` (POST-only) | 405 |
| `HEAD /API/nothing/here` (the observed route-shape case) | the no-build baseline status (405 observed) |
| `GET /api/backup/backups/not-a-guid` and `GET /Api/Backup/Backups/not-a-guid` as an authorized `ManageBackups` caller | 404; no `Cache-Control: no-store`, no `backup_not_found` body (the action is not reached) |
| `GET /api/health` | 200, `{"status":"ok"}` |
| anonymous `GET /api/backup/status`; front-desk `GET /api/backup/status` | 401; 403 |
| `OPTIONS /api/backup/status` with `Origin: http://localhost:5173` and `Access-Control-Request-Method: GET` | the same success status on both hosts, `Access-Control-Allow-Origin: http://localhost:5173`, GET allowed |

`nonfile` boundary through HTTP, with a build:

| Path | Expected |
|---|---|
| `/route` | 200, client marker |
| `/folder.name/route` | 200, client marker |
| `/route.` | 200, client marker |
| `/route.name.` | 404, no marker |
| `/.well-known` | 404, no marker |
| `/assets/missing.js` | 404, no marker (also 404 without a build) |
| `/assets/marker.js` (exists) | 200, the asset's content |

Client-shell response, with a build:

- `GET /calendar` and `GET /admin/backup/restore?backupId=<guid>`: 200, `text/html`, the marker;
- `HEAD /calendar`: 200, `text/html`, `Content-Length` equal to `index.html`'s length, empty body;
- `index.html` deleted after the host started, then `GET /calendar`: 404, not 500;
- without a build, `GET /calendar`: 404 (unchanged).

Passing `RequestAborted` to `SendFileAsync` is checked in the diff review; it is not separately testable without a transport-level abort.

### 4.2 Existing tests

- `StorageIsolationTests`: uses its own temporary client build; its comment says the client page is served only for eligible non-API, non-file paths; `/api/blobs/{id}` -> 404 without the marker; the non-API guesses -> the client marker; never the blob's bytes on any path.
- `DeploymentSetupApiTests.Sign_up_and_the_old_first_admin_route_no_longer_exist`: the 404-or-405 tolerance becomes an exact 404 for both removed routes (a POST to an API path no endpoint owns for any method), with or without a build; "no account created" stays. `DeploymentSetupServiceTests` is re-run unchanged.
- `StartupModeTests`: re-run unchanged (inspected: its own client folder; outside Normal mode every `/api` path is 503 from the startup gate before routing; no assertion depends on a client build). Any assertion found to encode the old behaviour stops the work for review.
- `BackupApiTests`: must pass 15/15, its non-GUID 404 test unchanged.

## 5. Runs

One focused backend run after implementation, with the owner's approval of its estimate:

`dotnet test src/Alveara.Api.Tests --filter "FullyQualifiedName~ApiFallbackBoundaryTests|FullyQualifiedName~BackupApiTests|FullyQualifiedName~StorageIsolationTests|FullyQualifiedName~DeploymentSetupApiTests|FullyQualifiedName~DeploymentSetupServiceTests|FullyQualifiedName~StartupModeTests" --logger "console;verbosity=detailed"`

The detailed logger lists every test that ran, so the run's composition is recorded exactly. The command, tree, result, duration and test-database counts before and after are recorded. No all-`*ApiTests` or full backend run.

## 6. Stop conditions

Stop and return for review if:

- `GetEndpoint()` or the 404/405 behaviour differs from §3.1;
- any with-build status differs from the corresponding without-build status in API space;
- a valid API, authorization, CORS/preflight, startup-mode, static-asset or client-page behaviour changes unexpectedly;
- a file-like path receives the client page, or the helper disagrees with the framework's `nonfile` constraint;
- the run leaves a database, process, restore copy or temporary build folder;
- an existing test needs a product-contract change beyond §4.2.

## 7. Risks

- A tool relying on an `/api/...` GET returning the client page: none known; that behaviour masks errors today.
- The client shell loses `ETag`, `Last-Modified`, range and 304 handling (§3.3); assets keep them.
- The change is local to `Program.cs` plus one small helper; reversible in one commit.

## 8. Review questions (Revision 4)

1. Is the client-shell narrowing in §3.3 (no range, `ETag`, `Last-Modified` or 304 for `index.html` only) acceptable?
2. Is a diff-review check acceptable for passing `RequestAborted` (§4.1, last line)?

## 8a. Implementation evidence (Revision 4, 2026-11-30)

- Code: `src/Alveara.Api/Architecture/Hosting/ClientShell.cs` (`ClientShellPaths.IsFileLike`, `ClientShellPaths.IsApiSpace`, `ClientShellMiddleware`, which passes `context.RequestAborted` to `SendFileAsync`); `Program.cs` registers the middleware inside the client-build block after `UseStaticFiles`, and the `MapFallbackToFile` registration is removed.
- Command (owner-approved, one run): `dotnet test src/Alveara.Api.Tests --filter "FullyQualifiedName~ApiFallbackBoundaryTests|FullyQualifiedName~BackupApiTests|FullyQualifiedName~StorageIsolationTests|FullyQualifiedName~DeploymentSetupApiTests|FullyQualifiedName~DeploymentSetupServiceTests|FullyQualifiedName~StartupModeTests" --logger "console;verbosity=detailed"`.
- Tree: HEAD 06a9932 plus the uncommitted row 82 and Revision 4 changes. Started 2026-11-30T22:14:34-06:00, 400 s, exit 0.
- Result: **51/51 passed**, by class from the detailed log: `ApiFallbackBoundaryTests` 14, `BackupApiTests` 15 (including the unchanged non-GUID 404 test), `DeploymentSetupApiTests` 3 (including the exact-404 `Sign_up_and_the_old_first_admin_route_no_longer_exist`), `DeploymentSetupServiceTests` 8, `StartupModeTests` 9, `StorageIsolationTests` 2.
- The helper agrees with the framework's `FileNameRouteConstraint` on all 9 table paths.
- Residue: test databases before/after `AlveraTest_` 1/1 (the leftover of 2026-11-16, untouched), `AlveraRestore_` 0/0, `AlveraWalk_` 0/0; temporary client-build folders 0/0; no API process left.
- U-075 is closed by this run (R04 §4 item 11).

## 9. History (superseded; evidence only)

### 9.1 Revision 1 and R01

Revision 1 proposed `MapFallbackToFile("{*path:regex(^(?!api(/|$)).*$)}", …)`. R01 (CHANGES_REQUIRED) required keeping `nonfile`, corrected the case-sensitivity statement (inline regex constraints ignore case), and added the missing-asset, mixed-case and CORS tests and the tightening of `StorageIsolationTests` and the deployment test.

### 9.2 Revision 2, R02 and its evidence run

Revision 2 used `MapFallbackToFile("{*path:nonfile:regex(^(?!api(/|$)).*$)}", "index.html", …)`; R02 approved it. Its implementation run (one run, owner-approved) is immutable evidence:

- command: `dotnet test src/Alveara.Api.Tests --filter "FullyQualifiedName~ApiFallbackBoundaryTests|FullyQualifiedName~BackupApiTests|FullyQualifiedName~StorageIsolationTests|FullyQualifiedName~DeploymentSetupTests|FullyQualifiedName~StartupModeTests"`; tree: HEAD 06a9932 + the uncommitted row 82 and Revision 2 changes; 340 s (runner 5 m 15 s); **33/35**; test databases before/after `AlveraTest_` 1/1 (a leftover of 2026-11-16, untouched), `AlveraRestore_` 0/0, `AlveraWalk_` 0/0; no temporary folder or process left;
- `BackupApiTests` 15/15; `StorageIsolationTests` and `StartupModeTests` passed;
- **the filter `~DeploymentSetupTests` matched no class** (the file holds `DeploymentSetupServiceTests` and `DeploymentSetupApiTests`), so the tightened deployment test did not run; those tests are not counted in that run;
- the two failures: `GET /api/backup/backups` 405 without a build but 404 with one; `HEAD /API/nothing/here` 405 without a build but 404 with one.

Cause: endpoint routing applies the HTTP-method policy to candidate endpoints before evaluating route constraints. A constraint-limited fallback endpoint (GET/HEAD) is still a candidate for every `/api` path, passes the method check, and the request then ends as 404 when the constraints fail. A constraint cannot hide a fallback endpoint from method selection, so Revision 2 could not meet requirements 1 and 7 together. R02 is closed by its stop condition.

### 9.3 Revision 3 and R03

Revision 3 proposed the post-routing middleware with `Path.HasExtension`. R03 (CHANGES_REQUIRED) accepted the middleware in principle and the 404/405 contract now in §2 item 1. It rejected `Path.HasExtension` as a `nonfile` equivalent and required one normative design, the exact `nonfile` rule, the client-shell response contract, the sharpened two-host matrix with the real deployment-test class names, and explicit placement and stop conditions - all in this revision.

### 9.4 Earlier evidence

- The 14/15 `BackupApiTests` run that exposed the HTML-200 defect (§1) remains immutable evidence.
- Addendum 01 §11 records the 15-test count and that the non-GUID 404 requirement stays.
