# ALV-N027 slice 7 verify-first review R01

- Date: 2026-12-04
- Reviewed proposal: `docs/design/ALV-N027_S7_VERIFY_FIRST_PROPOSAL.md`
- Proposal SHA-256: `5a73f70103421b8da431d8ef51366df9d8a3a101076c15422dd6dcb65a4e82e8`
- Decision: **Approve the direction, subject to a reviewed brief amendment before implementation.** This is not approval to change code, run migrations, or delete data.

## Decisions

1. **S7-D1 — 51315 approved.** Repository migrations already use 51312, 51313 and 51314. Amend brief §7's `THROW 51312` to 51315 and freeze the exact refusal message.
2. **S7-D2 — option (a) approved, with a disclosed gap.** Build the read-only duplicate diagnostic and the script's report-only mode. Do not change `Initialize-DevDatabase.ps1` for this slice. The migration backstop must run before any schema change. The real upgrader must call the diagnostic before migration under ALV-N013. The amendment must state plainly that no current upgrade runner invokes a separate preflight, so slice 7 cannot claim that part is operational today.
3. **S7-D3 — narrowly approved as an exception to brief §7.** The test may exercise `-Delete` only on a newly created disposable `AlveraTest_<32 hex>` clone owned by that test. It must check the connected database name against `-ConfirmDatabase`, prove the report-only result first, verify the retained oldest row and re-enabled triggers after deletion, and dispose of the clone. Never run `-Delete` on `AlveraDev`, a manual database, or any existing database. Put this exception in the amendment before running it.
4. **S7-D4 — timing rule.** Record every permissions-call duration in the reports walkthrough. A single call over 1,000 ms triggers an unchanged rerun for diagnosis; treat F-157 as reproduced if a call exceeds 1,000 ms again after startup on that rerun. Then propose the budget test and its measurement boundary before implementation. One isolated slow call is recorded, not silently discarded.
5. **S7-D5 — wording.** Use the label `Clinical notes not finalized (notes at least 7 days old)`. For a zero denominator show: `Not available: No clinical encounters in this period were at least 7 days old when this metric was computed.` This remains true when there are no encounters at all; it does not imply that recent notes definitely exist.

## Additional review conditions

- The duplicate report may include names and baseline ids only in the authorized diagnostic output, never in the migration error or ordinary logs. Test the 20-group limit and exact total.
- Translate SQL 2601/2627 to `baseline_exists` only when the violation names `UX_ReportBaselines_NameKey_Period`; preserve the same-idempotency-key replay and other error behavior.
- The test clone's `-Delete` exception and the missing upgrade host are changes to brief §7, so record both alongside the guard number in one amendment and obtain independent review before product code, tests, migration or cleanup execution.
- Baseline reads and the proposed measured runs can proceed after that contract is frozen, under the existing per-run stop rules. This review does not authorize a push or checkpoint.
