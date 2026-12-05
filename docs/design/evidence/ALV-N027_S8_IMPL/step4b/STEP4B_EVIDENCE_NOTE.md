# ALV-N027 slice 8 step 4b: evidence note (print by recorded version)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:** implementation plan revision 4, step 4b; Amendment 01 A3/A4; reviews R07 (restore complete), R08 (code review: field-specific date assertions before running), R09 (segment B failure), R10 (focused results accepted for evidence preparation).

## What changed

| Document | New issues record | Old versions |
|---|---|---|
| Prescription | `p3`: `prescription/p3` with a ready `issuedDate` (no `.slice(0, 10)`) | `p2` unchanged. Its input also carries the unused `issuedDate` (kept by R08); its rendered text is unchanged. |
| Treatment-plan copy | `v3`: issued, produced, "Prepared … on", "planned for" and phase "target" by recorded version | `v2` unchanged (`issued[..10]` equals the ISO day) |
| Clinical-record copy | `v2`: title, produced and the whole readable-record body via `ReadableRecordLoader.LoadAsync(…, style)` and `PracticeTimeText` (26 section sites plus 3 summary sites) | `v1` replay keeps ISO. The data-export package and the stand-alone readable record keep ISO (the default style). |
| Financial | content version 5 (`CurrentTemplateVersion = 5`, `IsSupported` 1–5); `statement/v5`, `receipt/v5` | Versions 1–4: `financial-legacy/v1`, `statement/v4`, `receipt/v4` unchanged |

- **One date writer:** `Architecture/Pdf/PrintDates.cs` writes ISO, or `d MMM yyyy` / `d MMM yyyy HH:mm` in invariant culture.
- **How each builder picks the style:** from the recorded version, by exact (ordinal) comparison, so a legacy variant such as `P3` keeps ISO.
- **Old template folders and manifest entries:** unchanged.
- **The five new manifest pins:**

| Pin | SHA-256 |
|---|---|
| `prescription/p3` | `d77608b20c82dfccbf5fbb5ffa839a39e6f1f029c164ada7b1273eaef570f871` |
| `treatment-plan-copy/v3` | `4cad7ef536328abc62c3e8961c2fca9572806fe37679e1f7938a367996aef15d` |
| `clinical-record-copy/v2` | `7ada381b1e2239d822bda3a370a7066806a8272adcc2b1a4b37e45c79c560276` (same text as v1) |
| `statement/v5` | `b0bac43ed35c5d1629ee06f21d5c1d73fae40a93b6b925cf0376ad0f8c625546` (same text as v4) |
| `receipt/v5` | `b0bac43ed35c5d1629ee06f21d5c1d73fae40a93b6b925cf0376ad0f8c625546` (same text as v4) |

## Tests

**Changed assertions.** Each keeps the same element and date; only the version or the format changes:

| File | Lines | Change |
|---|---|---|
| `PrescriptionWorkflowApiTests` | 194, 369 | `p2` → `p3` |
| `PrescriptionWorkflowApiTests` | date-of-birth theory | same dates, in the print form |
| `TreatmentPlanCopyApiTests` | 160, 168 | `v2` → `v3` |
| `ClinicalRecordCopyApiTests` | 84–85 | `v1` → `v2` |
| `ClinicalRecordCopyOwnershipTests` | 76 | `v1` → `v2` |
| `BillingStatementsApiTests` | the two version 4 tests | renamed to version 5: row version, `template version 5`, audit `statement v5`, plus the print-form checks |
| `BillingDocumentTemplateVersionServiceTests` | 129 | the "unknown" stored version 5 → 6 (R09, the inventory gap below); comments at 129, 139, 171 and 193 corrected to "5 since ALV-N027 slice 8" |

**New tests:**
- **`PrintDatesTests`** (22 tests, no database): the date writer; every builder's `StyleFor`; the new versions recorded; `PracticeTimeText` in both styles; every treatment-plan copy date field in v3 and v2.
- **`FinancialDocumentTemplateVersionTests`:** version 5 content equals version 4's apart from the version, with its own hash.
- **API theories under MDY, YMD and DMY:** each new version prints every date in print form and no ISO date.
  - Per R08, the prescription and financial dates are checked field by field:
    - **prescription:** header issued and produced, "Date of issue" (both from the issue row), "Date prescribed", date of birth (from the patient row), and "Cancelled on";
    - **financial:** the issued and produced header, every line's recorded date and every open charge's service date (each as its table row), "As of" and "Received", all from the document's own issued content.
- **Old-version reprints:** p2, v2, version 4 and v1, each with its own template and ISO dates; prescription and financial are checked field by field. The tables are append-only, so inserting is allowed (accepted by R08):
  - the p2, v2 and version 4 tests insert a copy of a real issued row, recorded with the old version;
  - the clinical-record copy v1 test inserts a constructed v1 row directly, then replays it by its key.
- **`ReadableRecordLoaderTests`:** on a real chart, the print-form record is the ISO record with each date rewritten, and nothing else differs.

## Runs (full outputs in this folder)

This folder holds 25 files: 23 build and test outputs, plus `S4B-0-code-diff.txt` and this note.

**Residue is agent-reported.** The before and after counts were taken by the runner around each segment, not inside every class output, so they appear in the runner's report and here, not in each file.

| File | What | Result |
|---|---|---|
| `S4B-1-build.txt` | build | 0 errors |
| `S4B-A1` … `S4B-A10` | segment A: PrintDates, PrescriptionPdfText, FinancialDocumentTemplateVersion, BillingDocumentBuilder, PracticeTimeText, PdfEngine, PrescriptionWorkflowApi, BillingStatementsApi, TreatmentPlanCopyApi, ClinicalRecordCopyApi | 10/10 classes, **194/194**, 598 s; residue 1 0 0 before and after |
| `S4B-B1-run1-ReadableRecordLoaderTests.txt` | segment B, first run, class 1 | 9/9 (renamed `run1` before the rerun; kept) |
| `S4B-B2-failed-BillingDocumentTemplateVersionServiceTests.txt` | segment B, first run, class 2 | **7/8, stopped**; the inventory gap below. The other six classes did not run. Residue 1 0 0 |
| `S4B-2a-build-before-fix-applied.txt` | a build taken after an edit script aborted (the stale comment occurred three times), so on the UNFIXED tree | 0 errors; not used for any run |
| `S4B-2b-build.txt` | build with the R09 fix | 0 errors |
| `S4B-B1` … `S4B-B8` | segment B rerun: ReadableRecordLoader, BillingDocumentTemplateVersionService, BillingDocumentService, PatientReadableRecordService, PatientDataPackageService, ClinicalRecordCopyOwnership, PrescriptionIssueOwnership, TreatmentPlanCopyIssueOwnership | 8/8 classes, **64/64**, 523 s; residue 1 0 0 before and after |

Every class stayed under 5 minutes and each segment under 15. No EF model check was run: step 4b changes no model.

## Test-inventory gap (R09), not a U-finding

- **What happened:** `BillingDocumentTemplateVersionServiceTests.A_document_with_an_unknown_template_version_is_refused_not_rebuilt_with_the_current_one` stored a document as version 5 to stand for an *unknown* version.
- **Why it failed:** step 4b deliberately made version 5 supported. The document was then rebuilt as a real version 5, and the hash check refused it with `document_content_changed` instead of `document_template_unsupported`.
- **Why it is a gap, not a defect:** the product behaved as intended. The test was missing from the plan's churn list.
- **Fix:** the stored version becomes 6, the same value U-093 uses in `FinancialDocumentTemplateVersionTests`. The assertion is unchanged.

## Disclosures

- **`S4B-0-code-diff.txt` predates later test edits.** It is the diff shown for code review R08. The following test edits came after it:
  - the R08 field-specific assertions (`PrintDateAssertions` expected-value helpers and `FinancialDates`; `PrescriptionDatesAsync`; their calls in the billing and prescription tests);
  - the R09 fix;
  - the four comment corrections.

  The committed tree is the record.
- **Renamed files:** two first-run segment B files were renamed (`-run1-`, `-failed-`) so the rerun's outputs could take the plain names. Their contents are unchanged.
- **Comments changed after the rerun:** the comment-only corrections at lines 171 and 193 (R10) were made after the segment B rerun. No code or assertion changed, so no rebuild or rerun was made for them.
- **Unrelated build warning:** the only warning in a touched file is the existing CS8604 at `BillingStatementsApiTests.cs:67`, which step 4b did not change.
- **Evidence scan:** the outputs carry no secrets and no patient data. The only matches are build warnings that name `TemporaryPasswordGeneratorTests`.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified against the commit afterwards. Working-copy hashes may differ by line endings and are not primary. The five template blobs equal their manifest pins.

| File | Committed-blob SHA-256 |
|---|---|
| `src/Alveara.Api.Tests/BillingDocumentTemplateVersionServiceTests.cs` | `b4771cfd706cf8102e034df51e68ed6e4c6c7212a9e6875669cac7f69efbf7ce` |
| `src/Alveara.Api.Tests/BillingStatementsApiTests.cs` | `46dc35292383b04a98cc099774f7b3199f9f12f81fde52d46cfd2070dbe29df2` |
| `src/Alveara.Api.Tests/ClinicalRecordCopyApiTests.cs` | `45ad5940b51163f9cae7e981f3f002cc7199b1694381705360bf22d8dc012c23` |
| `src/Alveara.Api.Tests/ClinicalRecordCopyOwnershipTests.cs` | `0c710e5dd7a512fa7175016e3a84052cc3bfb05331b69638c46dd2d6527c7bc2` |
| `src/Alveara.Api.Tests/FinancialDocumentTemplateVersionTests.cs` | `f57f930a25caf33f5c69e356d286e1626034c120f6577702626dea455b241bcd` |
| `src/Alveara.Api.Tests/PrescriptionWorkflowApiTests.cs` | `0097ee12d105d12fae582cbfa81204cd55d779e67b36ff55f0e23bb0ce1ca449` |
| `src/Alveara.Api.Tests/ReadableRecordLoaderTests.cs` | `2d64903c279ddda04e0e562da0ee71625392090f19917eacc932913941fcd1ae` |
| `src/Alveara.Api.Tests/TreatmentPlanCopyApiTests.cs` | `e5d8e41278dc411947e98e0550deb04868cb47581a039a63c30af7d4084c9cdb` |
| `src/Alveara.Api/Alveara.Api.csproj` | `a6cbaf1afd3d16401ca9cd25ecaa7ce737176c60286ab72653b6c34462446dc7` |
| `src/Alveara.Api/Architecture/Billing/FinancialDocumentBuilder.cs` | `1df8bfeece3e886e00433756b6ce70f8465431adfc0140fb540557c389dbcb5f` |
| `src/Alveara.Api/Architecture/Billing/FinancialDocumentPdf.cs` | `cab91a58ebfd31792ca7327a03f3e808c5f57f04774017b59c9107c69195851c` |
| `src/Alveara.Api/Architecture/Patients/Portability/Package/ClinicalRecordCopy.cs` | `b365360050a42381552979057886fdd42b4d8c4e064db10c20636bdd5b7ac08f` |
| `src/Alveara.Api/Architecture/Patients/Portability/Package/PracticeTimeText.cs` | `7e30a6c275b2466463d14fd818ab6e2f7212731a5d0086855bdd0decefd41d78` |
| `src/Alveara.Api/Architecture/Patients/Portability/Package/ReadableRecordLoader.Administrative.cs` | `71c0eef3732c713c3b377b3f68bb6bb456818d9bc984a21182aa70b3f821a2f6` |
| `src/Alveara.Api/Architecture/Patients/Portability/Package/ReadableRecordLoader.Clinical.cs` | `6ac1f6bd97174bb15f16bc40117b98108e94470acfa27da00c2b1c4ba31b0996` |
| `src/Alveara.Api/Architecture/Patients/Portability/Package/ReadableRecordLoader.cs` | `e53dc8bffd5b0747e3310ffb75cfae8a71c3101eed0f6a2de135c90aa69e9aeb` |
| `src/Alveara.Api/Architecture/Prescribing/PrescriptionIssues.cs` | `1c5ca864e1f6e35ee03271bff25508d014de48617279024d1c403366842eb229` |
| `src/Alveara.Api/Architecture/Prescribing/PrescriptionPdf.cs` | `efd3419ab907633c4f0736e8c5755dfe600791308d277dd36f5c1ed6c28025bb` |
| `src/Alveara.Api/Architecture/Treatment/TreatmentPlanCopyIssues.cs` | `eb66349608d68560e4c8dde4ae8df45f2e85b4ada48fddcb39a299f203d8eccc` |
| `src/Alveara.Api/Architecture/Treatment/TreatmentPlanCopyPdf.cs` | `78f08399e753e46f55f9192909026c7be91e6d2a0d3784d7da211d8839e2fed8` |
| `src/Alveara.Api/Pdf/Templates/templates.manifest.json` | `5a52511fe91449a9b616dbc92f82295c83ded964c3233123df4a1266d8c1973c` |
| `src/Alveara.Api.Tests/PrintDateAssertions.cs` | `6a2ccb5404b982f98ae0c70f5cb96802dd203e872047916f0f96ada593421809` |
| `src/Alveara.Api.Tests/PrintDatesTests.cs` | `e07f8ec87d14898a5073c98dfdde8acff19b8644239e2b0b843a29f47d67cdfe` |
| `src/Alveara.Api/Architecture/Pdf/PrintDates.cs` | `bc08c30391363bdd4a4c8fd7c4886d672e05dd56813a30409f9d7d1ecd9fa254` |
| `src/Alveara.Api/Pdf/Templates/clinical-record-copy/v2/main.typ` | `7ada381b1e2239d822bda3a370a7066806a8272adcc2b1a4b37e45c79c560276` |
| `src/Alveara.Api/Pdf/Templates/prescription/p3/main.typ` | `d77608b20c82dfccbf5fbb5ffa839a39e6f1f029c164ada7b1273eaef570f871` |
| `src/Alveara.Api/Pdf/Templates/receipt/v5/main.typ` | `b0bac43ed35c5d1629ee06f21d5c1d73fae40a93b6b925cf0376ad0f8c625546` |
| `src/Alveara.Api/Pdf/Templates/statement/v5/main.typ` | `b0bac43ed35c5d1629ee06f21d5c1d73fae40a93b6b925cf0376ad0f8c625546` |
| `src/Alveara.Api/Pdf/Templates/treatment-plan-copy/v3/main.typ` | `4cad7ef536328abc62c3e8961c2fca9572806fe37679e1f7938a367996aef15d` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-STEP4A-COMMIT-R05 (`6d092f41…48a3`), S8-STEP4B-RESTORE-R06 (`a03ce7fc…6b58`), S8-STEP4B-RESTORE-COMPLETE-R07 (`4c2a434f…6dea`), S8-STEP4B-CODE-R08 (`5bf01dea…41a6`), S8-STEP4B-SEGB-FAILURE-R09 (`b3a43051…53d1`), S8-STEP4B-RESULTS-R10 (`988e2018…59aa`), S8-STEP4B-COMMIT-R11 (`9359beec…47b7`).

## Not done (not approved)

Push, checkpoint; step 5 (walkthroughs and the campaign).
