# ALV-N027 Amendment A4 F6 Addendum 02 — Independent Review R04

**Reviewed document:** `docs/design/ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md`, Revision 4  
**Review date:** 2026-11-30  
**Prior review:** `AMENDMENT-A4-F6-ADDENDUM-02-R03.md` — `CHANGES_REQUIRED`  
**Decision:** **APPROVED FOR IMPLEMENTATION**

## 1. Decision

Revision 4 resolves all five R03 corrections. The post-routing client-shell middleware, exact `nonfile` predicate, API routing-equivalence contract, client-shell GET/HEAD contract, focused evidence matrix and stop conditions are approved for implementation.

This approval is narrow. It authorizes only the replacement described in Revision 4, the listed test-contract corrections, and the focused proof. It does not authorize a fallback endpoint, `/api/{**rest}` catch-all, `MapWhen` branch, broader routing redesign, permission change, API contract relaxation, or any change to Addendum 01's strict non-GUID 404 requirement.

## 2. R03 closure

### CR-1 — Closed: one current normative design

Sections 2 through 8 now describe only the post-routing middleware. The failed regex mechanisms, their approvals and their evidence are isolated in §9 as history. The prior contradictions concerning exact 404, the failed fallback endpoint and the obsolete run filter are removed from the active contract.

### CR-2 — Closed: exact `nonfile` semantics

Revision 4 does not use `Path.HasExtension`. It defines `ClientShellPaths.IsFileLike(PathString)` from ASP.NET Core's actual final-segment rule and includes HTTP-level boundary cases for:

- `/route`;
- `/folder.name/route`;
- `/route.`;
- `/route.name.`;
- `/.well-known`;
- `/assets/missing.js`.

The helper must be compared with the framework predicate during implementation, and any disagreement is a stop condition.

### CR-3 — Closed: client-shell response contract

Revision 4 now specifies:

- per-request lookup of `index.html` and ordinary 404 if it disappeared;
- GET status, content type, content length and body;
- HEAD status, matching headers and no body;
- propagation of `RequestAborted` to file sending;
- the deliberate exclusion of range, `ETag`, `Last-Modified` and conditional-response behavior for `index.html` only.

The response narrowing is accepted. It is explicit, restricted to the client shell, and does not change the full static-file behavior of hashed client assets.

### CR-4 — Closed: routing-equivalence matrix and filters

The two-host matrix now treats the host without a client build as the routing baseline and requires identical API-space status with a build. It separately proves genuine 404, routing-selected 405, the observed route-shape case, the strict non-GUID path, mixed case, valid API, authorization and CORS/preflight behavior. Every API-space case also excludes the client marker.

The focused-run filter now names `DeploymentSetupApiTests` and `DeploymentSetupServiceTests` explicitly. Revision 4 continues to disclose that the 33/35 historical run omitted those classes; it does not retroactively count them.

### CR-5 — Closed: placement and stop conditions

The middleware placement is stated unambiguously: inside the existing client-build block, after `UseDefaultFiles` and `UseStaticFiles`, after routing has selected an endpoint and before endpoint execution. The existing security, startup and controller pipeline remains in place.

The stop conditions cover endpoint-selection disagreement, build-dependent API status, changes to valid API/security/CORS/startup/static/client behavior, client HTML for file-like paths, helper/framework disagreement, unexpected existing-test contract changes and leftover test artifacts.

## 3. Answers to the Revision 4 questions

### Q1 — Client-shell response narrowing

**Accepted.** No range, `ETag`, `Last-Modified` or conditional 304 behavior is required for `index.html` under this correction. The contract retains correct GET and HEAD delivery, while existing and future hashed assets continue through `UseStaticFiles` with normal static-file semantics.

This acceptance applies only to the client shell. It does not authorize weakening static-asset behavior.

### Q2 — Diff review for `RequestAborted`

**Accepted.** A diff-review check is sufficient for the direct and observable requirement that the `SendFileAsync` call receives `context.RequestAborted`. A synthetic transport-abort test is not required for this addendum.

## 4. Approved implementation contract

Implementation must preserve all of the following:

1. No client fallback endpoint remains registered.
2. The middleware serves the shell only when `GetEndpoint()` is null, the method is GET or HEAD, the path is outside API space case-insensitively, and the path is not file-like under the exact framework rule.
3. API-space status and body behavior are identical with and without a client build.
4. Genuine unowned API paths remain 404; routing-selected method failures remain 405.
5. The row 82 non-GUID path remains strict 404 and never reaches its action.
6. Valid APIs, authentication, password-change and MFA gates, authorization, antiforgery, rate limiting, deployment and startup gates, and CORS/preflight remain unchanged.
7. Eligible client GET and HEAD deep links follow §3.3 exactly.
8. Existing assets retain static-file behavior; missing file-like paths remain 404 and never receive client HTML.
9. A missing-at-request-time `index.html` falls through to ordinary 404.
10. `RequestAborted` is passed to asynchronous client-shell file sending.
11. U-075 is closed only after the approved focused run passes and leaves no residue.

Any deviation from this mechanism or contract returns for review before implementation continues.

## 5. Approved evidence scope

The single focused backend command in Revision 4 §5 is sufficient, after the owner approves its estimate. The detailed log must identify every executed test and record:

- exact command;
- tree/commit;
- result and test count;
- duration;
- test-database counts before and after;
- absence of temporary client-build folders, restore databases and leftover processes.

The required classes are:

- `ApiFallbackBoundaryTests`;
- `BackupApiTests`;
- `StorageIsolationTests`;
- `DeploymentSetupApiTests`;
- `DeploymentSetupServiceTests`;
- `StartupModeTests`.

No all-`*ApiTests` or full backend run is required by this addendum.

The historical 14/15 and 33/35 runs remain immutable failure evidence and are not replaced, reclassified or counted toward the implementation proof.

## 6. Review outcome

Subject to the implementation contract and stop conditions above, Addendum 02 Revision 4 is **APPROVED FOR IMPLEMENTATION**.

