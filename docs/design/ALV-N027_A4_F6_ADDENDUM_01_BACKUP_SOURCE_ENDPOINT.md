# ALV-N027 Amendment A4 R03, slice F6, Addendum 01: a read endpoint for one backup (row 82)

**Status:** APPROVED FOR IMPLEMENTATION (independent review, 2026-11-30), revision 3. Session CC-20261123-q4vn.

## 1. Why

F6 row 82 moves the restore wizard to its own page (A4 R03 §3). The owner's approved deep-link and refresh contract for that page:

- `/admin/backup/restore?backupId={id}` or `/admin/backup/restore?archiveRef={encodedRef}`, exactly one parameter;
- a refresh or deep link reloads the selected source through existing authorized APIs.

A read-only server check at 06a9932 found:

- the wizard's actions are all `[RequirePermission(Permission.ManageBackups)]` (`BackupController.cs`: `backups/{id:guid}/preflight`, `/verify`, `/restore-drill`, `archives`, `archives/preflight`, `archives/restore-drill`);
- an archive is reloadable by its `ref` through `GET /api/backup/archives` (`ManageBackups`, the full list);
- **there is no way to read one backup record by id.** `GET /api/backup/history` needs only `ViewBackupStatus` and returns the newest `Math.Clamp(take, 1, 200)` records (`BackupService.cs`), so a backup outside that window could not be reloaded, and the source would be read under a weaker permission than the action it feeds.

This addendum records the **narrow server addition** needed to satisfy row 82's deep-link and refresh contract. It changes the A4 R03 statement "No server file changes; any server change is a stop" (§5.4) for this one endpoint only; nothing else in F6 touches the server.

## 2. The endpoint

`GET /api/backup/backups/{id}` in `BackupController`.

| Concern | Decision |
|---|---|
| Authorization | `[RequirePermission(Permission.ManageBackups)]`, as every wizard action. Controller-level `[Authorize]` already applies. No permission is added or broadened. |
| Id | Route constraint `{id:guid}`. A non-GUID value does not match the route and is refused by routing (404) **before** the action runs, so no query is made. |
| Lookup | A new `BackupService.FindAsync(Guid id, CancellationToken)`: one `AsNoTracking` read by primary key. It does **not** use or widen the history query. |
| Not found | `404` with the stable body `{ "error": "backup_not_found", "message": "That backup record does not exist." }`. |
| Stored file missing or unusable | The record is returned normally (`200`). The existing preflight stays the authoritative check and reports the failure when the wizard runs. |
| Caching | `Cache-Control: no-store` (as the existing recovery-key response, `BackupController.cs` line 136). |
| CSRF | Not needed: a GET that changes nothing (the existing GETs in this controller take none). |
| Audit | None: a read of metadata the same user can already see in the history list; consistent with the existing GETs. |
| Errors | Through the controller's existing `Run` wrapper (stable codes; no stack or path). |

## 3. The response: a minimal DTO

A new `BackupSourceDto`, deliberately smaller than `BackupRecordDto`:

```
BackupSourceDto(Guid Id, string Kind, string Status, DateTimeOffset StartedAtUtc, DateTimeOffset? CompletedAtUtc,
                string VerificationStatus, bool RestoreProven)
```

These are the fields the wizard needs to name and describe its source (`RestoreWizard.tsx` uses the id and the start time; status and verification let the page say whether the backup can be used).

Excluded on purpose: `FileName`, `SizeBytes`, `Sha256`, `IncludedAssetClasses`, `SchemaMigration`, `AppVersion`, `FailureCode`, `FailureMessage`, `VerificationFailureCode`, `ArchiveDefectCode`, and any storage path. No recovery key, password, passphrase or key material exists on the record, and none is read.

## 4. Client use (F6 row 82)

- `?backupId=` is accepted only when it is a GUID (client check mirrors the route constraint); the page calls `GET /api/backup/backups/{id}` through `encodeURIComponent`. `404 backup_not_found` shows the unavailable explanation with the way back.
- `?archiveRef=` is resolved by finding the exact `ref` in `GET /api/backup/archives`; a value that is not in the list is unavailable. A `ref` is never treated as a path.
- Both, neither, duplicate or malformed parameters: an invalid-source page, with no source-read request and no restore-action request (terms defined in §5.2).
- The route is guarded by `ViewBackupStatus` (the page's guard) and `ManageBackups`; without either client permission the page renders nothing of the source and makes no source-read or restore-action request. The server's `ManageBackups` stays authoritative.
- No secret is ever placed in the URL: the URL carries only the backup id or the archive ref.

## 5. Tests

### 5.1 Backend (`src/Alveara.Api.Tests/BackupApiTests.cs`)

1. **Read:** an administrator (`ManageBackups`) reads a specific backup: `200`, the DTO fields, `Cache-Control: no-store`.
2. **Authorization before disclosure:** each caller without `ManageBackups` (the practice manager with `ViewBackupStatus` only, the front desk, the dentist):
   - requesting an **existing** backup's GUID receives `403` with `required: ManageBackups`;
   - requesting an **unknown valid** GUID also receives `403`, never `404` - so whether a record exists is not disclosed;
   - anonymous receives `401` for both.
3. **Not found:** `ManageBackups` requesting an unknown valid GUID receives `404` with `error: backup_not_found`, and that response also carries `Cache-Control: no-store` (the endpoint is non-cacheable for every response it produces, not only success).
4. **Non-GUID:** a non-GUID path segment receives the routing-level `404` (accepted by the owner; no action is added to return `400`) and the action is not reached.
5. **Beyond the history window:** more than 200 backup records are inserted directly into the isolated test database:
   - every row is a valid row that satisfies the normal schema constraints (no constraint is disabled to seed them);
   - each row has a distinct `StartedAtUtc`, so the oldest and the newest are deterministic;
   - the data stays inside the test's isolated database and is removed by its normal cleanup;
   - the oldest record is returned by id (`200`), while `GET /api/backup/history?take=200` does not contain it.
6. **Exact response allowlist:** the JSON property names are exactly `id, kind, status, startedAtUtc, completedAtUtc, verificationStatus, restoreProven` - nothing else (no file name, size, hash, path, failure text or key material).
7. **Missing stored file:** a record whose stored file is missing or unusable is returned normally (`200`); the existing preflight remains the authoritative failure.

The existing `There_is_no_endpoint_that_restores_over_the_live_data` test stays unchanged and must still pass.

### 5.2 Client (a new `RestoreWizardPage.test.tsx`)

Terms used below: a **source-read request** is `GET /api/backup/backups/{id}` or `GET /api/backup/archives`; a **restore-action request** is any preflight, verification or restore-drill call (`POST .../preflight`, `.../verify`, `.../restore-drill`, `archives/preflight`, `archives/restore-drill`).

- **Refresh and deep link:** `?backupId=` loads the source with one source-read request, `GET /api/backup/backups/{id}`; `?archiveRef=` with one source-read request, `GET /api/backup/archives`.
- **Client permission, each missing combination independently:**
  - `ViewBackupStatus` without `ManageBackups`;
  - `ManageBackups` without `ViewBackupStatus`;
  - in neither case is any source-read request or restore-action request made, and nothing of the source is shown.
- **Parameters:**
  - duplicate `backupId`, duplicate `archiveRef`, both parameter types together, neither, malformed GUID: the invalid-source page; **no source-read request and no restore-action request**;
  - unknown valid backup GUID: **exactly one** source-read request, `GET /api/backup/backups/{id}`, answered `404 backup_not_found`; the existing explanation and the way back; then **no restore-action request** (no preflight, verification or restore drill);
  - an encoded archive reference not present in the authorized archive list: **exactly one** source-read request, `GET /api/backup/archives`; the unavailable explanation and the way back; then **no restore-action request** (no preflight or restore drill).
- No URL produced by the app contains a password, recovery key or passphrase (the parameter is only the id or the ref).

## 6. Runs and cost

- Backend: the backup API test class only (`dotnet test --filter FullyQualifiedName~BackupApiTests`). **Its duration is not measured**, so I will ask before running it. No full backend run.
- Client and walkthrough runs as in the approved F6 plan (the auth or backup walkthrough, run once, duration recorded).

## 7. Risks

- A new read surface: limited to `ManageBackups`, the same holders who can already run the wizard on the record; the DTO is smaller than what history already returns to a broader group.
- Route overlap: `GET backups/{id:guid}` does not collide with the existing `POST backups` or `POST backups/{id}/…` routes.

## 8. Review answers (owner, 2026-11-30)

1. `BackupSourceDto` stays exactly minimal; `FileName` is not added.
2. The routing-level `404` for a non-GUID path segment is accepted; no action is added merely to return `400`.
3. The direct-insert test for more than 200 records is approved, under the constraints in §5.1 item 5.

The unmeasured `BackupApiTests` run still requires the owner's permission, asked when its expected duration is known or immediately before it runs.

## 9. Review round 1 (reviewer, 2026-11-30): CHANGES_REQUIRED, corrected in revision 3

1. §5.2 contradicted itself (every parameter case "made no source request", while an unknown backup id and an unknown archive ref each need one source read). Corrected: the terms source-read request and restore-action request are defined and used consistently; malformed, duplicate, conflicting and missing parameters make neither; an unknown valid GUID makes exactly one `GET /api/backup/backups/{id}`; an unknown archive ref exactly one `GET /api/backup/archives`; neither then makes a restore-action request.
2. `Cache-Control: no-store` is now proven on the `404 backup_not_found` response too (§5.1 item 3).

Approved without changes by the reviewer: ManageBackups authorization; the authorization-before-disclosure tests; the routing-level 404 for malformed ids; the direct primary-key lookup; the minimal DTO without FileName; metadata returned when the stored file is missing; the exact response allowlist; direct seeding beyond the 200-record window; no audit event for this read; the client requirement for both permissions; no server change beyond this endpoint and its supporting DTO, service method and tests.

## 10. Review round 2 (reviewer, 2026-11-30): APPROVED FOR IMPLEMENTATION

Approved scope: `GET /api/backup/backups/{id:guid}`; `ManageBackups` authorization; primary-key `AsNoTracking` lookup; the minimal `BackupSourceDto`; the stable `backup_not_found` response; `Cache-Control: no-store` on success and not-found responses; metadata returned without inspecting the stored file; the client parameter and dual-permission rules; the test plan of §§5.1-5.2.

Conditions: no added fields, broadened permissions, audit behaviour, inspection of backup contents or other expansion beyond revision 3 without another review; the existing live-data restoration guard test stays unchanged and passes; the unmeasured `BackupApiTests` run needs the owner's execution permission before it runs; any implementation deviation or unexpected test result stops for review.

## 11. Implementation note (2026-11-30): test count and the non-GUID 404

- The backend class `BackupApiTests` has **15** tests (12 existing + 3 new), not 18 as said in an earlier report.
- The authorized run (HEAD 06a9932 + the uncommitted row 82 changes; `dotnet test src/Alveara.Api.Tests --filter FullyQualifiedName~BackupApiTests`; 103 s) passed **14/15**. The non-GUID test failed: `GET /api/backup/backups/not-a-guid` answered 200 with the client `index.html`, because the pre-existing client fallback (`Program.cs`, `MapFallbackToFile`) matches unmatched `/api/...` paths when a client build exists. The action was not reached. The run is kept as evidence; no test-database residue was added.
- Owner decision (Option B): the requirement of §2 (a routing-level 404 for a non-GUID) **stays**; the fallback is corrected under `ALV-N027_A4_F6_ADDENDUM_02_API_FALLBACK_BOUNDARY.md` (U-075). The failing test is not changed to accept HTML.
