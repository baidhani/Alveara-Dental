# ALV-N027 slice 7 brief amendment 01 — review R01

- Date: 2026-12-04
- Reviewed file: `docs/design/ALV-N027_S7_BRIEF_AMENDMENT_01.md`
- Reviewed SHA-256: `42a66387c396b06177598f46253f31b2742f85b0c37bb52fbb18458aeb7055b1`
- Decision: **CHANGES REQUIRED.** Do not implement or run the cleanup test until a revised amendment is reviewed.

## Accepted direction

A1 uses the next free guard, 51315, with a fixed message that discloses no baseline data. A2 states clearly that the separate upgrade preflight has no current runner and assigns it to ALV-N013; the migration backstop still protects current migration paths. A4 preserves same-key replay and limits `baseline_exists` translation to the named new index. A6 matches the approved wording. The five owner tests remain mapped to concrete proof.

## Blocking finding 1 — cleanup must handle two guards

The existing `AddReportBaselines` migration creates `TR_ReportBaselines_Guard` and `TR_ReportBaselineMetrics_Guard`. Both refuse DELETE. A3 says both must be enabled after cleanup, but does not specify disabling and re-enabling **both** within the cleanup transaction. With the metrics trigger left active, duplicate metrics cannot be deleted; with either trigger left disabled after a failure, the append-only protection is lost.

Revise A3 to require the script to disable both named triggers only inside one transaction, delete the duplicate metrics and baselines, re-enable both before commit, and verify both enabled afterward. On any failure, roll back the entire transaction and verify both remain enabled. Test a failure path as well as success. Define which row is retained when `SetAtUtc` ties, so cleanup is deterministic and keeps that row's metrics. Keep the narrow test-clone-only `-Delete` exception.

## Blocking finding 2 — F-157 startup boundary is ambiguous

A5 says reproduction requires a call over 1,000 ms "after startup," then says the startup call is the first permissions call after the application answers. It does not say how the walkthrough forces or identifies a later call. A rerun with only the first call could never satisfy the rule, even if that call is repeatedly slow.

Revise A5 to mark each permissions call as startup or post-startup in the evidence, and ensure the unchanged rerun makes at least one post-startup permissions call. Record every duration. State explicitly whether two slow startup calls alone count as reproduction; if not, they remain an unresolved startup-latency observation rather than a finding silently closed. Preserve the rule that any call over 1,000 ms triggers one unchanged rerun and that a budget test requires a further proposal.

## Minor clarification

A3 says the refusal cases run "before any delete connection." A mismatched `-ConfirmDatabase` requires checking the connected database's actual name. Say "before any delete statement" instead. The script must refuse `AlveraDev` and `AlveraManual*` in its `-Delete` path, even though brief §7 previously allowed those names; this amendment is the authority for that narrower rule.

No push or checkpoint is approved by this review.
