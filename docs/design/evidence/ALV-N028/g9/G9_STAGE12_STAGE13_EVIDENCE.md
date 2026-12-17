# ALV-N028 G9 - stage 12 and stage 13 evidence (reports; permissions and audit)

Session CC-20261123-q4vn, 2026-12-13. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

The chain clock stays at 22:40 practice time on 2026-01-15 (from S09.0160). No product change was made in either stage.

## Stage 12 (`src/alveara-client/chain/stage-12.spec.ts`, S12.0010-S12.0040, BUILT)

| Step | Source | What it proves |
|---|---|---|
| S12.0010 | 12.01 | Each role's report groups on the Reports page and on the API (200 for what it holds, 403 otherwise): frontdesk1 Operational, billing1 Financial, dentist1 Clinical, manager1 and the admin all four; hygienist1 and assistant1 get the "You don't have permission" page. One report per group loads with data, and an empty range shows "Nothing to report". |
| S12.0020 | 12.02 | Production (charge count, gross, reversed, net) and collections (payment count, received, reversed, net) for 2026-01-15 equal sums taken from every patient's ledger; both reconcile with the whole ledger. The schedule report's totals and day rows for January equal the calendar (every status). The collections screen shows the received total. |
| S12.0030 | 12.03 | A range with no data is 200 with `noData` and zero totals (schedule, production, collections, completed procedures); a reversed range is 400 `invalid_range`, and the screen says "The first date must not be after the last date." |
| S12.0040 | Step 152-154 | As admin: before a baseline every metric is `no_baseline` with no change. Refusals store nothing: no key, no name, reversed range, a period that is not over (`period_not_complete`). "First week" (2026-01-05 to 2026-01-11) is saved (201); the same request again returns the same baseline (200); the same name and period with a new key is 409 `baseline_exists` (F-216); exactly one stored. The comparison shows a change only where it is comparable; the screen says "No change shown" for the others, carries the causation note and calls nothing an improvement, after reload. |

## Stage 13 (`src/alveara-client/chain/stage-13.spec.ts`, S13.0010-S13.0190, BUILT)

"The matrix" is what the server holds now (each account's `GET /api/auth/permissions` and the admin's `GET /api/permissions/effective`, compared with each other), because earlier stages changed the policy and put it back.

| Step | Source | What it proves |
|---|---|---|
| S13.0010 | 1.07 | For all seven roles the side menu equals the frozen menu list (copied from `moduleRegistry.ts`) filtered by what the account holds. |
| S13.0020 | 1.08 | frontdesk1 at `/admin/audit-log` and `/admin/users` gets the denied page naming the permission in words; the API is 403 `permission_denied`. |
| S13.0030 | 1.09 | 51 permissions guarded by `[RequirePermission]` are each probed for all seven roles: an allowed role never gets 403 `permission_denied`, a refused one always does and the refusal names the permission; no 5xx. The two matrix views agree for every cell. |
| S13.0040 | 2.15 | billing1 and assistant1 see exactly the patient tab groups and sub-tabs the matrix allows. |
| S13.0050 | 4.07 | frontdesk1 and billing1: Alice's safety, encounters and diagnoses are 403 `permission_denied`; the Safety and Clinical notes addresses show the denied page. |
| S13.0060 | 7.12 | frontdesk1's fee revision is 403 and changes nothing; the catalog says "You can read the catalog but your role cannot change it." with no Add button. |
| S13.0070 | 10.05 | Break-glass without a reason is 400 `break_glass_reason_required`; with a reason it opens the message; both attempts are audited (two attempted, one refused, one succeeded); manager1 and dentist1 are 403. |
| S13.0080 | 11.12 | frontdesk1 gets the denied page on the merge, import and export screens and 403 naming the permission on their API. |
| S13.0090 | 12.04 | hygienist1 and assistant1 are refused the schedule report on the API and the page; frontdesk1 sees the schedule report (F-158) but not production. |
| S13.0100 | 13.01 | The audit log holds sign-ins, patient registrations and document imports, each with the actor's name and a time; no patient name or file name appears in their text (F-149, F-214). |
| S13.0110 | 13.02 | Event types are listed; an event-type filter returns only that type, newest first; `take` returns the newest rows; a time range bounds the rows; a range with nothing is empty. The page size is clamped to 1-500 (documented in `AuditLogReader`), not refused. |
| S13.0120 | Part G section 1 | Every route left off a role's menu shows the denied page naming its permission (routes with a choice of permissions show the denied page). |
| S13.0130 | Step 116 | billing1's tabs equal the matrix; its billing tab opens. |
| S13.0140 | Step 117 | manager1's delegations are ImportDocuments only, listed with one Allow/Stop button per delegated role; no matrix editor; the delegation rules are 403 for manager1. |
| S13.0150 | Step 118-119 | Stage 10's stop and allow are in the audited history with their reasons, by manager1; a delegated grant without a reason or without confirmation is 400 and changes nothing. |
| S13.0160 | Step 128-131 | "Revise test" plan: adding a procedure is a revision; one acceptance; Decline all pending declines only the unanswered procedure (count 1), never the earlier answer, and is refused 409 `nothing_unanswered` when none remain; a decline needs a reason; answers changed both ways are all kept in the plan history with actor and time (F-190) and are not revisions; the audit rows (one per answer) carry the reference code, item number and code, the actor, and never the plan title (F-192, DR-7). |
| S13.0170 | Step 148-150 | The admin's matrix equals what assistant1 and manager1 hold; their prescription permissions answer as the matrix says; assistant1 is refused the matrix page; the composer is read-only for assistant1. |
| S13.0180 | Q-5cl | (A) manager1's matrix change is 403 and a grant outside the delegation is 403 `delegation_not_allowed`. (B) PD-24: manager1 holds no clinical reading, lists only the insurance card, and every clinical document's details and content are 404 `document_not_found`. |
| S13.0190 | L1147 | The same through the screen: manager1's permissions page has the import card and no editor; the Documents tab lists only the card; the office-manager document defaults hold. |

## Differences from R05 (later approved decisions win)

1. **Bulk decline (S13.0160):** R05 step 129 expects "Decline all pending" on a partly answered plan to be refused (F-189). Owner decision DR-4 (ALV-N023) replaced that: bulk answers apply to unanswered procedures only, report the number changed, and are refused only when nothing is unanswered.
2. **Component Showcase (S13.0010):** R05 1.07 says it is absent outside development. The chain serves the client from the development server, so it is present in every menu here; its absence from a production build is the client's own `modulesFor(false)` unit test (PKG-14).
3. **Matrix probe (S13.0030):** R05 1.09 asks for every cell. 51 permissions are guarded by an attribute and are probed for every role. Eleven are checked inside services or screens and are not probed: ManageMfaPolicy, VoidForms, UpdateVisitFlow, UpdateChairsideFlow, ViewSafetyIndicator, ReceiveDocumentNotifications, CompleteOwnStartedVisit, ReassignAppointmentProvider, CollectPayments, ViewMessageAuditContent (proven in S13.0070; a refused break-glass is itself audited, so it is not used as a probe), ImportDocuments (a multipart upload; proven in S10.0130). Their cells are compared between the two matrix views.
4. **Audit paging (S13.0110):** an out-of-range page size is clamped (documented), not refused.
5. **Reports (S12):** totals are compared with sums taken from the accounts and the calendar, not hard-coded amounts. The baseline steps run as admin (R05) and use a finished period before the chain day.

## Runs

| Run | Id | Stages | Result |
|---|---|---|---|
| 53 | d6d297e2 | 0-12 | S12.0010 read the Reports page before it had drawn; it now waits for the groups (and the denied page for roles without reports) |
| 54 | 53ff779c | 0-12 | PASS 176 |
| 55 | c912aa9e | 0-12 | S03.0120: the calendar's request got no response (U-096 recurrence) |
| 56 | ab51e1f2 | 0-13 | stages 0-12 pass; S13.0070 expected `reason_required` (the product says `break_glass_reason_required`); exit 2: titles named F-158, F-190, F-192, which are not in the register (removed from the titles) |
| 57 | 9d570c68 | 0-13 | S13.0110 expected a 400 for `take=0` (clamped, documented) |
| 58 | 270aed39 | 0-13 | S06.0090 and S13.0120: `ERR_CONNECTION_TIMED_OUT` to the Vite dev server (U-096) |
| 59 | e7c39c4b | 0-13 | S10.0030: `ERR_CONNECTION_TIMED_OUT` (U-096); S13.0150 failed as a consequence (stage 10's delegation step was skipped) |
| 60 | 04f6a6ac | 0-13 | **PASS 195, FAIL 0, exit 0, 20.8 min** |
| 61 | d2d0afcb | 0-13 | **PASS 195, FAIL 0, exit 0, 20.8 min (confirmation)** |

## U-096 (open, assigned to the ALV-N028 Stage 2 watch)

Four failures in runs 55-59 had one cause: the browser's connection to the Vite dev server on localhost:5173 timed out (`ERR_CONNECTION_TIMED_OUT` or no response), for proxied API calls and for the app's own module files. Each failed step passes in other runs and nothing in them changed. The traces are preserved under `scratchpad/g9/u096-dev55/`, `u096-dev58/` and `u096-dev59/` with their SHA-256 sums in U-096. The cause is not established. No check was loosened. Whether to investigate the harness before the qualifying run is the owner's decision.

## Checks

- `node scripts/chain/ChainManifest.mjs --check-specs`: clean.
- Both specs type-check under strict TypeScript.
- This file holds no credentials or clock tokens.
