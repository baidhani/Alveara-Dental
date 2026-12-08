# ALV-N027 U-097 through U-099 V1 and V2 results review R51

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Decision: accept the focused V1 and V2 evidence as reported, with the failed ESLint attempt preserved as a tooling error. V3 remains held pending the R49 plan corrections. No code commit, BR-7 run, push, checkpoint, package approval, or completion is authorised.

## Verified results

- `V1.log`, SHA-256 `6f6722f50a6bf7b99068806521b451f63f7717c0c4ae05ed3329309705fc5e55`: ten Vitest files, 184 tests passed, exit 0, 27 seconds wall time.
- `V2-tsc.log`, SHA-256 `07aa364e0506862423c985e2493fddde450ced01d4e77c3a61d887b524e1f072`: `npx tsc -p tsconfig.app.json --noEmit`, exit 0, 10 seconds.
- `V2-eslint.log`, SHA-256 `09329a1e8416fe2dead92b91bc927abba7cb6e95d012961fb5dde91a3bfeba98`: exit 2 before linting because ESLint configuration is absent; this is not a product-code failure and does not become a passing run.
- `V2b-oxlint.log`, SHA-256 `45407d05094998d41dfdd369f1c6e879e54699f9c929cdc5b331d80bcd3cdec1`: the seven changed TypeScript files were linted once with the project's `oxlint`, exit 0 in one second, zero errors and five warnings.

The five warnings point to lines outside the added/changed diff hunks in `BackupLists.tsx` and `ConfigEntityPanel.tsx`. Their presence in the prior committed tree was not independently checked; do not label them proven pre-existing. The test files and matrix spec have no warning in this run. The current `git diff -- src/alveara-client` is byte-identical to the saved revision-2 diff, SHA-256 `da9f7ecd18a8fb582fcba2a4acc03f58b5d5cd9ddac024d33c550c6c35bcb1fe`. The working tree still has the ten reviewed source/test edits and the three excluded entries; `git diff --check` found no whitespace error.

## Next submission

Revise the V3 plan exactly as R49 requires: a proven exit-code-preserving wrapper, a fresh scratchpad log directory created before redirection, exact temporary-config creation and guaranteed cleanup, and an owner-note assertion that proves a wrapped case without imposing below-button layout at every width. Show the literal command and updated matrix diff for review. V3 is diagnostic and remains separate from the later full BR-7 final-tree run. This R51 record may be copied byte-unchanged in a later reviewed commit.
