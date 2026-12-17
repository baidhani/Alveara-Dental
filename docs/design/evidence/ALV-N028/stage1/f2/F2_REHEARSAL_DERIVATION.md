# ALV-N028 Stage 1 R02: F-2, the populated migration rehearsal (S2-G): derivation and acceptance

Owner decision D3 (Option A, contract R01 review): a real populated rehearsal, proven before the freeze. This record says how every expected value was derived,
what the harness proves, how it was shown to fail when it should, and what the acceptance run produced. It is tool validation, not Stage 2 evidence: in Stage 2
the same harness runs again as step G of window 1 on the frozen candidate.

| Part | Where |
|---|---|
| Harness | `scripts/stage2/Invoke-MigrationRehearsal.ps1` |
| Pure checks, CLI | `scripts/stage2/rehearsalChecks.mjs` |
| SQL (phases, snapshot, postconditions, later use, schema dump) | `scripts/stage2/rehearsal/` |
| Expectations | `docs/design/evidence/ALV-N028/stage1/expectations/G-rehearsal.json` |
| Self-test (negative controls) | `tests/stabilization/migration-rehearsal.test.mjs` (6 tests, part of R-2) |
| Acceptance evidence (sanitised) | `docs/design/evidence/ALV-N028/stage1/f2/run-3/` |

## 1. Baseline and milestones

- **Baseline:** `20261029043602_AddReportBaselines`, migration 61 of 106, the schema of commit `115821d`.
  - The harness proves first that the 61 baseline migration files are unchanged since `115821d` (`git diff`), so building the baseline with today's migrator gives that commit's schema.
- **Head:** `20261213204153_RepairMergeGuardDrift` (106).
- **Phase A** (`phase-a-baseline.sql`) runs at the baseline.
- **Phase B** (`phase-b-before-u108.sql`) runs at `20261211161237_AddLateArrivalAndNoShow`, the last migration before the three preflight migrations (`AddStaffCreateRequestHash`, `AddHistoryRecordSequence`, `RepairMergeGuardDrift`).
  - It writes what only existed between ALV-N035 and U-108: a staff member created through the ALV-N035 flow, before a request fingerprint was stored.

## 2. The data and its invariants

All data is synthetic: invented names, fixed identities. Each row's Id carries its phase: `A0000000-` for phase A, `B0000000-` for phase B, `C0000000-` for the later use. The self-test checks every inserted Id against its prefix.

**No guard or trigger is disabled.** Every row passes the constraints and triggers of its milestone, as the application of that time would have written it. Where a guard refused a first attempt during development, the data was changed, not the guard (§5). An example is 51126, which refuses a payment that would leave an account negative.

**Phase A** (each block in the script names the ledger row that needs it):
- 1 practice, location, operatory and appointment type.
- 4 accounts:
  - a profile-less Administrator, who becomes the Deployment Administrator;
  - an Administrator with a profile;
  - a front desk user;
  - a dentist.
- 3 staff profiles and 1 provider profile ("General dentistry").
- 3 patients, each with a distinct creation second and with the values Sex `female`/`M`/NULL and State `Texas`/`tx`/`CA`.
- 2 appointments (one past and completed, one future) with their Created events, and 1 blocked time.
- 1 open manual follow-up task with 3 events.
- 1 legacy treatment plan (L042, ALV-N023 brief 4.4 path 1), written as the product wrote it before ALV-N023:
  - a draft encounter with an active diagnosis and a local procedure with its first version;
  - a proposed plan with one item and two state rows: Accepted, then Scheduled with a planned date (the pre-N023 "Scheduled" without an appointment);
  - the old-format system task `unscheduled:{item:N}:1`, closed by the system with "The treatment has been scheduled.".
- 3 `followup.due` notifications (unread, read, hidden) and 3 audit rows.
- 1 billing account: an opening Adjustment of +40, a Payment of −40, and two receipts for that payment.

**Phase B:** a hygienist account with a temporary password that must be changed, and its profile "Jordan Q. Specimen" with the ALV-N035 fields.

**Field snapshot** (`snapshot.sql`):
- Every phase-written row, grouped by table and phase, is hashed over every baseline column.
- Some columns are left out deliberately, and each has its own postcondition instead:
  - RowVersion;
  - `Patients.Sex` and `Patients.State`, which `AddPatientCountry` normalises;
  - `ProviderProfiles.Specialty`, which `CodeProviderSpecialties` replaces.
- The snapshot is compared at every stage:
  - after phase B: 28 groups and 47 rows unchanged across the 42 migrations between the milestones; only the two phase-B groups are new;
  - after the upgrade, the restore, the preflight round trip, the refused rollback and the reapply: 49 rows, every one unchanged.

## 3. Transformations and postconditions

Every expected value in the SQL files is a literal derived from the migration that produces it. None is read back from the database.

During development, a read-only probe at the phase-B milestone (`-Scope Populate -ProbeSql`) confirmed the code-derived values before they were written down.

**After the upgrade: `postconditions.sql`, 39 checks (minimum 30)**

| Ledger | Migration and transformation | Expected |
|---|---|---|
| L050 | `AddPatientMrn`: MRN = seconds since 0001-01-01 of the creation time; all distinct, so no collision step; archived once | 63926532001 / 002 / 003; archive 3 matching rows |
| L050 | `AddPatientCountry`: Country US; Sex and State through the case-insensitive map; an unknown value kept; one SystemNormalized history row per change, by nobody | Female / M / NULL; TX / TX / CA; 3 history rows |
| L059 | `AddAccountKindSetupTokensAndPracticeOwner`: the single profile-less Administrator becomes AccountKind 1, audited; no owner designated | `rehearsal.deploy:1`; 1 audit row; 0 owners |
| L084, L087 | Temporary-password expiry, forced enrolment, MFA recovery: none invented for legacy accounts | 0 / 0 |
| L084 | `CodeProviderSpecialties`: "General dentistry" becomes GEN, no custom text, audited | GEN / NULL; 1 audit row |
| L079 | `IndexRecallPlanAudit`: EventType and EntityType nvarchar(100), collation kept; index present | 100 / SQL_Latin1_General_CP1_CI_AS; 1 |
| L097 | `AddPracticeSetupProgress`: no row for an existing practice (read as NotStarted) | 0 |
| L101 | `AddStaffProfileFields`: legacy names not derived; DisplayName index not unique | 0 / 0 |
| L111 | `AddConfirmationReminders`: defaults; opening days Monday to Friday from 08:00, weekend closed; no reminder notifications created | 1/1/1/1/1; seven-day string; 0 |
| L116 | `AddLateArrivalAndNoShow`: automatic no-show and fee off, thresholds 10/30, no amount; nothing late, automatic or charged | 0/0/NULL/10/30; 0 |
| L042 | `AddTreatmentPlanItemAppointmentLinks` ("No existing row is changed"): no link invented for the legacy Scheduled item; the old closed task keeps its key, status and system closure; the upgrade creates no task (the v2 follow-up is the recall job's, S2-B `UnscheduledTreatmentJobTests`) | 0; `Completed/unscheduled:…507:1/1`; 1 task |
| L046 | `AddReceiptReplacementAndPayerEligibility`: two earlier receipts kept, neither marked as a replacement | 2/0 |
| L027, L106 | No calendar label, replacement, fingerprint or cancel category invented | 0 / 0 |
| L078 | Notification visibility kept | unread, read, hidden |
| P29 | `AddStaffCreateRequestHash`: every earlier profile has a NULL fingerprint (so a replay of its key is refused as unverifiable, 409); check present | 4 NULL; 1 check |
| P24 | `AddHistoryRecordSequence`: earlier history is not numbered; the sequence and 3 triggers exist | 3 NULL; 1/3 |
| P25 | `RepairMergeGuardDrift`: stand-aside present in `TR_Notifications_Guard`; the 7 scope columns listed in their triggers (the migration's `ScopeColumns`) | 1; 7 |
| L013 | The kind check accepts `staff.inactivation_failed` | 1 |

Also after the upgrade:
- **Schema:** equal to a fresh database migrated straight to head, by `schema-dump.sql`, which canonicalises system-generated names. Each dump has 3,200 lines, with the same canonical hash after the upgrade, the round trip and the reapply (`run-3/schema-dump-sha256.txt`).
- **Application start:** the API (the chain host build, real clock, Test environment, no test support) starts on the upgraded database and reports setup mode Normal and health 200.

**After the preflight round trip: `postconditions-preflight-down.sql`, 8 checks**
- The three preflight migrations are rolled back to `AddLateArrivalAndNoShow`. Each Down removes exactly what its Up added:
  - the fingerprint column and its check;
  - the RecordedSequence columns, triggers and sequence, with the 3 history rows kept;
  - the stand-aside and the 7 scope entries, with the 4 triggers still present.
- Applying them again gives the fresh head schema and the unchanged snapshot.

**After the refused rollback and the reapply: `postconditions-reapplied.sql`, 3 checks**
- The later-use grant is still there, exactly once, with its audit row.

## 4. The guarded refusal, derived from the migration contract

All 45 migrations after the baseline were surveyed, head first, for a guarded Down (one that THROWs on data it would destroy):
- Three are unguarded: the three preflight migrations, which hold no data of their own.
- 20 are guarded, each refusing only on data its own feature creates. The error numbers are 51324, 51323, 51321, 51320, 51310, 51308, 51306, 51304, 51302, 51300, 51296, 51293, 51290, 51286, 51285, 51284, 51281, 51280, 51276 and 51275. The list of each one's guarded data is in the R02 contract, §3.11.

The data written before the upgrade is legacy data that none of those features created. **So a rollback of the populated database to the baseline should succeed, and it does:** negative control 2 below rolls all the way back with exit 0.

A real rollback refusal therefore needs real use after the upgrade:
- `head-use.sql` records what the product does when the Deployment Administrator grants the practice manager permission to manage the sign-in presentation. It writes an `AccountPermissionGrants` row plus an `AccountPermissionGranted` audit row (EntityType `UserAccount`), as `AccountPermissions.GrantAsync` writes them.
- `20261112210440_AddLoginPresentation`'s Down refuses with **51276** while any such grant exists.
- The expected outcome is therefore:
  - every migration after `AddLoginPresentation` is rolled back first (none of their guards has data to protect);
  - the rollback then stops with 51276;
  - history is left at 63 migrations, ending with `AddLoginPresentation`;
  - the snapshot is unchanged.

`checkRefusal` requires a non-zero exit and exactly one SQL error number, and that number must be the expected one. Reapplying to head then restores the fresh head schema and keeps the grant.

## 5. Safety, names and cleanup

- **Names:**
  - databases are `AlveraRehearsal_<8 hex>` with `_fresh` and `_rb`;
  - every database call checks the name against `^AlveraRehearsal_[0-9a-f]{8}(_fresh|_rb)?$`;
  - only databases the run created itself are dropped, in `finally`, and the run then proves none is left.
- **Storage:** data files are under `Test-Data\Database`, with RCSI and snapshot isolation as the product setup sets them.
- **Untouched:** Dev-Data, the development database and production. The pinned instance is `.\SQLEXPRESS`.
- **Backup identity:** a COPY_ONLY backup with CHECKSUM is verified with RESTORE VERIFYONLY, and its HEADERONLY and FILELISTONLY are read. Its backup set id is recorded in the run record, and the copy is restored as `_rb`. Everything in step 6 runs on that restored copy.
- **Key ring:** the application check's Data Protection key ring is deleted at cleanup. `SecretScan.mjs` now flags such a file (`dataprotection_key`) as secret material.
- **Raw output stays private:** raw logs, the `.bak` and `app/` stay in the run folder and are not committed. `run-3/` holds the run record and the dumps, which contain no credentials, user or machine names (secret scan: 14 files, 0 hits).

## 6. Proven to fail when it should

**Unit negative controls** (`migration-rehearsal.test.mjs`, in R-2):
- History: missing, extra and swapped migrations.
- Snapshot: changed field, lost row, missing or new group, a group changed without being allowed, an empty earlier snapshot.
- Schema: missing column, changed definition, too-small fresh dump.
- Invariants: wrong value, missing row, too few, duplicate, malformed line, SQL error.
- Refusal: rollback succeeded, other number, no number, two numbers.
- Consistency: the SQL files against the expectations and the Id prefixes.

**Harness negative controls** (real runs, expectations copies changed outside the repo):

| Control | Change | Result |
|---|---|---|
| 1 | `errorNumber` 51275 instead of 51276 | REHEARSAL FAIL at the guarded rollback ("refused with 51276, expected 51275"); exit 1; cleanup dropped all three databases |
| 2 | `useScript` changed to a read-only script (no later use) | REHEARSAL FAIL: "the rollback succeeded: the guarded Down did not refuse"; exit 1; cleanup complete |

## 7. Development history

The development runs (`-Out ...\alv-n028-f2-dev\`) were short routine checks of about 1.5 minutes each.

| Runs | Failure | Fix |
|---|---|---|
| p1–p4 | sqlcmd flag conflicts (`-W`/`-y`, `-h`/`-y 0`) | `-y 0` only; checks skip header lines |
| p1–p4 | 51126 refusing a payment that would leave the account negative | opening Adjustment first |
| p1–p4 | a column a later migration drops (`Specialty`) | taken out of the snapshot and checked as a postcondition |
| p1–p4 | snapshot "allow" too weak | per-phase groups |
| d1 | the upgrade check expected EF to print the migrations it applied, but the tool's logging is filtered | the applied set is now proven from the history table before and after (each migration once, by its key) |
| d2 | values containing the line separator `|` | `/` inside values; the self-test now forbids `|` in a value |
| d3, d4 | collation conflict in the schema dump | the `*_desc` catalog columns are converted to the database collation; names already are in it |

- **p5:** Populate scope PASS.
- **d5:** Full PASS.

## 8. Acceptance

| Run | Folder (private) | Harness | Result |
|---|---|---|---|
| run-1 | `C:\.alvera-data\Test-Data\Temp\alv-n028-f2-accept\run-1` | before the key-ring cleanup | PASS (Full), 90 s; superseded because the harness changed after it (its key ring was removed by hand) |
| run-2 | `...\alv-n028-f2-accept\run-2` | final harness, before the L042 plan fixture | PASS (Full), 91 s, exit 0, 36 + 8 + 3 postconditions; superseded because the fixture grew (its evidence was committed in 877917a and replaced by run-3) |
| **run-3** | `...\alv-n028-f2-accept\run-3` | final, with the L042 plan fixture | **PASS (Full), 92 s, exit 0**; all 12 steps PASS; 39 + 8 + 3 postconditions; 28 snapshot groups, 49 rows; refusal 51276 at `AddLoginPresentation`; backup set `D5F17BC9-C0D4-4674-B0D8-F340EF131B05`; cleanup dropped `AlveraRehearsal_6f96ae14`, `_fresh` and `_rb`; secret scan of the whole folder: 42 files, 0 hits |

The plan's step G is recalibrated from these runs (90, 91 and 92 s, and 97 s inside the representative driver window): 2 minutes estimated, 10-minute cap. It requires the line `REHEARSAL PASS (Full)` and forbids `REHEARSAL FAIL`.

The 45-minute allowance was not needed: no single run exceeded 97 seconds.
