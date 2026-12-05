# ALV-N027 slice 8 implementation plan — review R02

- Date: 2026-12-04
- Reviewed draft: `docs/design/ALV-N027_S8_IMPLEMENTATION_PLAN.md`, revision 2, SHA-256 `0e9c6adefac21f83661e50c567ae245ab87417644ba639db95a33b4258fa1a67`
- Tree: `d4fa161c6f7a3a2b829e15dcea6b9f135d5db480`
- Decision: **CHANGES REQUIRED. No plan commit, Step 1 implementation, migration or run is approved by this review.**

## R01 findings

The sequence now works: Step 2 converts all five direct date sites before enabling the hard guard, and adds the hook to existing formatter users before enabling the per-component check. The mandatory two-component fixture remains. The proposed CHECK uses binary comparison and `DATALENGTH = 6`; its direct-SQL cases cover case, padding, other values and exact accepted codes. The separate Step 1 run approval boundary is explicit. These resolve R01's three findings.

## Remaining findings

1. **Freeze the migration's CHECK text inside the migration.** Step 1 says the migration and live model both reference `PracticeDateFormatColumn.CheckSql`. If a future model change edits that constant, rebuilding the old migration changes the schema it installs on a fresh database. Keep a migration-local literal (or migration-local constant) with the approved SQL text, and a separate live-model constant. A test must compare the two exact expressions and the installed `sys.check_constraints.definition`. This preserves the R01 parity requirement while making the historical migration stable. The slice 7 migration's shared constant is a precedent, but it does not remove this risk for the new migration.
2. **Define the Step 2 full-suite failure rule.** Step 2 runs the full client unit suite, which has repeatedly ended with the two known U-054 MFA failures. Section 4 says to stop on any unexplained failure but gives no signature or continuation rule for that run. State that only the exact previously frozen U-054 test names, failing lines and error text (and U-072 if it remains an accepted known signature) may be classified as known; report the suite as **not green** and retain full output. Any different test, line or error stops the step. Do not count a known failure as a passing run or silently retry it.

Revise these two points and send the new plan hash. The Step 2 estimate and all other approved scope can remain. Push and checkpoint are separate decisions. ALV-N027 remains open.
