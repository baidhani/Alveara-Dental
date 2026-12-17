# ALV-N028 Amendment A-H1 — consolidated verification record

Session CC-20261123-q4vn, 2026-12-15. Status: **for owner and independent review before R16.** R16 is not frozen, no window has started, and nothing has been pushed. ALV-N028 stays PLANNED.

Evidence root (outside git, kept): `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\`.

## 1. Authority

- **A-H1 approval (owner):** the production-built client is served by the isolated application host. Dev Vite mode is opt-in only and never a fallback. The C-3 build is reused. Diagnostics are failure-only and redacted. The plan was an A/B comparison, then all 91 host-mode steps, then this record before R16. The independent review conditions are the hosting-proposal review: serving checks, redacted diagnostics, controls, and R1–R15 preserved.
- **Owner order 2026-12-15:**
  - diagnose W23 only;
  - W03 asserts the setup wizard;
  - W47 excludes identifiers, not clinical content;
  - verify W03 and W47 with the evaluator;
  - do not repeat the 88 passing steps.

## 2. Commits (local, unpushed)

| Commit | Content |
|---|---|
| `a0e75bb` | Contract before A-H1: proposal and diagnostic findings only |
| `7eff764` | A-H1: host serving, `ClientServingCheck.mjs`, runner `-Serving host -ClientIdentity`, ChainHost request diagnostics (test host only, active only with `CHAIN_REQUEST_LOG`), browser diagnostics, controls, contract §3.0/3.3/3.9/3.12 |
| `0f7b0ea` | Corrections: W03 setup-wizard assertion, W47 audit-content check (`e2e/support/auditPrivacy.mjs`), 5 audit-privacy proofs, U-134..U-136 |

The contract diff before and after: `git diff a0e75bb 0f7b0ea -- docs/design/ALV-N028_STAGE1_CONTRACT.md`.

**No product source changed.** ChainHost is the test host. The diagnostics middleware is registered only when the request log is configured.

## 3. Expectation deltas

| File | Change | Reason |
|---|---|---|
| `B.json` | +11 cases / +8 methods, now 7,640 / 4,745 | `ChainRequestDiagnosticsTests` |
| `R-2.json` | +9 (`7eff764`), then +5 (`0f7b0ea`), now 177 = 176 + 1 skip | serving controls, evaluator host test, composition guard, then audit-privacy proofs; each diff checked to add only these |
| `environment.json` | allowed prefix `src/Alveara.Api.ChainHost/` | diagnostics source |
| production-composition guard | pins the two diagnostics registrations, which are conditional | flagged for review |

## 4. Controls (all on `7eff764` unless stated)

- **Client-serving controls:** 9/9.
- **Runner refusals, all refused before any test:**
  - inherited dev override;
  - tampered identity;
  - port 5173 busy;
  - missing build;
  - identity passed with dev mode.
- **W11 host:** 13/13, `PASS client serving … 11 of 11 files`.
- **ChainRequestDiagnosticsTests:** 11/11.
- **Diagnostics control:** PASS on chromium, firefox, msedge and chrome. The checker's negative controls fail as designed.
- **Deliberate W11 failure** (temporary, restored with git): correlated browser and server lines; no planted values.
- **Suites:** R-1 58 PASS; R-2 172 PASS (177 after `0f7b0ea`).
- **Plan and coverage:** plan current (133); coverage current.
- **Unchanged lists:** mocked list 262/131/131/131; chain manifest clean.
- **CheckEnvironment:** 33/33 on `7eff764` and on `0f7b0ea`.
- **SecretScan:** 0 hits in all five A-H1 evidence folders. The compressed traces are not scanned and are kept out of git.

## 5. A/B comparison (branded Chrome, 3 interleaved rounds, `ah1-verification-2\ab`)

**30/30 PASS, 0 diagnostics.** Every host run reported serving 11/11.

| Step | Dev (s) | Host (s) |
|---|---|---|
| W26 | 58, 58, 59 | 47, 50, 51 |
| W11 | 56, 58, 56 | 52, 50, 50 |
| W63 | 76, 75, 78 | 62, 61, 60 |
| V-2 | 140, 135, 138 | 118, 114, 114 |
| W20 | 49, 47, 47 | 41, 43, 42 |

## 6. Host-mode sweep, 91 steps (`ah1-verification-2\sweep`, candidate `7eff764`)

**88/91 PASS.** The W02 setup restart passed the serving check after restart 1.

| Step | Result | Diagnosis |
|---|---|---|
| W03 | FAIL | **Test assumption.** After the forced password change, a Practice Owner with setup not started is handed from the Dashboard to `/setup-wizard` (ALV-N034 D-1). The test asserted the Dashboard and raced the redirect. Corrected in `0f7b0ea`; the forced-change and access-restriction checks are kept. |
| W23 | FAIL | **Unexplained.** See §8 and U-135. |
| W47 | FAIL | **Test finding, not a privacy incident (U-134).** `/…\|500\|…/` matched a random audit id beginning `5004dc78`. Corrected in `0f7b0ea`. |

## 7. Corrections verified (`ah1-w03-w47-2`, candidate `0f7b0ea`, host mode, evaluator per step)

- **Build:** BUILD-1, C-3 and the build identity were rebuilt.
- **Results:**
  - `PASS W03`: 5 tests, 4 passed + 1 skip, as the plan expects;
  - `PASS W47`: 15/15.
- **Audit-privacy proofs** (`tests/stabilization/audit-privacy-check.test.mjs`), 5/5:
  - an entry with a 500… id passes;
  - a planted bare `500` dose fails;
  - a planted `500 mg` dose fails;
  - a planted medication name fails;
  - excluded fields are only GUID-valued id fields and the timestamp.
- **Kept unchanged:** the actor, timestamp and audit-count assertions, and the other content checks.
- **After the run:**
  - browsers unchanged: Edge 159.0.4402.55, Chrome 159.0.8154.59;
  - leak inventory identical to before (33 DBs, 9 files, 16 folders, 211 run folders, 0 logins);
  - 0 request logs; ports 5072 and 5173 free.

## 8. W23 diagnosis (`ah1-w23-diagnosis`; one focused traced host-mode attempt)

- **Result:** the attempt **passed 1/1**. The raw trace is kept private in `private-trace\` and not reported. The config change used to trace was restored and verified clean.
- **Sanitized request evidence from the passing run:** the complete-procedures request carried all intended fields: idempotency key, row version, encounter, provider, item ids, and a performed time to the second.
- **The failed sweep run:**
  - `POST /api/treatment-plans/{planId:guid}/complete-procedures` answered 400 `validation_failed`;
  - the page showed a 53-character alert (hashed, not captured);
  - the server logged the acceptance at x.037 s (181 ms);
  - the plan page loaded at x.817; readiness at x.910; submit at x.306 of the next second.
- **Hypothesis, consistent but not proven:**
  - the form fixes the performed time when it opens, truncated to the second (`TreatmentPlanReviewComplete.tsx:43`);
  - that time can be earlier than the millisecond acceptance time recorded in the same second;
  - the server would then refuse "performed before accepted".
- **Not established:** the rejected rule and the field. Per the owner, nothing was changed on the strength of a clean rerun. Open as U-135.

## 9. Findings

**New:**

- **U-134:** W47 fixed. It also reports, without an edit, the same flaw at prescription spec line 435 (`/Amoxicillin|Ann|250/` over a whole record).
- **U-135:** W23 open.
- **U-136:** `owner-transfer-recovery` line 116 makes the W03 assumption. Not edited, awaiting the owner. It passed in the sweep.

**Still open:** U-104, U-128, U-130, U-131, U-133.

## 10. Disclosures

- **Verification run 1 (`ah1-verification`) stopped early.** My monitor's `tail -f` locked the summary file. The partial folder is kept. Run 2 used shared writes and polling.
- **Run 2 ended with exit 1 after "SWEEP DONE"**, before its final checks. I ran them by hand (`leak-after-sweep-manual.json`): no change.
- **First W03/W47 attempt (`ah1-w03-w47`) ran the wrong steps.** In my scratch script, `$ids` overwrote `-Ids`, because PowerShell variable names ignore case, so the full sweep started. I stopped it after 10 steps (V-2, F-firefox, F-msedge, F-chrome, and six F-firefox walkthroughs; all PASS on `0f7b0ea`). Leak inventory after the stop was identical to baseline; no processes or ports were left. The folder is kept.
- **The rerun (`ah1-w03-w47-2`) ended with a script error after "SWEEP DONE"** (the same case clash, `$v`/`$V`, in its browser-check step). Its final checks were run by hand (§7).
- **Scratch-only type errors:** a strict ad-hoc tsconfig reports type errors in 3 specs that predate A-H1. They are not part of any gate.
- **Dev mode:** the dev CORS path is no longer exercised by the host sweep. Dev mode stays available only on request.
- **Records kept:** R1–R15 and the failed windows are unchanged.

## 11. Next (awaiting the owner)

- decide on U-136 and the line-435 pattern (U-134);
- assign U-135;
- review this record;
- then the R16 freeze and window Go.
