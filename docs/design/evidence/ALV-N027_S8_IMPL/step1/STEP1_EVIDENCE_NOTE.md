# ALV-N027 slice 8 step 1: evidence note

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-04.
- **Plan:** `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 3 (review R03), step 1 and §1a.
- **Reviews (committed byte-unchanged in `.alveara/reviews/ALV-N027/`):** step 1 code review R01 (`S8-STEP1-CODE-R01.md`, `7b13f63d…`), failure review R01 (`S8-STEP1-FAILURE-R01.md`, `9d65372c…`), diagnostic review R02 (`S8-STEP1-DIAGNOSTIC-R02.md`, `0ea9026e…`), results review R03 (`S8-STEP1-RESULTS-R03.md`, `f0c789cd…`).
- **Hashes:** committed-blob SHA-256 (`git show <commit>:<path>`).

## What step 1 adds

- Migration `20261205041805_PracticeDateFormat`: `PracticeSettings.DateFormat nvarchar(8) NOT NULL DEFAULT N'MDY'` (backfills the existing row) and `CK_PracticeSettings_DateFormat`, with its SQL frozen in the migration.
- `PUT /api/config/practice/date-format` (ManagePracticeConfiguration, CSRF): 400 `date_format_invalid`; 409 `practice_not_configured`; an unchanged value returns the current view with no write and no audit, before the version check; a change needs the current version (409 stale, 400 missing) and is audited as `PracticeDateFormatChanged` with the old and new codes only.
- `practiceDateFormat` in `GET /api/auth/permissions` and `dateFormat` in the practice view (MDY without a row).

## Contract corrections (approved in code review R01; recorded in the amendment and plan)

1. **Route:** the amendment and plan said `/api/configuration/...`; the controller's prefix is `api/config`. Both documents now say `PUT /api/config/practice/date-format`. (The verify-first proposal keeps its original wording as the reviewed record.)
2. **No-op before the version check:** an unchanged value never checks the version, so an idempotent retry is safe. Both documents now say so.
3. **The normaliser test class** was approved in R01 and then removed under diagnostic review R02 (below).

## The CHECK proof: two separate kinds of evidence

- **Behaviour (direct SQL), the equivalence proof:** on the installation's case-insensitive default collation (`SQL_Latin1_General_CP1_CI_AS`, asserted `_CI_`), 12 values are each refused with error 547 and leave the row unchanged: `mdy`, `Mdy`, `dmY`, `MDY `, `MDY  `, ` MDY`, `MDYX`, `MD`, empty, `ISO`, `MDY` + tab, `MDY` + non-breaking space. Exactly `YMD`, `DMY` and `MDY` are stored byte-exactly. Up -> Down -> Up installs the same definition, and the existing row is backfilled to MDY.
- **Two exact text pins (diagnostic review R02, option (a)):**
  1. the live model's CHECK equals the migration's frozen `CheckSql` character for character;
  2. the installed `sys.check_constraints.definition` equals SQL Server's stored form exactly as captured in the diagnostic run: `((([DateFormat]) collate Latin1_General_BIN2=N'DMY' OR ([DateFormat]) collate Latin1_General_BIN2=N'YMD' OR ([DateFormat]) collate Latin1_General_BIN2=N'MDY') AND datalength([DateFormat])=(6))`.
- **Not claimed:** that the frozen text and the stored text are equal. SQL Server rewrites `IN (...)` as a reversed OR chain with its own parentheses; a normaliser able to equate them could hide a grouping change, so equivalence rests on the behaviour proof above.

## Runs

### Segment 1 (22:23:52–22:24:43), stopped at S1-1

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| B0 | `S1-B0-build.txt` | build, 0 errors | 2 s | `59538acdafa5ccee08c3610eb39da6e34a65503648d1fb27b61324b53e0236bf` |
| S1-1 | `S1-1-PracticeDateFormatMigrationTests.txt` | **failed** (1/2) | 32 s | `7ac82ccafa0e8da3f778f7d7c7a76dfcfc5e792cbc56842e24f0e2fc9a12e918` |

S1-1 failed at the then three-way normalised text comparison: SQL Server's stored form differs from the frozen text by more than formatting. The direct-SQL checks before it had passed.

### Diagnostic (failure review R01; 22:26:46)

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| R0 | `S1-R0-build.txt` | build, 0 errors | 7 s | `55cfd7bb108621013f2c5e730454337a3636bc35dd41c54ffa6d1a83fb56fc26` |
| S1-1-diagnostic | `S1-1-diagnostic-PracticeDateFormatMigrationTests.txt` | **failed** (captures the full stored text) (1/2) | 33 s | `aa10b797cf54b1772940d1eb539f41192a789483122e572b4f1a5bd8299669b7` |

### Resumed segment (diagnostic review R02, option (a); 22:29:51–22:38:03, 8 min 12 s, cap 15)

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| R1 | `S1-R1-build.txt` | build, 0 errors | 7 s | `1e01bc2dd0aeea10f8b188863bb807f67c4c04bc5989028d08b85dd630879dda` |
| S1R-1 | `S1R-1-PracticeDateFormatMigrationTests.txt` | passed (2/2) | 31 s | `c44a3b3b3cdcc463c42a6510f36fc29e2ea895e638609bb1c0a6345b2690b2ec` |
| S1R-3 | `S1R-3-PracticeDateFormatTests.txt` | passed (15/15) | 82 s | `ded0f5d2cf791ad4154403ab70d6690697149396449d300308822a81a3c90e48` |
| S1R-4 | `S1R-4-RealMigrationInventoryTests.txt` | passed (pin 45) (5/5) | 4 s | `70662d91e64922909dc261b4f6de6dc0005418d3b5ac378e8e3ee4d3aaa12a45` |
| S1R-5 | `S1R-5-PracticeConfigurationServiceTests.txt` | passed (21/21) | 95 s | `3f894522360041c0fb7e018754b5ac81b29f9ab0e139b404471674044278090e` |
| S1R-6 | `S1R-6-VisitWorkflowSettingsTests.txt` | passed (6/6) | 48 s | `03167f3d1f415c196a72dde4bd9173b2b7dd06ab3e6e76eec7c6d88d88d6777f` |
| S1R-7 | `S1R-7-ConfigurationApiTests.txt` | passed (10/10) | 65 s | `65f2d089fcd82f3e342e6c5c6ab0d22f627c8dc22cd691f3abca8edb9bf89606` |
| S1R-8 | `S1R-8-PracticeTimeZoneSessionTests.txt` | passed (6/6) | 45 s | `7f35ed9cb3e2fac6770d2196aa4ae4bb9b9670b641b417ce988bdd3f3c27aa7d` |
| S1R-9 | `S1R-9-AuthControllerPermissionMatrixTests.txt` | passed (8/8) | 55 s | `ad1aae91d29088cdab989de2359eea63f1c25fe0c6d791cc513918497a236759` |
| S1R-10 | `S1R-10-UserPreferencesApiTests.txt` | passed (3/3) | 39 s | `fbcac996a390322170487ab6d28565fed3398336465b15f55021f855259c9a90` |
| S1R-11 | `S1R-11-model-check.txt` | no pending model changes | 6 s | `b9f99426f53935101f3ee608c0e35301815061382d9993615a817860d724aa91` |

S1R-2 does not exist: its class (the normaliser tests) was removed under R02. Leftover databases were 1 0 0 before and after every segment; nothing targeted `AlveraDev`.

## Step 1 files (committed blob)

- `src/Alveara.Api/Architecture/Configuration/ConfigurationEntities.cs` `662c3233ba262ad53ee1d4a2b36f6fdd8a212c047fbe83847cb5f16b92ac2191`
- `src/Alveara.Api/Architecture/Configuration/ConfigurationSupport.cs` `003125ad64116a4c53387e6cefa99bbb886fdd206fb1c810af796bfbf67f4d6a`
- `src/Alveara.Api/Architecture/Configuration/PracticeConfigurationService.cs` `4168486011922aef49667f69e46d049f743a9f72f37510e41b7db9ee0aa718dc`
- `src/Alveara.Api/Architecture/Configuration/PracticeDateFormats.cs` `68fb436522c156329ba7ca8095c2a05f1c8a85774466d0ec34ce6b41785554ed`
- `src/Alveara.Api/Controllers/AuthController.cs` `5904fc281d1913beef306ae45ef01131aaa73b55004bcba5e57b20b94149c5de`
- `src/Alveara.Api/Controllers/ConfigurationController.cs` `98698222e4b04566eebf1bd634397a39b980d578a88237b904e7d325ada0e59b`
- `src/Alveara.Api/Data/AlveraDbContext.cs` `c2599f4e0738569f398b334dce70cbc2ac7aa428edc748ef5f1dd0059ed8f5c5`
- `src/Alveara.Api/Migrations/20261205041805_PracticeDateFormat.cs` `a2916d04e544ddc828b1ec4e9150d97480f818967180dea147a70cf5e715a5b4`
- `src/Alveara.Api/Migrations/20261205041805_PracticeDateFormat.Designer.cs` `8727060d4a9db6f3d04eb3bc37707ead3e45fdaf6e64951ce6489bd340594cd5`
- `src/Alveara.Api/Migrations/AlveraDbContextModelSnapshot.cs` `bc3a7661c15749543519fbdf2a3926042739a0c1feac760c8824ad0cd848eafa`
- `src/Alveara.Api.Tests/PracticeDateFormatMigrationTests.cs` `17757c37ef09fba486ad6952afdbcc1778ae452ca0d8e477b0222f202f115798`
- `src/Alveara.Api.Tests/PracticeDateFormatTests.cs` `4685a66bc6f0dbb836912124a4a268e4b39fd1c340447effcbdc2358fe6a4d0b`
- `src/Alveara.Api.Tests/RealMigrationInventory.cs` `ee62f1cc1ee012aef8b029922c3021c54117689661d593983fa089a7704c3370`
- `src/Alveara.Api.Tests/RealMigrationInventoryTests.cs` `3edd493e5bdc504294f5ccba94e66f83efd5237e036b0786c74b6278cafcfe9e`
