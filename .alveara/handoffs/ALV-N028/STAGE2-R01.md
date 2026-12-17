# ALV-N028 Stage 2 - handoff STAGE2-R01 (integrated frozen regression, candidate R26)

- **Story:** ALV-N028 (plan item 65, Post-Gate-E stabilization exit). This package is the Stage 2 result of the frozen contract `docs/design/ALV-N028_STAGE1_CONTRACT.md` (section 9: one evidence commit after window 2, then this handoff and a ZIP built from committed blobs for independent review).
- **Status:** ALV-N028 stays **PLANNED / open** in `EXECUTION_STATUS.json` pending this final independent handoff review and formal closure. It is not marked complete and not release-certified here. The Colaberry records are unchanged.
- **Session:** CC-20261123-q4vn.
- **Candidate (frozen):** `72161ecd93098a9dab7180203066e2957b3a9b36` (`FREEZE_RECORD_R26.md`).
- **Evidence commit:** `5f309fc` (never a candidate; its parent is the candidate). This handoff is recorded in the commit that follows it.
- **Branch:** `main`, local only; `origin/main` = `71107bd`. **Nothing pushed** (owner hold).

## Result

**The 135-step integrated regression is complete and PASSES on one candidate and one plan.**

`node scripts/stage2/Evaluate-Stage2.mjs stage2 --plan <frozen plan> --windows <W1>,<W2>`: `PASS stage 2: 2 windows, 135 of 135 steps (34/101) on 72161ecd93098a9dab7180203066e2957b3a9b36`.

| Item | Value |
|---|---|
| Plan | `docs/design/evidence/ALV-N028/stage1/stage2-plan.json`, sha256 `867b4327...4e47e3` |
| Window 1 | run `20261217-071815-w1-fd2d7036`, **PASS 34/34** |
| Window 2 | run `20261217-095655-w2-42186a50`, **PASS 101/101** (first-window folder = window 1) |
| Backend | **7,665 frozen cases and 7,719 execution results, reconciled by the evaluator** (B01-B07, 0 not passed; B-union PASS). Six parameterized methods appeared once each in discovery and expanded to 60 results at runtime, accounting for all 54 additional results |
| Build identity | four backend assemblies and the client dist (`c9ec4625...85ad`) equal at start and end of both windows |
| Strict chain (X) | FRESH, mode FULL: 209 PASS, 0 FAIL, 0 TRACKED_EXCEPTION, 0 SKIPPED_BLOCKED; chain client = window 1 dist |
| Browser | 93 steps, 1,486 tests: 1,427 passed, 59 expected skips, 0 failed (M, V, F across Firefox/Edge/Chrome, W01-W63) |
| Client / node | C-5 Vitest 3,025 tests in 235 files; R-1 58; R-2 194; R-5 11 |
| Leak | 33 databases / 9 files before and after, per window and against the window 1 baseline |
| Secret scan | S1 205 files, S2 1,438 files: 0 hits (2 export ZIPs from W36 not scannable, kept private); sanitised copies 52 + 111 files: 0 hits |

Full figures: `docs/design/evidence/ALV-N028/stage2/STAGE2_R26_EVIDENCE.md`; per-step records under `stage2/window-1/` and `stage2/window-2/`.

## Path to R26 (candidates and changes after the first two-window freeze)

| Rev | Candidate | Outcome | Change that followed |
|---|---|---|---|
| R23 | `1bfa1ac` | W1 FAIL at B01 (AuthorizationArchitectureTests: an action filter read the role claim) | **U-146** (product): the reversal-refusal audit reads the actor's role from the account row after the 403; a lookup failure, including SqlException, keeps the 403 (`0e5e0c0`) |
| (pre-R24 sweep) | - | 18 source-guard classes: PracticeDayBoundaryTests negative control flagged two DST resolutions outside the clock | **U-147** (product): BusinessCalendar and PracticeLocalInput use the practice clock's resolution; guard unchanged (`0e5e0c0`); pins `e07fe61` |
| R24 | `45beb49` | W1 FAIL at R-2 (agent error: the renamed C1 test title was not regenerated into `R-2.json`) | `R-2.json` regenerated, exactly one identity changed (`0322d1d`) |
| R25 | `3cb60df` | W1 FAIL at B05 (3 tests) | **U-148** (test-only): three tests stale against approved behaviour (U-053 self-disable 403; role-limited CompleteOwnStartedVisit; ALV-N025 OQ-5 household dissolve); pre-existing on `549dd73` (`6b96c1f`) |
| **R26** | **`72161ec`** | **W1 PASS 34/34, W2 PASS 101/101** | evidence `5f309fc` |

Every earlier run folder, verdict and freeze record is kept unchanged. Findings rows: `docs/stabilization/UNASSIGNED_FINDINGS.md` U-146, U-147, U-148 (all FIXED by owner approval).

## Disclosures

1. **Agent errors during Stage 2.** R24 was spent by my omission (R-2 expectation not regenerated, its evaluator not run before freezing). While preparing R25, bash stripped backslashes from plan commands; those runs were repeated through PowerShell and a stray file it created was deleted.
2. **Diagnostic runs outside the windows.** Before freezing R26, B06 and B07 were run once each with the official batch runner and evaluator on `6b96c1f` (owner order), because no Stage 2 window had reached them: both PASS, cleanup clean. They are not counted; the official B06/B07 results are window 1's.
3. **Product changes inside Stage 2:** U-146 and U-147 (owner-approved, pinned in `environment.json`). U-148 is test-only.
4. **Test name:** `The_only_administrator_cannot_demote_or_disable_themselves_through_the_api_and_the_refusal_is_a_stable_409` now asserts 409 for demotion and 403 `self_disable` for disabling; the name was kept so the frozen identities did not change.
5. **Not committed (private, contract section 9):** raw logs, TRX, JUnit, Playwright/Vitest JSON, traces, screenshots, videos and export packages stay in the private run folders; every file is listed by sha256 in `window-<n>/private-sha256.txt` (208 and 1,443 files). No image was copied.
6. **Watch items carried from the preflight:** U-096 and U-128 (no step failed in R26; their logs were not separately searched for these signatures).

## Package hygiene after the evidence commit (commit `afd4b92`, owner order 2026-12-17)

The first ZIP built from `ee50ed4` failed the unpacked secret scan on two explanatory passages and carried the machine-specific repository path in two members. It is kept privately (outside git) and superseded by this package. Changes, all documentation or header-only; no code, test, plan or partition changed:

| File | Change | sha256 before (`ee50ed4`) | sha256 after (`afd4b92`) |
|---|---|---|---|
| `docs/design/ALV-N028_STAGE1_CONTRACT.md` | the local repository path in the chain command (two lines) replaced by `<repo>`; S-8 passage reworded | `13c76d5f73fabf9e16ae15ef136e9cd2c995c0e00f2d19c1b73f00ebff06f157` | `ba25a75ced1f7c9f7cde73f6915e88dce24ac1bc97a0ee92c1db78f94cc50015` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B-list.txt` | header line only: local path replaced by `<repo>` | `9cb8ef0d6e5b469f0ad56c5f223d8a3ba94ccd6d34f1dc5ebe38c67eca62a282` | `ee4b5da446f9e487116144079c095e1212c2c68b25880490926480c18820a74d` |
| `docs/stabilization/UNASSIGNED_FINDINGS.md` | U-050 passage reworded | `29d0ee440bb16bae1c896c6944258e6db4acd8da72d50498eb1e6f65ad4c33cf` | `920b83c698f6fd28d5df640faf771b09f94a141398b7ae263c30c19520a81aa6` |

**Why the wording changed.** Both scanner matches were explanatory text, not secrets:
- The contract's S-8 passage quoted the minified comparison `mustChangePassword` `===!0` literally, which matches the scanner's `password_assignment` pattern (`Password=` followed by three characters). It now describes that comparison in words and points to `stage2-secret-scan-exception.test.mjs`, which holds the literal form.
- U-050 gave the proposed provisioning URI as a template with a `secret=..` placeholder, which matches the `otpauth` pattern. It now names the URI and describes its secret and issuer parameters in words.

The scanner itself is unchanged.

**B-list proof.** The original blob at the candidate `72161ec` and the redacted blob at `afd4b92` differ in line 1 only. Parsed with the repository's own `parseListCases`/`parseListTests`, both give 7,665 cases (7,664 distinct; the one duplicate is present in both) and 4,755 methods, as identical multisets. `BuildBackendBatches.mjs check` reports the partition sound, `BuildStage2Plan.mjs --check` reports 135 steps current, and the coverage map is current.

**Historical hashes kept.** `FREEZE_RECORD_R26.md` and `STAGE2_R26_EVIDENCE.md` are unchanged. They still list B-list.txt as `9cb8ef0d...a282`, the blob the R26 windows ran against. That blob is unchanged at `72161ec` and `5f309fc`.

## Not done here

Formal closure of ALV-N028 (after this review), release certification, the owner-timed final manual E2E, and the push.

## Questions for the reviewer

1. Is the Stage 2 result on R26 accepted as the integrated regression of record for ALV-N028?
2. Is the treatment of the two unscannable W36 export ZIPs (kept private, hash-listed) acceptable?
