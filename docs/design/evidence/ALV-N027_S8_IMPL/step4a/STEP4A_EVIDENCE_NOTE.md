# ALV-N027 slice 8 step 4a: evidence note (in progress, not a closure)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:** brief amendment 02 revision 2; implementation plan revision 4; step 4a code reviews R01 (`0e221c00…bc29`), R02 (`52c278bc…cc4d`) and diagnostic review R03 (`ae343af1…040b`).

## Outputs, in order

| File | What | Result |
|---|---|---|
| `S4A-0-ef-migrations-add.txt` | `dotnet ef migrations add PrintIssueVersions` (R01) | exit 0, 25 s. Generated only the three CHECK drops and re-adds; the scaffolded body was then replaced by the frozen draft. |
| `S4A-1a-build-failed-Clock.txt` | test project build before the diagnostic run | **failed**: 2 errors CS0103, `Clock` not in context (kept, R03) |
| `S4A-1b-build.txt` | rebuild after the import repair | exit 0 |
| `S4A-2-diagnostic-PrintIssueVersionsMigrationTests.txt` | the one approved diagnostic run (R02) | 4/5. The single failure was the **expected** placeholder-pin failure in clone A, which printed all three installed definitions. It is a diagnostic, not a pass. Residue 1 0 0 before and after. |
| `S4A-3-build.txt` | build after the pins were replaced (R03) | exit 0 |
| `S4A-4-PrintIssueVersionsMigrationTests.txt` | migration tests with the captured pins | 5/5, 49 s, residue 1 0 0 before and after |
| `S4A-5-RealMigrationInventoryTests.txt` | inventory (pin 46) | 5/5, 4 s, residue 1 0 0 before and after |
| `S4A-6-model-check.txt` | `dotnet ef migrations has-pending-model-changes` | "No changes have been made to the model since the last migration.", exit 0 |

## Process deviation: the missing-import repair

- **What happened:** the first build of the test project after the R02 edits failed. `PrintIssueVersionsMigrationTests.cs` used `Clock` without `using static Alveara.Api.Tests.SchedulingTestSupport;`, the import every sibling test class uses.
- **Why it is a deviation:** the code shown for review in R01 and R02 had never been compiled. I added the missing line, without showing it first, to reach the approved run.
- **What the repair changes:** one `using static` line only. It changes no assertion and no behaviour, and the build-failure output is kept.
- **Lesson:** compile, or at least type-check, review code before presenting it as ready, and say so when it has not been compiled.

## Installed definitions (SQL Server's stored form, captured in S4A-2, pinned in S4A-4)

```
CK_PrescriptionIssues_Template       = ([TemplateVersion]='p2' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'p3' AND datalength([TemplateVersion])=(4))
CK_TreatmentPlanCopyIssues_Template  = ([TemplateVersion]='v2' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'v3' AND datalength([TemplateVersion])=(4))
CK_ClinicalRecordCopyIssues_Template = ([TemplateVersion]='v1' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'v2' AND datalength([TemplateVersion])=(4))
```

SQL Server drops the grouping brackets around the AND branch. This is equivalent because AND binds tighter than OR, and the clone A and clone B accept and refuse results prove it by behaviour.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified against the commit afterwards. Working-copy hashes may differ by line endings and are not primary.

| File | Committed-blob SHA-256 |
|---|---|
| `src/Alveara.Api/Architecture/Pdf/PrintIssueVersionChecks.cs` | `2701cc1f0db7d8ac24cc4f1f1f4b62cd9445ebb5748056ec3bd6fb74123d7c08` |
| `src/Alveara.Api/Data/DataExportHistoryModel.cs` | `0fb678fe46cc25d33f7a49eb7a8607dfe20e65cf46b2ada23cd466272af1fe67` |
| `src/Alveara.Api/Data/PrescriptionWorkflowModel.cs` | `b4039c88b546f109e68ff1bbef8c30531ae1ec1cae95966e5d08fce289a64da1` |
| `src/Alveara.Api/Data/TreatmentPlanRevisionModel.cs` | `5a23c0e049f8d704def1c428dec1fd0da51804f50a00a6ccdc3b971e47735b03` |
| `src/Alveara.Api/Migrations/20261205165434_PrintIssueVersions.cs` | `8fa87253eb120c6a4b0a4b8a9d1026bd04f1115962c84d8abaca11c2c2aa07f4` |
| `src/Alveara.Api/Migrations/20261205165434_PrintIssueVersions.Designer.cs` | `66eee31faad6a8b0898d4364db6cef8bd088380aa3375803eff0360b6887d260` |
| `src/Alveara.Api/Migrations/AlveraDbContextModelSnapshot.cs` | `0de345fbc3a72599096c978cfe580b407f797ad37e1701cc7acfa8a854971834` |
| `src/Alveara.Api.Tests/PrintIssueVersionsMigrationTests.cs` | `c626a06c539f1798161f3452928c5969a33f549a8c5195488add31f41f5deeec` |
| `src/Alveara.Api.Tests/RealMigrationInventory.cs` | `a50a50529798badf97e7c0f2311be920cd440b7f4b207f877a969b510c3f807b` |
| `src/Alveara.Api.Tests/RealMigrationInventoryTests.cs` | `eb3916271fff422319196ef24bacb071ba3816b97bf88cd1b0e23c2638d7c354` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-STEP4A-CODE-R01 (`0e221c00…bc29`), S8-STEP4A-GENERATED-R02 (`52c278bc…cc4d`), S8-STEP4A-DIAGNOSTIC-R03 (`ae343af1…040b`), S8-STEP4A-RESULTS-R04 (`dab7fd3e…5126`).

## Not done (not approved)

The restore of the step 4b stash `b5a018f4c995c7761448753ace6bbf01d930f6cd`, any push and any checkpoint. The stash and the scratch copies are untouched.
