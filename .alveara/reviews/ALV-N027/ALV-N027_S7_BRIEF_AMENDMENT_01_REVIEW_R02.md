# ALV-N027 slice 7 brief amendment 01 — review R02

- Date: 2026-12-04
- Reviewed file: `docs/design/ALV-N027_S7_BRIEF_AMENDMENT_01.md`, revision 2
- Reviewed SHA-256: `5bcc819b96973d5d8f4882c268e9946874a9d08a0a4a255d396f3628eec68dbf`
- Decision: **APPROVED as the slice 7 contract.** This resolves review R01's blocking findings.

## R01 findings resolved

1. **Both append-only triggers.** A3.1 now names `TR_ReportBaselineMetrics_Guard` and `TR_ReportBaselines_Guard`, disables them only within one transaction, deletes dependent metrics before duplicate baselines, re-enables both before commit, and checks both after commit or rollback. The injected-failure test checks that the transaction leaves rows and both triggers intact. `SetAtUtc` then SQL Server `uniqueidentifier` order on `Id` deterministically selects the survivor, whose metrics remain.
2. **F-157 timing boundary.** A5 records every permissions call, marks the first as startup, and requires a later call after a page reload in both runs. Any call over 1,000 ms triggers one unchanged rerun. A post-startup call over 1,000 ms on that rerun reproduces F-157; repeated startup-only slowness remains an open observation, not a silent closure.
3. **Delete refusal wording.** A3.2 correctly says refusal occurs before any delete statement. It narrows the script's `-Delete` name guard to `AlveraTest_<32 lowercase hex>` and tests forbidden names without connecting to those databases.

## Approved boundary

- Guard 51315 and its exact data-free refusal message replace brief §7's 51312.
- The read-only duplicate diagnostic and report-only script are built now; a separate preflight is not operational until the ALV-N013 upgrader calls the diagnostic. The migration backstop remains mandatory and first in `Up`.
- The agent may exercise `-Delete` only within owner test 4 on a disposable clone that test just created, subject to every A3 condition. No other database deletion is authorized.
- The service translates SQL 2601/2627 to `baseline_exists` only for the named new index and preserves same-key replay and other save failures.
- A6's label and zero-denominator explanation are approved exactly as written.

The agent may commit the unchanged approved amendment and proposal locally with a PROGRESS entry, then run the proposal's baseline reads and measured runs under its stop rules. Report the baseline results and implementation plan before product changes. This review authorizes neither a push nor a checkpoint.
