# ALV-N027 slice 8 chain repair preparation review R07

Date: 2026-12-05  
Decision: APPROVED to prepare a test-only commit proposal and evidence note for review. No commit, test run, revised freeze, campaign, push or checkpoint is approved yet.

## Reviewed

- The working diff is limited to three assertions in two chain spec files, exactly the sites approved in R06: the 3.13 day heading, the 3.13 week heading and 1.10's signed-out date-of-birth absence check. Each keeps the same element and underlying date, changing only the displayed form to MDY.
- The stopped chain's authoritative `evidence.json` records stage 0, FRESH, exit 1, PASS 42, FAIL 1, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 1. The failed 3.13 and blocked 3.14 cases remain part of the stopped campaign; the client checks did not run.
- The `bulk-import` negative dates are read from `/api/auth/audit-log` details and reasons, not a client-formatted screen date. Leaving their ISO literals is consistent with the display-only scope.

## Reconcile before the proposal

The report says `e2e/` has 64 spec files. `rg --files src/alveara-client/e2e -g '*.spec.ts'` and `git ls-files 'src/alveara-client/e2e/*.spec.ts'` each return **68 tracked specs** on this tree. Reconcile the difference and confirm the final inventory searched all 68, or identify and justify the four excluded files. The gate-b generated copies may remain excluded as ignored output; the tracked source specs may not be silently omitted.

## Evidence proposal requirements

- Keep the original frozen manifest and stopped campaign output unchanged. Put copies of the campaign logs under a clearly named stopped-at-chain evidence directory, with committed-blob SHA-256 as the primary record.
- Include the chain's `evidence.json` and `clock-mode.json`, or an equally verifiable byte-preserved copy, because the chain verdict comes from those files rather than the console. Preserve the original external evidence folder and the automatic failure trace; record the trace's path and hash, and do not relabel it as agent-requested diagnostic capture.
- Include W3's `reports-evidence.json` or otherwise preserve its full 39-call timing record, since the F-157 conclusion depends on it.
- Record P1–P8, backend 339/339, W1–W9 100/100, valid F-157 timing, chain 42/1/0/1, K1–K4 not run, residue and tree checks, and the exact three assertion changes. Do not call the stopped campaign green or closed.
- Stage explicit paths only. Keep the two unrelated files and repository `Test-Data/` out of the proposal. Show the evidence note and exact file list with hashes before requesting a commit decision.
