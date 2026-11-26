# ALV-N030-C02 R01: test results (Stage 1)

All runs were focused and each was well under the owner's 5-minute rule. The final evidence is the runs on `23435be`.

## On the final implementation commit `23435be` (2026-11-26)
| # | Command | Result | Time |
|---|---|---|---|
| 1 | `npx vitest run src/pages/MfaSettingsPage.test.tsx` (S47, S54, helpers) | 11/11 passed | 5.9 s |
| 2 | `npx tsc -p tsconfig.app.json --noEmit` | 0 errors | 23 s together with runs 1 and 3 |
| 3 | `npx oxlint src/pages/MfaSettingsPage.tsx src/pages/MfaSettingsPage.test.tsx` | exit 0 | included in run 2's time |
| 4 | `dotnet test src/Alveara.Api.Tests --filter "FullyQualifiedName~MfaProvisioningTests` or `FullyQualifiedName~MfaEnrollmentQrApiTests"` (S41 to S46, the S53 source scan) | 26/26 passed | 33 s of tests; 104 s with the build |
| 5 | `scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.mfa-qr.config.ts -OutputVariable MFA_QR_E2E_OUT` (S48, SetUp) | 1/1 passed; database `AlveraWalk_playwright_mfa_qr_config_fb352ec6` dropped | 105 s in total; the test itself took 6.9 s |
| 6 | S53 dependency commands (`s53/`) | no vulnerable packages in either project; the restore graph equals the four approved packages; the publish check as disclosed | about 6 min, mostly two `dotnet publish` runs |

**Build:** 0 errors. The 1 warning is the pre-existing CS8604 in `UnscheduledTreatmentJobs.cs`.

**Running the runner:** it was run through a temporary `subst W:` drive mapping, removed afterwards. Invoking it directly fails because the bracketed repository path is read as a wildcard.

## During the slices (history, on earlier commits)
| Slice | Run | Result |
|---|---|---|
| 1 (`173391c`) | MfaProvisioningTests and MfaEnrollmentQrApiTests | 25/26 on the first run (36 s). The S53 source scan found the words "System.Drawing" in a doc comment of `MfaProvisioning.cs`; there was no usage. The comment was reworded and the test left unchanged. MfaProvisioningTests rerun: 23/23 |
| 2 (`d7b8170`) | vitest MfaSettingsPage | 6/9 on the first run. The three Copy tests stubbed `navigator.clipboard` before `userEvent.setup()`, which installs its own clipboard. The stub was moved after setup; rerun 9/9 |
| 2 (`d7b8170`) | S48 | 1/1 (59 s in total); database dropped |
| 2 (`d7b8170`) | tsc, oxlint | clean |
