# ALV-N028 G9 - stage 8 evidence (prescriptions)

Session CC-20261123-q4vn, 2026-12-12. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-08.spec.ts`, manifest steps S08.0010-S08.0050 (status BUILT), on Alice Anderson (born 1985-03-14, penicillin allergy from stage 5), as dentist1; all six R05 logins for the matrix.

| Step | Source | What it proves |
|---|---|---|
| S08.0010 | 6.07 | Penicillin V Potassium: check = RecordedAllergyMatch, review required; finalize refused 409 `allergy_review_required` and nothing recorded; with the prescriber's own words it finalizes and keeps them; the record says "matched a recorded allergy (Penicillin); the prescriber reviewed it"; a no-match check (Ibuprofen) is never worded as safe/compatible/approved/cleared (F-105 wording, not a blocking id here) |
| S08.0020 | 6.08 | finalize, print (issue 201), amend (original stays Active until the amendment is finalized, then Superseded), cancel (reason required, 400 without), discontinue; every event has actor "R05 dentist1" and a time; Print of a Cancelled, Discontinued or Superseded prescription is refused 409 `prescription_not_active`; a record copy is allowed; the screen shows "Cancelled: it should not be taken or dispensed" and no Print button |
| S08.0030 | 6.09 | frontdesk1 and hygienist1 get 403 on a new draft |
| S08.0040 | Steps 148-150 | for each of the six R05 logins, `/api/auth/permissions` (ViewPrescriptions, ManagePrescriptions) equals the server's answers (records 200 vs 403; an empty draft 400 vs 403) |
| S08.0050 | L581 | the superseded original's history is Finalized, Superseded and names its replacement; the issued PDF (200 application/pdf, %PDF-) read with PdfPig is one page, says "Date of birth 14 Mar 1985", never "13 Mar 1985", and carries no URL or browser header/footer (F-107) |

## Harness change (not product)

`scripts/Invoke-AccumulatedChain.ps1` now passes `Pdf__EngineDirectory` and `Pdf__FontDirectory` (the engine provisioned in Test-Data by `scripts/Install-PdfEngine.ps1`) to the chain API, exactly as `Invoke-RealBackendWalkthrough.ps1` does, and stops at start if the engine is missing. Before it, every PDF answered 503 (engine not ready) - first needed in stage 8, run 28.

The PDF text is read with PdfPig (the library the API tests use) from the local NuGet cache through `dotnet fsi`; the test writes the small script and the PDF into its own Playwright output folder. Nothing is installed.

## Runs (partial, stages 0-8 in numeric order)

| Run | Id | Result | Cause |
|---|---|---|---|
| dev28 | a617c929 | 126 PASS, 1 FAIL | S08.0050: PDF 503 - the chain runner did not configure the PDF engine (harness gap, fixed) |
| dev29 | ee79f760 | **127 PASS, 0 FAIL, exit 0** | - |
| dev30 | 0c44efd4 | **127 PASS, 0 FAIL, exit 0** (16.9 min) | confirmation with F-107 IN_PLACE |

No product change. No credentials or clock tokens in this file.
