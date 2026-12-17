# ALV-N028 G9 - stage 14 evidence (backup and restore)

Session CC-20261123-q4vn, 2026-12-13. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

No product change was made. Stage 14 is the last stage. Two development runs of stages 0-14 are recorded below.

## Owner decision (2026-12-13): Option A, with safeguards

R05 13.06 says "Restore the SQL checkpoint from E10 and sign in". It cannot be built as written, for two reasons:

- The runner takes the E10 checkpoint after Playwright ends, and E10 asserts that no restore happens.
- The product has no in-place restore. Its restore drill (`/api/backup/backups/{id}/restore-drill`) restores into a separate, isolated target and never touches the live data.

The owner chose **Option A**: a harness restore of a checkpoint taken inside the run. The safeguards are listed below with where each one is enforced.

| Safeguard (owner) | Where it is enforced |
|---|---|
| Restore only the verified checkpoint of the current, isolated synthetic chain database | `Invoke-ChainCheckpoint` takes a COPY_ONLY backup with CHECKSUM, then runs `RESTORE VERIFYONLY`. It reads the content before and after the backup (they must be equal; at most 3 tries) and records the backup set id and SHA-256. `Invoke-ChainRestore` refuses when no checkpoint was taken, or when the request names another checkpoint or backup set. |
| Validate the database name, backup identity and run-owned paths before restoring | `Assert-ChainDatabase` and `Assert-RunOwnedPath` (the checkpoint file and every live database file) run first. Then `CheckpointRestore.mjs --identity` checks the following. The target is this run's `AlveraChain_<run id>`. The header names the same database and backup set and is COPY_ONLY. The file's SHA-256 is unchanged. Every file the backup would write is a live file of this database inside the run folder. `RESTORE VERIFYONLY` runs again. |
| The restore is the final state-changing operation of stage 14, never an automatic recovery from a failure | There is no automatic restore. The runner restores only on `restore.request`, only while its own API is stopped, and at most once per run. The attempt is counted before it starts, so it is never retried. Stage 14 runs serially, so an earlier stage 14 failure skips the restore step. After the restore, S14.0030 and S14.0040 only sign in and read. One caveat: the product's own hosted services run again after the restart. That is product behaviour, not a test step. The runner compares the content before the API starts. |
| Preserve the injected clock across the restart | The restart uses `start.request {"clockUtc"}` with the time read before the stop. The ack and `/api/chain/clock-mode` both report 2026-01-16T04:40:00Z after the restart. |
| Verify record contents, row counts, snapshot settings, sign-in and orphan reporting | The runner compares all 151 tables (rows, `CHECKSUM_AGG` and the sum of `BINARY_CHECKSUM`) with the checkpoint before the API starts. Through the product, the test compares patients, Alice's and Daniel's ledgers, the documents, document rows, the file references and the accounts. `sys.databases` reports both snapshot options on, and `restorehistory` counts exactly 1. Fresh sign-ins of the admin and billing1 work. The orphan report is checked in S14.0040. |
| Preserve the pre-restore evidence | The evidence folder keeps these files: `checkpoint-stage9.json` with its content and try files; `checkpoint-stage9-records.json` (the product's view at the checkpoint); `s14-pre-restore-records.json` (the product's view just before the restore, plus the write-time alignment); `pre-restore-content.json`, `post-restore-content.json`, `restore-identity-*.json` and `restore-record.json`. |
| Distinguish the harness operation from the product's non-destructive restore drill | This is stated in the header of `stage-14.spec.ts`, `ChainCheckpoint.ps1` and `CheckpointRestore.mjs`, and in this file. The product's restore drill is not exercised by the chain. |
| Production restore stays in ALV-N013 | Nothing was added to the product. |

**E10 change.** E10 used to require zero recorded restores. Its before-snapshot now carries `requestedRestores`, which is 0, or 1 after this restore. E10 holds only when the recorded restores equal that number, and still fails for a restore during its own checkpoint. Unit tests in `tests/stabilization/e10-invariant.test.mjs` cover both cases. The step title now reads "no restore invoked by the checkpoint".

## Steps (`src/alveara-client/chain/stage-14.spec.ts`, plus S09.0180)

| Step | Source | What it proves |
|---|---|---|
| S09.0180 | CP-14 (owner decision 2026-12-13) | At the end of stage 9, before any document is imported, the runner takes the verified COPY_ONLY checkpoint of this run's database. The ack names this database, the backup set and the SHA-256, with snapshot options on. What the product shows is identical before and after the checkpoint, and it is saved as evidence. |
| S14.0010 | 13.03 | At first there is no backup and no recovery key. The status panel says "Last successful backup: none yet", the history says "No backups yet", and "No recovery key is set up" is explained. "Run backup now" is disabled. The API refuses a backup with 409 `recovery_key_required` and records no failed attempt. |
| S14.0020 | 13.04 | Recovery key: see "Recovery key and the trace" below. The test notification is delivered. "Run backup now" on the screen gives 201 Succeeded, and the status and the history name that backup. The backup covers the database, deployment configuration, documents, login backgrounds and keys. **Failure (PD-25, F-152):** the destination is set to a folder inside the run, and that folder is then replaced by a file. The next backup from the screen is 500 `destination_unavailable`, and the screen says "The most recent backup FAILED"; the earlier success stays the last success. An unacknowledged BackupFailed alert exists, delivered on both channels. Every enabled administrator holds it in the inbox as Urgent: the recipient count equals the active Admin accounts, and the admin's unread backup alerts grow by one. The administrator banner shows "A backup failed" and the System Status note. frontdesk1 sees no banner. The durable notification record says Delivered. The destination is then reset to the default, and a later backup succeeds and clears the latest-failed state. |
| S14.0030 | 13.06 | Before the restore: Alice has 8 documents and 8 stored files were added after the checkpoint (the evidence is saved). The API is stopped and the runner restores the checkpoint; its identity check and its content comparison pass (151 tables, no problems), and exactly one restore is recorded. The API restarts at the preserved injected time. After fresh sign-ins: patients, ledgers, documents (none for Alice), document rows, file references and accounts equal the checkpoint. Both snapshot options are on. Every stored file is still on disk. |
| S14.0040 | Step 161 / 13.06 | Document storage counts the checkpoint's documents (0). The orphan report lists **exactly** the stored files that nothing points to and that are older than an hour: the 7 files stored after the checkpoint, each shown on the screen. The control file, newer than the practice clock, is not listed (the one-hour rule). The screen's note explains what is counted. |

### Orphan rule and the injected clock

The product lists a stored file only when its write time is more than an hour before the **practice** clock (`DocumentIntegrityService.OrphanGracePeriod`). The chain clock is injected (2026-01-16T04:40Z), while the files carry the machine's real write time (December 2026), so under the injected clock no file would ever be listed. This is an artefact of the test clock, not a product defect.

Moving the clock forward about 11 months was rejected. The follow-up reminder, confirmation reminder, late/no-show and session-expiry services would then have changed data after the restore. Instead, before the restore, the test sets the write time of 7 of the 8 files stored after the checkpoint to two hours before the injected time, and records each original time in `s14-pre-restore-records.json`. It leaves one file untouched as a control, which proves the one-hour rule. All changes stay inside this run's folder.

### Q-5cx answered

The manual pass counted 10 files on disk but saw 8 listed. The chain reproduces the same shape: 10 files on disk, of which 7 are listed, 1 is the control (newer than an hour), and 2 are in the `imports` subfolder (patient-import files). The report counts only files directly in the documents folder whose names look like a stored file, as the screen says. Every file on disk falls into exactly one group.

### Recovery key and the trace

`POST /api/backup/recovery-key` returns the private key and its passphrase once. A failure trace records every response its browser context saw. So the test sends this one request directly to this run's loopback API, using the admin's cookies and anti-forgery token, outside the traced context. Only these facts leave the helper: the status, that a key and a passphrase were returned, `Cache-Control: no-store`, and the fingerprint. None of the evidence files of run 62 contains key material, a passphrase or the control token (scan of every `.json` and `.jsonl` file).

## Runs

| Run | Id | Stages | Result | Minutes |
|---|---|---|---|---|
| 62 | 4ea00efcb76d4fbeae21093fa2354570 | 0-14 | PASS 204 (192 Playwright + runner steps; CHECKPOINT, RESTORE, E10 and CLEAN pass) | 21.8 |
| 63 | 7504146beb2e454b95d9a29fc84e4205 | 0-14 | PASS 204 (same steps; restore 151 tables equal; same orphan grouping 10 on disk, 7 listed, 1 control, 2 in `imports`) | 21.7 |

## R05 differences

1. 13.06 restores a checkpoint taken at the end of stage 9 (S09.0180), not the E10 checkpoint (owner decision 2026-12-13, Option A).
2. The write times of the files stored after the checkpoint are aligned to the injected clock before the restore, as explained above.
3. F-152 is proven in S14.0020 but is not named in its title, because it is not in the tracked-exception register.

## Later corrections (2026-12-13)

**E10 race (found in development run 64 `7df2cf18`).** E10 failed by one row in each of AuditLogEntries, BackgroundJobEffectReceipts and FollowUpTaskEvents. After the stage 14 restore, the database is back at stage 9, and the product's follow-up reminder service correctly processed a reminder that was due again. It did so while the API was still running during E10's two snapshots; runs 62 and 63 escaped only by timing. The runner now stops its own API after Playwright ends and before E10 measures, so E10 checks only what the backup does. E10's rules are unchanged. Development run 65 `b8dc5d32` passed 204.

**Online COPY_ONLY proof (owner condition 2026-12-13).** R05's online-backup proof stays on the stage 9 checkpoint (S09.0180), which is taken while this run's API and client are serving. The runner records, and S09.0180 asserts, five facts. Both the API (5072) and the client (5173) were listening when the backup started and when it ended. SQL Server's backup history (`msdb.dbo.backupset`) marks that backup set as COPY_ONLY. The differential base did not move. The live content was unchanged across the backup. Runs 66 and 67 recorded all five as true.

**U-096 mitigation.** The chain browser now uses `http://127.0.0.1:5173` and the dev server listens on `127.0.0.1` (see U-096). The stage 14 recovery-key helper now reads the cookies of the page's own origin.

| Run | Id | Stages | Result | Minutes |
|---|---|---|---|---|
| 64 (diagnostic, network log) | 7df2cf1892ac4a009668a3727e4e82dd | 0-14 | 203 PASS, E10 FAIL (the race above); 1 connect timeout to [::1]:5173 in 9,161, not failing a step | 22.1 |
| 65 | b8dc5d3221294032a02c4d378c853548 | 0-14 | PASS 204 (API stopped before E10) | 21.5 |
| 66 (IPv4, network log) | 87d54b8a781b440fa95b908cc631fb36 | 0-14 | PASS 204; 9,245 connects to 127.0.0.1:5173, no connect error | 22.1 |
| 67 (IPv4, network log) | 4150aa4b01224d70921a4d2c16cd75a1 | 0-14 | PASS 204; 9,214 connects to 127.0.0.1:5173, no connect error | 22.1 |
