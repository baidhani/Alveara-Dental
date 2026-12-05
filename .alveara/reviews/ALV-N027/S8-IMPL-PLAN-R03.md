# ALV-N027 slice 8 implementation plan — review R03

- Date: 2026-12-04
- Reviewed draft: `docs/design/ALV-N027_S8_IMPLEMENTATION_PLAN.md`, revision 3, SHA-256 `1beaf19bd620a6533e546f001c926bc979dc48a42fb7022a4b49affccb18bc97`
- Tree: `d4fa161c6f7a3a2b829e15dcea6b9f135d5db480`
- Decision: **APPROVED as the slice 8 implementation plan, subject to the proof condition below. GO for a local documents-only commit of the reviewed plan, immutable R01–R03 implementation-plan review records, and a PROGRESS entry. After that, GO to write and present Step 1 code for review. Step 1 runs, later steps, push and checkpoint need separate decisions.**

## Review

R02 finding 1 is resolved: the migration will hold its own frozen CHECK expression, the model will hold a separate expression, and a test will compare both with the installed constraint. R02 finding 2 is resolved: Step 2 will save the full client-suite output and accept only the two exact U-054 signatures as known, reporting the suite as not green if they recur. Any U-072 occurrence or changed U-054 signature stops the step. The R01 sequencing, per-component hook fixture, exact database code check and separate Step 1 run boundary remain intact.

## Step 1 proof condition

The three-way CHECK comparison may normalise SQL Server's formatting, but it must **preserve Boolean grouping**. Do not remove arbitrary parentheses or otherwise turn distinct predicates into equal strings. In the Step 1 code presentation, show the migration-local literal, the model expression, the normaliser and a negative test in which a materially changed predicate fails the comparison. The direct-SQL acceptance and refusal cases remain required.

No product code or migration was reviewed in this record. ALV-N027 remains open.
