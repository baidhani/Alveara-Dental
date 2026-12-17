# ALV-N028 Stage 1 freeze record, revision 13 (W26 registration assertion and failure-only diagnostics)

**The candidate is the commit that adds this file.** Its parent is `56e553d79dc692c04056b388fa6e44b81c45c587`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `f02e9383591a2b919eb4730d3ea553179b4b4520` (`FREEZE_RECORD_R12.md`).
  - Its Window 1 run, `20261214-231757-w1-a0970911`, passed 50 steps and stopped at F-chrome-W26: test 11 "PATIENT SWITCH" showed "Could not load the patient" instead of "No forms yet". No server, proxy or connection error was logged. Window 2 did not start.
  - Browsers and the leak inventory were unchanged. All evidence is kept; `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R12.md` are kept unchanged.
- **Authority:** owner approval of 2026-12-15 (Option 1, then the R13 Go). Window 1 reruns, and Window 2 follows directly if it passes. Window 3 needs separate approval.

## Diagnosis (before any change)

Five standalone F-chrome-W26 runs with a temporary trace and full `/api/patients` logging (never committed; `alv-n028-f3-proof\r13-diag\run-1..5`): all PASS 12 of 12, registration 201 with a valid id, every `/api/patients*` response 2xx, no page error. The only connection reset in each run is test 7's deliberate one on `POST /api/forms/{id}/sign`. The failure did not reproduce; cause unknown. Recorded as **U-131**, cross-referenced to U-104 and U-128 with no claim of a common cause. Traces stay private in Test-Data.

## Changes (test only; no product change, no retries, no timeout change)

- **`forms-real-backend.spec.ts` test 11:** asserts the second patient's registration returns HTTP 201 and an RFC 4122 version-4 GUID before navigating.
- **`e2e/support/failureDiagnostics.ts` (new), wired to the front-desk context:** records method, route pattern (GUIDs and numeric segments replaced, query dropped), HTTP status or network error, content type, and page errors (name plus redacted, truncated message). No headers, tokens, request or response bodies are read. Written to `<out>\desk-failure-diagnostics.txt` and the log only when a test fails.

## Checks

- **W26 passes unchanged** on Chrome, Edge and Firefox, evaluator PASS, no diagnostics file written (`r13-verify`).
- **Deliberate-failure control** (temporary edit, not committed; spec restored): evaluator FAIL as expected, diagnostics file written; it holds no GUIDs, query strings, bodies or names (`r13-control`).
- **SecretScan:** 0 hits on `r13-diag`, `r13-verify`, `r13-control`, `r13-checks`.
- **Self-tests:** R-1 PASS 58, R-2 PASS 163 (162 + 1 skip). Client `tsc --noEmit` PASS.
- **Consistency:** plan `--check` PASS, 133 steps (sha256 unchanged); coverage `--check` current.
- **Leak inventory:** 33 databases, 9 files, 16 folders, 211 run folders, 0 logins (unchanged).
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `src/alveara-client/e2e/forms-real-backend.spec.ts` | `add203b8024e2c8c1e1df96149a2d8f299f1923080f680acda96f2a01baf8a90` |
| `src/alveara-client/e2e/support/failureDiagnostics.ts` | `02d6842b543cd8b3d7d78ab8fc17a3d00709e3b42a331b77a43540299365d2ca` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `26f8ec20d8c61e82b78202964675241b1e61dc22113a63214b9a47fa48df4951` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
