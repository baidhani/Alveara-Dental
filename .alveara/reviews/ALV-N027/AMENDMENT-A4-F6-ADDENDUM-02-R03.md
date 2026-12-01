# ALV-N027 Amendment A4 F6 Addendum 02 — Independent Review R03

**Reviewed document:** `docs/design/ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md`, Revision 3  
**Review date:** 2026-11-30  
**Prior review:** `AMENDMENT-A4-F6-ADDENDUM-02-R02.md` — `APPROVED FOR IMPLEMENTATION`; its approved mechanism failed the required boundary proof and reached its stop condition  
**Decision:** **CHANGES_REQUIRED**

## 1. Decision

Revision 3 correctly preserves the failed R02 run as evidence, identifies why a constrained fallback endpoint changes method selection, and proposes the right architectural direction: a post-routing middleware that serves the SPA only when routing selected no endpoint.

That replacement is acceptable in principle, and the revised 404/405 interpretation is accepted. Revision 3 is not implementation-ready yet because:

1. the document still presents the failed Revision 2 design as the active design in its normative sections and therefore contains conflicting implementation instructions;
2. `Path.HasExtension` is not exactly equivalent to ASP.NET Core's `nonfile` constraint;
3. the replacement does not yet specify and prove the complete GET/HEAD file-response contract that replaces `MapFallbackToFile`.

No implementation of the Revision 3 replacement is authorized until these corrections are made and independently reviewed.

## 2. Accepted answers to the Revision 3 questions

### Q1 — Post-routing middleware

**Accepted in principle, subject to the corrections below.**

The middleware must remain after routing has selected an endpoint and before endpoint execution. It may serve the client shell only when all eligibility conditions hold. It must not create a fallback endpoint. This preserves routing's endpoint set and avoids the R02 method-policy interaction.

### Q2 — Precise API result

**Accepted.** The correct contract is not “every unmatched-looking API request is 404.” The contract is:

- the client build must never alter the routing result for an API-space request;
- a genuinely unowned API path remains 404;
- a request for which routing selects its method-not-supported endpoint remains 405;
- neither result may contain the SPA marker.

The with-build and without-build hosts must return the same status for every boundary case.

### Q3 — `Path.HasExtension` as `nonfile`

**Not accepted as an equivalent.**

`Path.HasExtension` stops at the last dot and treats a terminal dot as no extension. ASP.NET Core's file-name constraint examines whether any dot in the final URL segment is followed by at least one non-dot character. Consequently, `/route.name.` is file-like under `nonfile` but `Path.HasExtension` returns false and would let the SPA middleware serve it.

Revision 4 must either implement the exact ASP.NET Core `nonfile` predicate in a small named helper or explicitly request approval for a changed client-route boundary. The preferred correction is exact parity, not a contract change.

## 3. Required corrections

### CR-1 — Make one design normative

Rewrite the main requirements, design, tests, runs, risks and review-answer sections so they describe the Revision 3 replacement only. Move the failed regex mechanism and the 33/35 run into a clearly historical evidence section.

At minimum, remove these active contradictions:

- §2 item 1 requires 404 for every API GET/HEAD, while §9.2 correctly permits routing's existing 405;
- §3 still identifies the regex-constrained `MapFallbackToFile` as the design;
- §4 still requires exact 404 for cases now known to be 405 without a build;
- §7 still calls the failed regex mechanism acceptable and preferred;
- §8 still restates the superseded exact-404 contract.

An implementer must be able to follow the document from the beginning without deciding which revision overrides which instruction.

### CR-2 — Preserve exact `nonfile` semantics

Replace `!Path.HasExtension(path.Value)` with a named predicate that matches the framework rule against the final URL segment: a path is file-like when the final segment contains a dot followed somewhere by at least one non-dot character.

Add table-driven boundary proof, including at least:

- `/route` — eligible client route;
- `/folder.name/route` — eligible because only the final segment governs;
- `/route.` — eligible under `nonfile`;
- `/route.name.` — file-like and therefore 404, never the SPA marker;
- `/.well-known` — file-like and therefore 404;
- `/assets/missing.js` — file-like and therefore 404.

The test should exercise the predicate through HTTP behavior, not merely as a helper-unit test.

### CR-3 — Specify the replacement file-response contract

The old fallback used static-file handling; the proposed middleware manually calls `SendFileAsync`. Revision 4 must define and test the behavior now owned by the middleware:

- eligible client deep-link GET: 200, `text/html`, and the client marker body;
- eligible client deep-link HEAD: 200, `text/html`, no response body, and a correct content length for `index.html`;
- the request-aborted token is passed to asynchronous file sending;
- if the captured `index.html` is no longer available, the request falls through to the ordinary 404 instead of producing a 500.

The implementation may use an appropriate file-result/static-file primitive instead of raw `SendFileAsync` if that provides the contract more safely. Revision 4 need not promise range or cache-header parity unless the product relies on it, but it must state that decision rather than change those semantics silently.

### CR-4 — Retain and sharpen the routing-equivalence matrix

Keep the two-host matrix and assert the exact same status with and without a client build for:

- an unowned API path that is 404;
- `GET /api/backup/backups`, which is 405;
- `HEAD /API/nothing/here`, using the observed route-shape case and preserving its no-build status;
- the non-GUID row 82 path, which remains strict 404 and never reaches the action;
- mixed-case API paths;
- valid endpoint, authorization and CORS/preflight controls.

Every API-space case must also prove that the body is not the SPA marker. Do not encode “unknown” as synonymous with 404; assert the router's baseline status.

Use the actual deployment-test class names in the run filter: `DeploymentSetupApiTests` and `DeploymentSetupServiceTests`. The omitted deployment tests from the 33/35 run remain disclosed and are not retroactively counted.

### CR-5 — State the exact placement and stop conditions

Revision 4 must identify the middleware's placement in `Program.cs` unambiguously: inside the client-build block, after routing is available and before endpoint execution. It remains after the existing security and startup middleware in the current pipeline.

Retain these stop conditions:

- `GetEndpoint()` or 404/405 behavior differs from the documented assumptions;
- any with-build status differs from the corresponding without-build status in API space;
- valid API, authorization, CORS/preflight, startup-mode, static-asset or SPA behavior changes unexpectedly;
- a file-like path receives client HTML;
- the focused run leaves a database, process, restore copy or temporary build artifact.

## 4. Evidence disposition

The following evidence remains valid and immutable:

- the earlier 14/15 `BackupApiTests` run that exposed the original HTML-200 defect;
- the Revision 2 implementation run of 33/35, including both failures;
- the correction that the deployment-test classes were omitted by the inaccurate filter.

The R02 approval is closed by its stop condition; it does not authorize the new middleware automatically.

## 5. Review outcome

Revision 3 is **CHANGES_REQUIRED**. Revision 4 may be approved after it:

1. replaces the conflicting normative sections with one current design;
2. preserves exact `nonfile` behavior rather than substituting `Path.HasExtension`;
3. specifies GET and HEAD delivery behavior for the client shell;
4. retains the two-host routing-equivalence matrix and correct test filters.

