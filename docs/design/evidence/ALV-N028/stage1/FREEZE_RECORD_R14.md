# ALV-N028 Stage 1 freeze record, revision 14 (U-132 follow-up history order fixed)

**The candidate is the commit that adds this file.** Its parent is `a51eaf780842e12620c0f181a5dc0fed560efb9a`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `92bb4e0aa4544276521d7c355906287ceb4804e5` (`FREEZE_RECORD_R13.md`).
  - Its Window 1 run `20261215-063149-w1-83ba1d21` passed 56 of 56 (W26 included).
  - Its Window 2 run `20261215-070954-w2-cca617c3` passed W01 to W24 and stopped at W25 test 3: the follow-up history showed "Next follow-up created" before "Completed by". Browsers and leak inventory unchanged. All evidence kept; failure copy in `alv-n028-f3-proof\r13-w2-w25-failure\`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R13.md` are kept unchanged.
- **Authority:** owner approvals of 2026-12-15 (U-132 diagnosis, the fix, the pin; no further review required for the pin). Windows 1 and 2 rerun in full because the API changed; Window 3 needs separate approval.

## Defect (U-132, linked to U-123)

`FollowUpService` added several history events of one write (completion: Completed, then Next follow-up created; a multi-field edit: Edited, Reassigned, Due changed) in one save. EF Core orders same-table inserts by primary key (a random id); `RecordedSequence` is the column default `NEXT VALUE FOR HistoryRecordSequence`, issued in statement order. Diagnostic (temporary test, never committed; `alv-n028-f3-proof\u132-diag\`): 2 x 40 completions, 15 of 40 out of order each time, sequence order equal to id order 40 of 40, SQL captured. Allocation and retrieval correct; persistence order at fault. Document status history and external-case history save one event per save: not affected.

## Change (commit `6476784`)

- `FollowUpService.SaveAsync`: with several events, the first save carries the task change, audits, any recall task and the first event (row-version and duplicate-recall checks unchanged there); each later event follows in its own save, in order, inside one transaction (completion: its existing transaction, which also covers due-notice reads; edit: one opened here). One event: one save, as before. Internal `NewEventId` test seam.
- No schema, sequence, trigger, append-only, timestamp or existing-row change.
- `FollowUpHistoryOrderTests` (6). `B.json` re-frozen: 7,629 cases / 4,737 methods (+6, none removed); contract counts and the C1 evaluator test updated; one R-2 identity renamed (163 identities, equal to the run).
- Pin (commit `a51eaf7`): `FollowUpService.cs` added to `authorizedProductExceptions` by committed sha256.

## Verification

Evidence: `alv-n028-f3-proof\u132-fix\` and `r14-checks\`.

- **Negative control** (old single-save persistence, temporary, never committed): 4 of 6 new tests fail with the order exactly reversed (`negative-control.log`).
- **Fixed build:** FollowUpHistoryOrder + HistoryRecord 15/15; other FollowUp tests 88/88 and 50/50 (153 in total).
  - Deterministic order: event ids sorting in reverse still give Completed, Next follow-up created and Edited, Reassigned, Due changed.
  - Rollback after an earlier event was written (database refuses a later event): completion leaves the task open, no recall task, no history or audit row, due notice unread; edit stores nothing; the same writes then succeed and a repeat completion is answered quietly.
  - Stale multi-field edit: `task_changed`, no event stored.
- **Disclosed:** one 603 s focused run tested a stale negative-control binary (restored file kept an old timestamp); kept as `focused-STALE-BINARY.*`, not counted. Rebuilt with `--no-incremental` before the counted runs.
- **W25 standalone** (ChainHost rebuilt): 3 x PASS 10/10, original ordering assertion unchanged.
- **Self-tests:** R-1 PASS 58, R-2 PASS 163 (162 + 1 skip). Plan `--check` 133 steps (sha256 unchanged), coverage current.
- **Leak inventory:** 33 databases, 9 files, 16 folders, 211 run folders, 0 logins (unchanged). SecretScan 0 hits.
- **Environment check on the parent:** PASS 33 of 33 (three authorized product exceptions).

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `src/Alveara.Api/Architecture/FollowUps/FollowUpService.cs` | `6d4a281f31c0804094ee319c4a3bc7068245fc8f40015864c286af792fd2f29e` |
| `src/Alveara.Api.Tests/FollowUpHistoryOrderTests.cs` | `86f32f52973d547fbebf728cc4dc76d3f51a20b9bf0f3e812c7879f9ce239527` |
| `src/alveara-client/e2e/forms-real-backend.spec.ts` | `add203b8024e2c8c1e1df96149a2d8f299f1923080f680acda96f2a01baf8a90` |
| `src/alveara-client/e2e/support/failureDiagnostics.ts` | `02d6842b543cd8b3d7d78ab8fc17a3d00709e3b42a331b77a43540299365d2ca` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B.json` | `fab40fab63f797956fc0dba31e80792ee5b379c9224413e219cf6c7c60612e6e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `6f1f28a96ce483fe0c68b6f6a7fd3e7af27f5036073799d811c37b7983518890` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `330735587e54677f8d4ac4ad5c462c6a9f76a0a061a3e44a63d1fab3e3ddbb79` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
