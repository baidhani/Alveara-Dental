# ALV-N027 slice 8 implementation plan — review R01

- Date: 2026-12-04
- Reviewed draft: `docs/design/ALV-N027_S8_IMPLEMENTATION_PLAN.md`, SHA-256 `772b78a7ba2fedde2bca35edb1c0db1f630b6778e215f793e3728d236829e528`
- Tree: `d4fa161c6f7a3a2b829e15dcea6b9f135d5db480`
- Decision: **CHANGES REQUIRED. No plan commit, Step 1 code, migration or run is approved by this review.**

## Findings

1. **Step 2's hard guard conflicts with Step 3's order.** Step 2 adds a guard that fails on direct `Date` and `Intl.DateTimeFormat` calls outside the formatter modules. Five known direct sites, including the restore-drill label, are scheduled for conversion in Step 3a. A hard guard would fail at the end of Step 2. Specify a staged enforcement rule: either move those five conversions into Step 2, or use a reviewed, exact temporary allowlist that shrinks to zero as Step 3a finishes. The final guard must be hard and have the approved planted-defect checks.
2. **Step 2's hook check conflicts with the later display conversions.** It requires every date-rendering component to call `useDateFormat()`, but Step 3 adds the hook across groups A, C and D. Existing callers of `showInstant` and `formatDateOnly` will also need the hook as soon as Step 2 changes those formatters. List the Step 2 hook sites and estimate their test churn, then specify how the check applies at each commit. If any sites are temporarily exempt, enumerate them and remove the exemptions by the final Step 3 commit. The R03 two-component planted fixture remains mandatory. Do not claim a hard green check while its known sites are excluded without an explicit transition record.
3. **The database CHECK must enforce the API's exact codes.** On a case-insensitive SQL Server collation, `DateFormat IN ('MDY','YMD','DMY')` can accept lowercase codes; SQL comparisons may also ignore trailing spaces. Step 1's migration test must exercise direct-SQL lowercase and padded values, including on the installation's default collation, and the CHECK must refuse them while accepting exactly MDY, YMD and DMY. Pin the actual model and migration CHECK expressions and keep them identical. This is within the approved three-code contract, not a new value.

The remaining split—server, client foundation, display conversion, print, walkthroughs—fits the approved contract. The six pre-change captures and the rule tying each changed assertion to its display site are appropriate. Revise the plan with the enforcement sequence, expanded Step 2 estimate and exact CHECK proof, then send its hash for review. Keep the Step 1 run estimate and approval boundary explicit. No push or checkpoint is authorized. ALV-N027 remains open.
