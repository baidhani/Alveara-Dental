# ALV-N027 slice 8: baseline results record

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Plan:** `docs/design/ALV-N027_S8_BASELINE_PLAN.md`, revision 2 (working-copy SHA-256 `274b18f2…8c4588`; approved by baseline plan review R02).
- **Reviews and rulings:** plan review R01 (`514cbe2d…`), plan review R02 (`808e2aa0…`), the B10 stop ruling (`db2a65ca…`), baseline review R03 (`a14172c3…`, evidence accepted). All four are committed byte-unchanged in `.alveara/reviews/ALV-N027/` (`S8-BASELINE-PLAN-R01.md`, `S8-BASELINE-PLAN-R02.md`, `S8-BASELINE-B10-RULING.md`, `S8-BASELINE-R03.md`).
- **Hashes:** the primary SHA-256 is the committed blob (`git show <commit>:<path>`). Git normalised the line endings of the backend files (CRLF to LF); removing the carriage returns from each original gives exactly its blob. The client files are byte-identical.
- **Totals:** backend after the repair **266/266** (B1–B9 from segment 1, plus R-B10–R-B21); client **475/475**, no skips. The original segment 1 **stopped at B10 with 23/24** and stays part of the record.
- **Leftover databases:** 1 0 0 before and after every segment. No command targeted `AlveraDev`.

## 1. Segment 1: original backend (tree `0610221`, 21:11:09–21:21:23; STOPPED at B10)

| Run | Output | Result | Exit | Time | SHA-256 (committed blob, primary) | Original |
|---|---|---|---|---|---|---|
| B0 | `backend/B0-build.txt` | 0 errors (build) | 0 | 32 s | `837a4248d2f7f2b4b9dd49aa948ed92d05d03b0b984f55f107dfbd6c05740c98` | `8508a1f7c3e5a155…` (CRLF) |
| B1 | `backend/B1-RealMigrationInventoryTests.txt` | 5/5 | 0 | 5 s | `65133d04474aac1d5685bde2a6f77b40a98bb5c48a9c39bcf8dc6d6d525fccdb` | `32198e238a26e7b0…` (CRLF) |
| B2 | `backend/B2-PracticeConfigurationServiceTests.txt` | 21/21 | 0 | 96 s | `5640cb380aec680f04a447e1ed3c00e7674d31584c805c8ac4179b73485985a8` | `120fe4aec8a42e13…` (CRLF) |
| B3 | `backend/B3-VisitWorkflowSettingsTests.txt` | 6/6 | 0 | 46 s | `f0ef355610bfbcadaaf1bcda96e3843f8ac71ebb13d99acdc68833d11bdc21d2` | `7247719fcd36ade5…` (CRLF) |
| B4 | `backend/B4-ConfigurationApiTests.txt` | 10/10 | 0 | 64 s | `08da1e3ff2cbf80c93edd7917543fe096a2948feafc18104e05bf2f0c7ead7bf` | `1026eb3f09b802eb…` (CRLF) |
| B5 | `backend/B5-PracticeTimeZoneSessionTests.txt` | 6/6 | 0 | 44 s | `ae536807e3bd860416c7ebe8f1e94d58a1db1b337f11b606879667e2cf4a4c54` | `d8b03473e7598705…` (CRLF) |
| B6 | `backend/B6-AuthControllerPermissionMatrixTests.txt` | 8/8 | 0 | 56 s | `fbafcf3911bc38a49f911fb63c423e64a52fe73976374f7973408011c5db0a5e` | `76c6fe5e99374cc8…` (CRLF) |
| B7 | `backend/B7-UserPreferencesApiTests.txt` | 3/3 | 0 | 38 s | `1161ec2bc6c14cec8f3624213ed5a0ecbb5b17ab0153d55dcdba111a8f7dd3d0` | `5589bdaab100514a…` (CRLF) |
| B8 | `backend/B8-PrescriptionPdfTextTests.txt` | 9/9 | 0 | 3 s | `03e33fe1fe8302ea0f7416478268f544de54b65d9f9510ad6f93da565c4fc798` | `aa023205db98d818…` (CRLF) |
| B9 | `backend/B9-PrescriptionWorkflowApiTests.txt` | 39/39 | 0 | 198 s | `d0ec87781eb989e517f260abd0e94195e61e0b4280e272df3c44908ab3236c79` | `ec733d390c97fed6…` (CRLF) |
| B10 | `backend/B10-FinancialDocumentTemplateVersionTests.txt` | 23/24 (**1 failed**) | 1 | 4 s | `3dbccb38cea7fd326f4758f729f1543117b5e5cda35041db606d6a3f3626cb15` | `b0737ecb02528e2d…` (CRLF) |

B10 failed on the unchanged tree: `An_unknown_template_version_is_refused_for_statements_and_receipts(version: 4)` expected `UnsupportedTemplateVersionException` and got `ArgumentException`, because version 4 has been supported since ALV-N026 S5 (stale test, **U-093**). Segment 1 stopped there; B11–B21 and S2 did not run in it.

## 2. Resumed backend segment (tree `0610221` plus the U-093 test-only repair, committed as `a779147`; 21:26:17–21:39:10, 12 min 53 s, cap 15)

| Run | Output | Result | Exit | Time | SHA-256 (committed blob, primary) | Original |
|---|---|---|---|---|---|---|
| R-B0 | `backend/R-B0-build.txt` | 0 errors (build) | 0 | 13 s | `67b0da16eea70b502a413a72a1ca2e0d2681cc86cfeda795029b761e9bd9efe3` | `2e9af9350c56ca53…` (CRLF) |
| R-B10 | `backend/R-B10-FinancialDocumentTemplateVersionTests.txt` | 25/25 | 0 | 3 s | `8e532bf1cb6c5cb343716ccf3f02cfec7d7805e66118bcdedc4d5f82f2e61a8d` | `c0361c7974912041…` (CRLF) |
| R-B11 | `backend/R-B11-BillingDocumentTemplateVersionServiceTests.txt` | 8/8 | 0 | 62 s | `7cf9a7e82a51d6db95883288a413f0a51fc0a9f1fe2fc5cab3e3a6c1335f9afa` | `c6a5d7af06b7dda9…` (CRLF) |
| R-B12 | `backend/R-B12-BillingDocumentBuilderTests.txt` | 15/15 | 0 | 3 s | `5e36f3800f7ce0d35ca0e21de7620196d352d27c9f45ba41bd846e98d815b54a` | `af4d57c491cf9336…` (CRLF) |
| R-B13 | `backend/R-B13-BillingDocumentServiceTests.txt` | 19/19 | 0 | 117 s | `6bca8d480ab2a3455f1fafdb46cf90c2d6d954ed7996ae17a68116b25126c475` | `6cabe87b1b82beeb…` (CRLF) |
| R-B14 | `backend/R-B14-BillingStatementsApiTests.txt` | 26/26 | 0 | 148 s | `13675d43ff7197f06cdbc8b63863fb15759302f851ffa4b1690e473c76782213` | `302f738ff6e7bb79…` (CRLF) |
| R-B15 | `backend/R-B15-TreatmentPlanCopyApiTests.txt` | 13/13 | 0 | 87 s | `c47fb7e9d95d2ec93c54bdeba9361586078b62da42a9f26233380d6c971fce16` | `35f177c42aad6baa…` (CRLF) |
| R-B16 | `backend/R-B16-ClinicalRecordCopyApiTests.txt` | 11/11 | 0 | 72 s | `a3d697fcb344901cb0047c3612344c7b2ee88758b3bc65f99cbb7a0f023dfe74` | `f9d220e9927f2185…` (CRLF) |
| R-B17 | `backend/R-B17-ReadableRecordLoaderTests.txt` | 8/8 | 0 | 75 s | `c7e04e125877f5fb4e0239e5f7ab0240a418c1a68fa3f8a2f35e0f746fb5bc30` | `f3f546f8ffe9b7be…` (CRLF) |
| R-B18 | `backend/R-B18-PracticeTimeTextTests.txt` | 4/4 | 0 | 2 s | `80d0c4e241ce881e689a8c2ad6b347bfea402ffa04efa658d46646fed04d6c4e` | `ae5365d297ec8dd5…` (CRLF) |
| R-B19 | `backend/R-B19-PatientReadableRecordServiceTests.txt` | 5/5 | 0 | 58 s | `5e34eed68f703d30751b316e3b150651ddf48abcbb7080ced8e3c8b790162373` | `f31722d7826cc114…` (CRLF) |
| R-B20 | `backend/R-B20-PatientDataPackageServiceTests.txt` | 12/12 | 0 | 103 s | `8df1a8a385459b1148316d063b051470f095ce531fdc2515974ffb91f5ab966c` | `c640c67995d4fd5a…` (CRLF) |
| R-B21 | `backend/R-B21-PdfEngineTests.txt` | 13/13 | 0 | 10 s | `67e00cb0dfa386d5ba67c197e1734f2a44733eba12c9b5a8229627354cdf6ec4` | `7f2f8045fb2a5000…` (CRLF) |

Every run stayed within its cap and within twice its estimate.

## 3. S2 client (21:39:25–21:41:40, 2 min 15 s, cap 10)

| Group | Output | Result | Exit | Time | SHA-256 (committed blob, primary) | Original |
|---|---|---|---|---|---|---|
| K1 | `client/K1.txt` | 24/24 | 0 | 12 s | `a34a73474c7bbd759ead6927c7382b151589b2c978a27d46dc8979f8c4ce8617` | identical |
| K2 | `client/K2.txt` | 24/24 | 0 | 3 s | `23f055c2e3bce548e9284512264afc27fbfa97b9ea28967eb53b6befcf2298fa` | identical |
| K3 | `client/K3.txt` | 43/43 | 0 | 6 s | `4a112d56939e4a9507ac6d88c276af35600837d4d0d108619807bc0304a97327` | identical |
| K4 | `client/K4.txt` | 37/37 | 0 | 19 s | `31598525987c8af02e9d53427a83dc3cda9e4370d9cfe2aa55c1b5d7d0f31fe3` | identical |
| K5 | `client/K5.txt` | 34/34 | 0 | 13 s | `438696a3db3ee83436fc358ac77b5ef318d3234b7c2461f83f9643a865cb1852` | identical |
| K6 | `client/K6.txt` | 97/97 | 0 | 32 s | `8a696553d1b10a18c13ab7a7c6dbdf113a29aaa50a20ab9f09cbaa2c3e5bdcae` | identical |
| K7 | `client/K7.txt` | 30/30 | 0 | 15 s | `0fc02fdea6cd82205673369d12016bad995d7767b329e4d51b92a02f9541f172` | identical |
| K8 | `client/K8.txt` | 101/101 | 0 | 15 s | `82a58a713f80c44ddc6b57a52ef77acb66a09242fc8796e5786bf616f98add17` | identical |
| K9 | `client/K9.txt` | 85/85 | 0 | 9 s | `5be2ee1db1d5244e048f7f18ece237e38895294029d8f80a2f6856cb6fcdf2f5` | identical |

The files in each group are those in the plan's §3.2.

## 4. Data check

All 33 output files were searched for passwords, tokens, keys, connection strings, e-mail addresses and SSN-like numbers. The only matches are a test file name (`TemporaryPasswordGeneratorTests.cs`) in two build warnings. The outputs hold commands, the local repository path, timestamps, test names and summaries only.

## 5. Carried forward

- **Six date-display gaps** (plan §3.1): the appointment panel "When", the patient appointments tab, the patient search date of birth, the merge screens' date of birth, the billing responsibility `effectiveFrom`, and the case-document option title. Each needs a pre-change test on unchanged product code before it is converted.
- **Measured times** replace the plan's estimates in later slice 8 run plans.
