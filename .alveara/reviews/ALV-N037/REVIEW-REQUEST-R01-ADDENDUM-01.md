# ALV-N037 — R01 addendum 01: the Safety access assertion (test-only)

This addendum covers the correction you ordered for disclosure D-4 in `REVIEW-REQUEST-R01.md`, which is unchanged. The change is test-only. No product code, permissions or routes changed. Nothing is committed or pushed, and `.colaberry/` is untouched.

## Change

There is one file: `src/alveara-client/e2e/safety-real-backend.spec.ts`, ACCESS step plus a small helper.

- **Old check:** `getByRole("link", { name: "Safety" })` absent. The workspace renders its sections as `role="tab"`, so this check could not fail.
- **New check:** for **FrontDesk, OfficeManager and Billing**:
  1. Open the patient workspace.
  2. Switch to the **All tabs** layout, which puts every tab the role may see in one row.
  3. Wait until the row is drawn ("Record history" tab visible).
  4. Assert that `getByRole("tab", { name: "Safety", exact: true })` has count 0.
  5. Restore the **Grouped** layout.
- **Billing:** was previously skipped in the UI part. It holds `ViewPatientRecords`, so it can reach the workspace, and it is now checked like the others. None of the three denied roles is refused the workspace itself, so there was no workspace denial to assert.
- **Positive control:** the Dentist, in the same All tabs layout and with the same locator, sees the Safety tab (`toBeVisible`). The Dentist is then restored to Grouped, the layout the later TABS step relies on.
- **Helper:** `useWorkspaceLayout(page, layout)`. It selects the per-user "Tab layout" and waits until the new value is in use.
- **Kept unchanged:**
  - strip absence;
  - the direct-URL "don't have permission" check, now applied to Billing too;
  - the API `403` probes (6 per role);
  - the assistant's read, refused write, acknowledge, and zero-controls checks on both tabs.

## Verification

- **Type-check:** clean (scratch e2e tsconfig).
- **Lint:** oxlint clean on the spec.
- **Safety real-backend walkthrough:** **16/16 passed** (42 s). This was the only run.
  - The runner confirmed: "PASS client serving at start-up: 11 of 11 files match build 9895da3d33e63f1a", the verified N037 build. The client was not rebuilt; only the spec changed.
  - Evidence record `access`:
    - `denied` = 6× `403` for FrontDesk, OfficeManager and Billing;
    - `safetyTabAbsentInAllTabs` = [FrontDesk, OfficeManager, Billing];
    - `positiveControl` = Dentist sees the Safety tab in All tabs;
    - assistant: read 200, write 403, acknowledge allowed, 0 controls.

## Private evidence

The run output and log are under private evidence `ALV-N037-EV-IMPL` (run `safety-access-fix-run1`). The log's SHA-256 is `8be68a489051044f328f63d95e8668aa60f38a99e2cf22cf5a4089d8ee94966a`.

`MANIFEST.sha256` was regenerated and now lists 81 files. Its SHA-256 is `910b3e81c01f19944d48f12e70f6ce7ec6356fc87dd0df662e9ebdf0f9cc379d`. The new 81-file manifest supersedes the original 62-file manifest named in R01; both SHA-256 values are kept on record.
