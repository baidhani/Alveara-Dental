# ALV-N027 slice 8: K2-only supplemental verification plan (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Status:** **DRAFT revision 2, not frozen, not approved.** Revision 1 (`26984eec…36bf`) was reviewed in R23 (SHA-256 `9669cb3a9d9c9643b3040cbc0fb6211544e7e5c729a055eca19a198f7b1728d4`), which added the 2799/2801 U-054-only outcome and the exit-code handling. Drafted under review R22 (SHA-256 `84a7e40a4d5d608be5efabbf8626251244dd2e11eeb309ee233fde4b800d8ba1`), which selected the additional-verification route for the non-green K2 (closure draft §6).
  - **No run is authorised by this file.** After review, it is frozen in a documents-only commit, and the run needs its own Go.
- **What this is:** one run of the full client unit suite (K2) alone. It is **not** campaign 4, and it does not continue or replace campaign 3.
- **What it cannot change:**
  - Campaign 3 stays permanently stopped at K2, with **2799/2801, not green**.
  - Campaigns 1 to 3 and the supplemental K3/K4 run stay separate records (`docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/`).
  - This run's result is a fifth, separate record.

## 1. Source pin

- **Tree:** K2 runs on HEAD = the freeze commit of this plan (P1). It is **source-equivalent to the frozen revision-6 tree `239a417`**: `git diff --name-only 239a417 HEAD -- src scripts` must print nothing (P2).
  - Today it prints nothing at `336a4a5`.
  - The commits after `239a417` (`b2f6680`, `336a4a5`, this freeze) add documents and evidence only.
- **Freeze commit:** exactly this plan and PROGRESS.md (`git diff --name-only 336a4a5 HEAD`, P3).

## 2. Command

- **Output folder:** `<K>` = `C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-k2-supplemental`. It must not exist before the run (unique; no earlier campaign folder is touched).
- **Command:** from `/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client`, the upper-case `C:` path as in the campaigns: `npx vitest run`.
  - Its full stdout and stderr go to `<K>\K2.log`.
  - The log has a header (command, cwd, HEAD taken with `git -C` on the repository root's upper-case path, start time) and a footer (end time, wall-clock seconds, exit code).
- **One attempt only:** no automatic retry, no `--retry`, no watch mode, and no diagnostic capture (no trace, coverage, API log or extra reporter).

## 3. Checks before and after (saved to `<K>\checks.txt`)

| # | Check | Required, before and after |
|---|---|---|
| P1 | `git rev-parse --short HEAD` | the freeze commit of this plan |
| P2 | `git diff --name-only 239a417 HEAD -- src scripts` | empty |
| P3 | `git diff --name-only 336a4a5 HEAD` (before only) | exactly this plan and PROGRESS.md |
| P4 | `git status --porcelain` | exactly: ` M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"`, `?? Test-Data/`, `?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`, and, if still uncommitted, `?? docs/design/ALV-N027_S8_CLOSURE_RECONCILIATION.md`, with its SHA-256 recorded before and unchanged after |
| P5 | `Test-Data/`: the exact path set equals `TEST_DATA_INVENTORY.txt`, and `sha256sum --check --strict --quiet` on it | all 72 paths and hashes match |
| P6 | residue (`AlveraTest_`, `AlveraWalk_`, `AlveraChain` counts) | `1 0 0` |

A failed **before** check means the run does not start. A failed **after** check is a stop and is reported.

## 4. Predeclared result rule

The rule is fixed before the run. Exactly one of these is accepted:

| Outcome | Accepted as | Report |
|---|---|---|
| **2801/2801**: 207 files, 0 failed, 0 skipped, 0 todo, exit 0 | pass | **green** |
| **2800/2801**: exactly one failure, which is **one** of U-054's two exact signatures (§5); 207 files with 1 failed; 0 skipped, 0 todo; exit **1** | accepted | **not green** (U-054 open) |
| **2799/2801**: exactly two failures, which are **both** of U-054's exact signatures, (a) at line 68 and (b) at line 89 (§5); 207 files with 1 failed; 0 skipped, 0 todo; exit **1** | accepted | **not green** (U-054 open) |

**Exit codes:**
- A green run must exit 0.
- Vitest exits **1** whenever a test fails, so both not-green outcomes are accepted **only with exit 1**, and only when every failure is identified as above.
- Any other exit code, or exit 0 with a failure, stops the run.

**Anything else stops the run, and the result is reported as is:**
- any U-072 occurrence;
- any other failure;
- a changed U-054 signature (another line or another error text);
- a count, file-count, skip or todo drift;
- a missing summary line;
- the 300-second cap exceeded;
- any check in §3 failing.

**Owner ruling (R23):** 2799/2801 with both exact U-054 failures is an accepted, **not-green** outcome, consistent with the frozen campaign manifest (revisions 3 to 6).

## 5. Signatures (from the frozen manifest revision 6, §7)

- **U-054 (a):** `src/app/MfaEnrollmentRequired.test.tsx` > "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page", failing at line **68** with `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`.
- **U-054 (b):** the same file > "after confirming, the notice is gone and Continue opens the app", failing at line **89** with the same error text.
- **U-072:** `src/pages/BackupRecoveryPage.test.tsx` > "makes notification delivery testable and shows a broken channel as a failure", `Found multiple elements with the text: /could NOT be delivered/`, line 127. **Any occurrence stops the run.**

## 6. Estimate and cap

- **Measured K2 times:** 222 s (step 2), 222 s (step 3c), 223 s (campaign 3; vitest reported 221.44 s).
- **Proposed cap:** **300 s** (5 minutes) for the run.
- **The whole plan:** the checks add about 10 s.

## 7. Record and review

- **Evidence:** `<K>` holds `K2.log` and `checks.txt`. They are copied unedited into `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k2/` with a note.
  - The note gives the committed-blob hashes, and the source hashes where line endings differ.
  - It goes into a separate evidence commit, which needs its own review.
- **The result is reviewed on its own record before any closure decision.**
  - A green or accepted result does **not** close slice 8 by itself. Closure stays a separate owner decision on the revised closure draft.
  - A stop is reported, and its evidence is preserved like the earlier records. No rerun without a new decision.
- **Untouched:** campaigns 1 to 3, the supplemental K3/K4 record, the chain and scratchpad artifacts, `Test-Data/` and the two unrelated files.
