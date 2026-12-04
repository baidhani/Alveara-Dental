# ALV-N027 slice 7 implementation plan — review R01

- Date: 2026-12-04
- Reviewed tree: `d2bb092`
- Decision: **GO, with the F-157 step moved first.** Keep commits local.

The documents commit contains the approved proposal, Amendment 01 revision 2, the three review records and a PROGRESS entry. The reported baseline runs passed. The reports walkthrough's 7/7 baseline does not measure F-157, because the timing recorder is not in it yet.

## Required sequence correction

Move proposed step 7 (test-only permissions-call recording and one page reload) before the migration or other product changes. Run that revised walkthrough once on the unchanged product and apply Amendment 01 A5: record every call, label the first as startup and later calls as post-startup, and require at least one post-startup call. If any call exceeds 1,000 ms, perform one unchanged rerun. If a post-startup call exceeds 1,000 ms on the rerun, stop and propose a budget test. Repeated startup-only slowness stays open as a recorded finding. A walkthrough run without a post-startup call does not satisfy F-157.

After that, proceed with steps 1–6 and 8 in the stated order. One local commit per step and a PROGRESS entry are acceptable. Show the code before focused runs as proposed. Do not let a migration or cleanup script touch `AlveraDev`.

## Implementation boundaries

- Migration `Up` starts with the exact 51315 refusal and only then adds the persisted computed column and unique index. Prove no schema or row change on refusal and Up → Down → Up on a populated clone.
- The duplicate diagnostic is read-only. Names and ids appear only in authorized diagnostic output; ordinary logs contain only code and count.
- `-Delete` may run only in owner test 4 on its newly created `AlveraTest_<32 lowercase hex>` clone, with both guard triggers restored on success and failure, as Amendment 01 A3 requires.
- The service must translate 2601/2627 only for `UX_ReportBaselines_NameKey_Period`; same-key replay and other failures retain their behavior. Keep the existence check and insert within the approved transaction design.
- For case 12.02, compare each report total to the ledger transaction types and date basis that define that total. If the fixed-period test reveals a product discrepancy or needs a changed report contract, stop and report it before changing production code.

Run the proposed after-runs and negative controls one at a time under the existing five-minute per-run and unexplained-failure stops. Report N/M and duration. This GO does not approve a push, checkpoint or slice 7 closure.
