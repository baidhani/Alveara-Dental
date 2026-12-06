# ALV-N027 BR-7 matrix audit review R02

**Decision:** Correct the test-5 analysis and strengthen its existing Add location check before drafting the frozen BR-7 manifest. No build or test run is authorized by this review.

**Reviewed:** the read-only matrix audit against HEAD `4c971ad`; revised BR-7 proposal SHA-256 `3db694ad4ff4945223eadbe2e10d099f216d8a0ff66c7a9bbcd92429c1354ed2`; `slice2-matrix-real-backend.spec.ts` test 5; `ConfigurationHubPage.tsx`, `PracticeTab.tsx`, `SimpleTabs.tsx`, and `ConfigEntityPanel.tsx`.

## Findings

1. The inventory correction from R01 is verified: 53 tracked real-backend specs, 52 on the mocked configuration's ignore list, and four expected `server-states-real-backend.spec.ts` skips in the saved K4 identity list.
2. **There is no separate Locations tab.** `ConfigurationHubPage.tsx` defaults to the Practice tab and its `TABS` list has no Locations item. `PracticeTab.tsx` renders `<LocationPanel>` under its Location heading. `LocationPanel` supplies `noun="location"` to `ConfigEntityPanel`, which renders the **Add location** button once that panel's own data load succeeds. The fixed matrix's wording “Practice tab, then Locations with Add location” refers to this section of the Practice tab. Do not add a tab switch.
3. Test 5 currently uses `if (await add.count())` and records “not offered on this tab” when the button is absent. That optional branch can let F-020's focus and position checks go untested. The Practice info and LocationPanel load separately; visibility of the Time zone field does not prove that the LocationPanel has finished loading. The earlier 10/10 result does not establish that the F-020 branch ran without its measurement record.

## Required test-only correction

On the Practice tab, require `getByRole("button", { name: "Add location" })` to become visible (and enabled, if needed), then click it and run the existing form position, focus, contrast/screenshot and cancel checks for every viewport and theme. Remove the optional `if`/`else` branch and the “not offered on this tab” record. Preserve the fixed ten-page matrix and all other assertions. Show the exact diff for review before any run or manifest freeze.

In the revised proposal/audit, replace the claimed “Locations tab” gap with the actual optional-branch gap. If a prior matrix evidence JSON can be found, report whether it recorded `form-top-px` for each cell; do not infer that from a 10/10 test count.
