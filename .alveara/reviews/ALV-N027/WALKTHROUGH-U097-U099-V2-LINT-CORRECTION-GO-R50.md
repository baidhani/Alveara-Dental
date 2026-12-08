# ALV-N027 U-097 through U-099 V2 lint correction Go R50

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Decision: Go for one focused oxlint run on the seven changed TypeScript files. Preserve the failed ESLint attempt as a tooling failure. V3, commit, BR-7 rerun, push, checkpoint and package approval remain unapproved.

## Reviewed evidence

- V1 log SHA-256 `6f6722f50a6bf7b99068806521b451f63f7717c0c4ae05ed3329309705fc5e55`: ten files, 184 tests passed, exit 0, 27 seconds wall time.
- V2 TypeScript log SHA-256 `07aa364e0506862423c985e2493fddde450ced01d4e77c3a61d887b524e1f072`: `npx tsc -p tsconfig.app.json --noEmit`, exit 0, 10 seconds.
- V2 ESLint log SHA-256 `09329a1e8416fe2dead92b91bc927abba7cb6e95d012961fb5dde91a3bfeba98`: `npx eslint` failed with exit 2 before linting because no ESLint configuration exists. This is an agent command error, not a code verdict. Keep it as a separate failed attempt; do not overwrite its log.
- `package.json` defines `lint` as `oxlint`, and the local `node_modules/.bin/oxlint.cmd` exists. The working tree still contains the ten intended source/test edits and the three excluded entries. The reported diff remains uncommitted.

## Exact authorised correction

From `src/alveara-client`, run once:

```text
npx oxlint src/components/ConfigEntityPanel.tsx src/components/FormField.test.tsx src/pages/BackupRecoveryPage.test.tsx src/pages/backup/BackupLists.tsx src/pages/billing/BillingSettingsPage.test.tsx src/pages/billing/BillingSettingsPage.tsx e2e/slice2-matrix-real-backend.spec.ts
```

These are six `.tsx` files and one `.ts` file. Save the exact command, full output, exit code and wall time to a new log. Confirm the working tree and intended diff are unchanged after the run. If oxlint fails, stop and report without changing code or rerunning. This corrects V2b only; it does not convert the earlier ESLint attempt into a pass.

V3 still needs the wrapper, scratchpad-folder, temporary-config and owner-note assertion corrections from R49. This R50 record may be copied byte-unchanged into a later reviewed commit.
