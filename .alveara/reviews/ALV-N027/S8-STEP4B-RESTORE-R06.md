# ALV-N027 Slice 8 Step 4b restore review R06

Status: CRLF-only diagnosis accepted. APPROVED for exact-byte restoration and cleanup, subject to the checks below. Step 4b implementation remains unapproved.

## Independent checks

- The recorded stash SHA `b5a018f4c995c7761448753ace6bbf01d930f6cd` is still the sole stash entry after `apply`.
- All ten scratchpad files hash to the isolation inventory. Seven restored working files match their inventory hashes exactly.
- The three differences are limited to line endings. Removing CR from CRLF pairs in each restored file gives bytes identical to its scratch copy:
  - `src/Alveara.Api/Architecture/Prescribing/PrescriptionIssues.cs`: 167 CRLF pairs; expected `1c5ca864e1f6e35ee03271bff25508d014de48617279024d1c403366842eb229`.
  - `src/Alveara.Api/Architecture/Prescribing/PrescriptionPdf.cs`: 84 CRLF pairs; expected `efd3419ab907633c4f0736e8c5755dfe600791308d277dd36f5c1ed6c28025bb`.
  - `src/Alveara.Api/Architecture/Pdf/PrintDates.cs`: 37 CRLF pairs; expected `bc08c30391363bdd4a4c8fd7c4886d672e05dd56813a30409f9d7d1ecd9fa254`.
- Both unrelated files still hash to the isolation record.

## Ruling

Restore the original bytes for those three files from their already-verified scratchpad copies, preserving their relative paths. Then check all ten working-copy SHA-256 values against the plan inventory again. This achieves the plan's exact-hash requirement without creating an exception for the partial-work baseline.

If all ten are exact and the two unrelated files remain unchanged, drop only the stash entry whose SHA is `b5a018f4c995c7761448753ace6bbf01d930f6cd`, then remove the scratchpad copies as the approved plan specifies. If a copy, hash check, stash identity check, or cleanup fails, stop and retain whatever reference remains; report the state without editing other files. Record the CRLF detour and this ruling in the Step 4b evidence.

This approval covers the restore cleanup only. Do not continue builder work, build, test, commit, push, or checkpoint under this ruling.
