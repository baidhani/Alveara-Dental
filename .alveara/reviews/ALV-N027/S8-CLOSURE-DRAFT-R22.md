# ALV-N027 slice 8 — closure draft review R22

Date: 2026-12-05
Decision: **Revision required; slice 8 remains open.** Choose the additional-verification route for K2. Authorize drafting a frozen, K2-only supplemental verification plan for review; no K2 run or closure commit is authorized yet.

## Evidence reviewed

- Closure draft revision 1, SHA-256 `9f2664f46dfb26405dac5597fcd896dbc6b468d4be23167b3a3d938097bb40b2`, correctly keeps campaigns 1–3 stopped, supplemental K3/K4 separate, and K2 at 2799/2801, not green.
- The committed execution plan's item 64 includes the date-format preference and PD-37 but is acceptance for all of ALV-N027. The brief leaves BR-7 and the owner walkthrough for later. Git confirms 21 slice 8 commits, each adding a session-tagged `PROGRESS.md` entry; 11 touch `src/` or `scripts/`; 72 committed `S8-` review records. Product/test source under `src/` and `scripts/` does not differ between `36eadde` and current HEAD `336a4a5`.
- The engineering and product reference v2 has no date-format-specific rule, but it **does** govern this work's evidence and closure. Its post-Gate-E stabilization exception requires focused and integration/browser/chain proof and says a package may close only with the durable `fullRegression: "DEFERRED_TO_ALV-N028"` record. It also requires final review approval for completion. The draft's §10 comparison is therefore incomplete.

## Required draft corrections

1. Expand §10 to compare the actual evidence and review lifecycle against the engineering reference's post-Gate-E exception and completion rule. State what applies to slice 8 now and what remains for the ALV-N027 package and ALV-N028. Do not claim the program-level regression has run or that slice 8 alone completes ALV-N027.
2. In §§2 and 8, account for all display-site inventory gaps: the week columns and schedule heading in 3a, the preview range in 3b, the patient history and report-day site in 3c, as well as the later test-inventory gaps. The current “gaps 3 and 4” wording omits the 3a gaps.
3. In §§6 and 12, record the selected K2 route as **an additional, separately approved verification plan**, still pending. Keep campaign 3's frozen stop and non-green K2 unchanged. Do not pre-decide slice closure based on a future result.
4. The 72-record hash table is optional for this draft if the immutable committed review records and their count are cited; add it only if a later closure gate requires it. Keep the two unrelated working-tree files outside slice 8, and compare authoritative documents using their committed versions because the execution-plan working copy is modified for unrelated work.

## K2 plan to draft

- Scope: one K2-only run on code/test source equivalent to frozen tree `239a417`, with an explicit HEAD and source-equivalence pin, unique scratch output, full log, exit status, elapsed time, and before/after checks of working tree, all 72 `Test-Data/` paths and hashes, and residue `1 0 0`.
- Predeclare the pass rule: either 2801/2801 green, or 2800/2801 with only one of the two exact U-054 signatures, reported **not green**. A U-072 occurrence, changed signature, other failure, count or skip drift, cap breach or state change stops the run. One attempt only; no automatic retry or extra diagnostic capture.
- The plan must preserve campaigns 1–3 and supplemental K3/K4 as separate records and specify how its own result would be reviewed before any closure decision. Estimate duration from the measured K2 time and propose a cap for approval. No full campaign 4 is requested at this stage.

This review authorizes drafting and revising documents for review. The K2 run, closure, push, checkpoint and archiving each remain separate decisions.
