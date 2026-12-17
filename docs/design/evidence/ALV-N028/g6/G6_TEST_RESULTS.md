# ALV-N028 preflight G6: configuration and walkthrough (C01-4 / U-109, U-041)

Session CC-20261123-q4vn, 2026-12-11, base `24574e1`. Every run took under 10 minutes.

## C01-4 / U-109: a real-backend spec in the mocked suite
- **Cause:** `REAL_BACKEND_SPECS` in `src/alveara-client/playwright.config.ts` was a hand-kept list, and `server-states-real-backend.spec.ts` (ALV-N030 slice 7) was never added: 62 files are named `*-real-backend.spec.ts`, 61 were listed.
- **Repair (class T, test configuration):** the list is now derived from the `e2e/` folder (every `*-real-backend.spec.ts`, sorted), so a new real-backend spec cannot be left off again. No other file reads the list.
- **Listing proof:** `npx playwright test --list` before (`G6a_mocked_list_before.txt`, ad41bdff6ba48fb0): 252 tests in 19 files, `server-states-real-backend` listed 4 times (once per project). After (`G6a_mocked_list_after.txt`, 48d6ca5781c61d35): 248 tests in 18 files, no real-backend spec; the before list without the four server-states lines is otherwise identical to the after list (only the total line differs).

## U-041: billing walkthrough, acceptance 1
- **Run:** `Invoke-RealBackendWalkthrough.ps1 -Config playwright.billing.config.ts` on the current tree: **12 passed**, 73 s including the build (`G6b_billing_before.log`, 57cff929c6235ce3); the walkthrough database was created and dropped by the runner; no output files.
- **Diagnosis:** U-041 is the same defect as **U-063**, fixed test-only in ALV-N027 (`d5d2478`, 2026-11-29): the form on the billing tab before anything is billed is the responsibility form that ALV-N024 Q-5bf approved, so the page was right and the walkthrough's "no form" count was out of date. No change now.
