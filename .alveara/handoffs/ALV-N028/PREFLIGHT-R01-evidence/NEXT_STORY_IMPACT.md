# Next-step impact (ALV-N028 Stage 1 and Stage 2)

- **Freeze inputs:** `docs/stabilization/TRACKED_EXCEPTIONS.json` (22 CLOSED, 0 OPEN), chain manifest sha256 `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250`, the integrated regression manifest from `.alveara/PROGRAM_REGRESSION_LEDGER.md`.
- **Stage 2 chain:** `Invoke-AccumulatedChain.ps1 -RequireNoBlocking` from empty, uninterrupted, on the frozen candidate; it must re-prove every tagged step (closed entries make a failing tagged step FAIL). Launch it in-process (`& ([WildcardPattern]::Escape('<repo>\scripts\Invoke-AccumulatedChain.ps1'))`): a child `powershell -File` from the bracketed folder fails before starting.
- **Migrations since the last approved stories:** AddStaffCreateRequestHash, AddHistoryRecordSequence, RepairMergeGuardDrift (need the populated-copy upgrade rehearsal S2-G).
- **Interfaces:** `POST /api/patients/search` replaces `GET /api/patients?q=`; staff-member create returns 409 `idempotency_key_unverifiable` for legacy rows; readable export and packages follow OD-9/OD-10 and D12.
- **Watch:** U-096 and U-128 (capture diagnostics only on recurrence).
- **Elsewhere:** U-122, U-126 -> ALV-N014; U-004 class -> ALV-N046.
- **Generated file:** after adding a server error code, rerun `node scripts/AuditCodeCatalogue.mjs` (the drift test fails otherwise).
