# ALV-N027 slice 4, Part 3 (N27-S4-03, D-10): read-only Guarantor account sub-tab - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-01
- **Design:** `docs/design/ALV-N027_S4_ADDENDUM_01_GUARANTOR_SUMMARY_MRN.md` (revision 1)
- **Review:** `.alveara/reviews/ALV-N027/ALV-N027_S4_ADDENDUM_01_REVIEW_R01.md`, APPROVED FOR IMPLEMENTATION; recorded unchanged in 3d2c17d before any Part 3 code.
- **Baseline:** 2d750de. HEAD 3d2c17d differs from it only by the review record and its PROGRESS line, so the product tree is identical.
- **Owner decisions (2026-12-01):**
  - The "Accounts … responsible for" table moves from Account into the new sub-tab and is shown in one place only.
  - A dependent sees the guarantor's complete summary.
  - Visibility and content are decided separately.
  - The previous summary is cleared before each request.
  - `Number.isSafeInteger` validates the MRN.
  - Every link target is asserted explicitly, and no MRN appears in any URL.
  - The fallback happens only after visibility is resolved.
  - The authorization matrix stays byte-for-byte unchanged.

## 1. Files changed (as the review's evidence section asks)

**Server (the approved boundary: one DTO field and its existing-query assignment):**
- `src/Alveara.Api/Architecture/Billing/BillingRules.cs`: `GuarantorAccountView` gains `long Mrn` as its last member.
- `src/Alveara.Api/Architecture/Billing/BillingService.Responsibility.cs`: `GetGuarantorSummaryAsync` passes `patients[account.PatientId].Mrn`, taken from the patient dictionary it already loads.
- That is the only constructor call (search of `src`). The diff is 2 lines changed, 2 removed.
- There is no change to the endpoint, permission, ordering, totals, audit or schema, and **no migration**.

**Client:**
- `services/billingApi.ts`
  - `GuarantorAccount.mrn: number`.
  - `isGuarantorSummary` now checks every account: patientId and name are strings, isGuarantor is a boolean, the balance is a number, and `mrn` is a number with `Number.isSafeInteger(mrn)`.
  - A missing, non-number, fractional or unsafe MRN makes the answer unreadable.
- `pages/billing/billingSections.ts`
  - New sub-tab `guarantor` ("Guarantor account", `billing/guarantor`).
  - `guarantorVisibility()`, a pure function. It returns "pending" until both the responsibility read and the own-summary read have answered.
  - A dependent is a patient whose responsible party is someone else: shown, with that person's summary.
  - A guarantor is a patient whose own summary lists another patient's account: shown, with their own summary.
  - Otherwise the sub-tab is hidden. An unreadable responsibility never makes a patient a dependent.
- `pages/billing/BillingPanel.tsx`
  - Keyed by patient id (`BillingPanelForPatient`), so nothing read for one patient survives into the next.
  - Records when each of the two reads has answered.
  - `billing/guarantor` shows a "Checking…" state while the decision is pending.
  - It falls back to Account only once the sub-tab is known to be hidden.
  - The patient's own summary is now used only for the visibility decision.
- `pages/billing/BillingGuarantorSection.tsx` (new)
  - Shows the responsible party, the currency, every account with name, MRN (text) and balance, and the total owed.
  - Each name links to `/patients/{row patientId}/billing`.
  - It loads its own content apart from the visibility decision.
  - A failed, refused or malformed answer shows an error with no figures, and the sub-tab stays offered.
  - The previous summary is cleared before each request, and an answer for an earlier request is dropped.
  - No buttons, fields or forms.
- `pages/billing/BillingSectionNav.tsx`: shows the Guarantor account sub-tab only when the decision is "shown".
- `pages/billing/BillingAccountSection.tsx`: the summary table is removed (owner decision 1).
- `pages/billing/GuarantorSummary.tsx`: **deleted**. Its table now lives in `BillingGuarantorSection`, with an MRN column and per-row links.

## 2. Tests

**Backend** (`BillingLedgerApiTests`, focused): **26/26** (22 existing + 4 new), 153 s. The new tests:
- the guarantor's summary gives each account its stored MRN (dependent row), as a JSON number, with totals unchanged
- a self-responsible existing account returns its own stored MRN (clarification 1, a separate test)
- a patient with no billing account returns an empty list and total 0 (clarification 1, a separate test)
- a refused (403, Hygienist) summary carries no MRN and no accounts; two reads give identical bodies

The **authorization matrix is byte-for-byte unchanged**:
- the diff of the test file is 59 lines added, 0 removed
- lines 105-145 hash `7c042d60b7a1ec0e8986d2416c4db91b665b8a0607eeab07a59bba7b4b370fdf` before and after

**Client** (`BillingGuarantor.test.tsx`, 22 tests):
- the visibility rule, including pending, an unreadable responsibility, and a patient who is both dependent and guarantor
- MRN validation: missing, string, fractional, unsafe (2^53), NaN and null are refused; an empty account list is accepted
- the guarantor case: the sub-tab is offered, the table is no longer on Account, MRNs appear as text, rows and total are right, every link's text and `href` matches its row's patient id, no MRN in any `href` or request URL, no GUID in visible text, no buttons or fields
- the dependent case: requests go to the patient's own summary, then the responsible party's; the complete summary of 3 rows includes her own row "(this patient)"; links as above
- the no-guarantor case: "Checking…" while pending, with no content and no fallback; then the fallback to Account; 4 sub-tabs
- failure (500), refused (403), and missing, fractional, unsafe or text MRN: the sub-tab stays offered and current, with an error and no figures or MRNs
- stale answers: the previous summary is cleared at once when the responsible party changes, and a late answer for the earlier request is dropped; on a patient change nothing from the previous patient is shown
- accessibility

**Negative controls** (each planted, run, and restored byte-identically):

| Planted defect | Result |
|---|---|
| a dependent asks for its own summary | 9 tests fail |
| `mrn` validated as `typeof number` only | 5 tests fail |

**Adapted existing tests** (navigation and renamed table only; no assertion removed):
- `BillingLedgerPanel.test.tsx`: the summary test checks the table is absent on Account, then opens Guarantor account and reads the same names, rows and total. Summary fixtures carry `mrn`.
- `BillingStatementsPanel.test.tsx`: the heading map includes `guarantor`.
- `BillingSections.test.tsx`: the sub-tab list includes "Guarantor account".
- `e2e/billing-ledger-real-backend.spec.ts` RESPONSIBILITY: on Bo's Billing, open Guarantor account, then the same two `toContainText` checks on the renamed table.

## 3. Walkthroughs

**Pre-change (product = 2d750de), `billing`:**
- The 11 existing tests passed.
- The new SLICE 4 PART 3 scenario failed only on its 5 soft checks: no MRN in the summary; the sub-tab absent in the dependent, guarantor and reader views; the summary still on Account.
- Every hard check passed: the server's summary for Gus names Ann with her balance; the Hygienist is refused (403) with no MRN in the body; nothing was recorded.
- 68 s. Logs: `%TEMP%\s4-p3-pre\`.

**After Part 3:**

| Walkthrough | Result | Duration |
|---|---|---|
| billing (incl. the dependent/guarantor scenario, all checks) | 12/12 | 48 s |
| billing-ledger | 11/11 (a first run stopped at RESPONSIBILITY because the moved table was looked for on Account; adapted as above and rerun; the first run is kept as evidence) | 52 s |
| billing-statements | 9/9 | 46 s |
| billing-integrity | 7/7 | 32 s |

## 4. Gates

| Check | Result |
|---|---|
| TypeScript (`tsc -p tsconfig.app.json`) | clean |
| Billing, app and test-folder units | 286/288: 2 = U-054 (MFA) |
| Full client unit run | **2656/2658**: 1 = U-054 (MFA); 1 = U-072 (BackupRecoveryPage notification), which passed 37/37 alone. Not a green suite. |
| Build | ok |
| Mocked Playwright | 191 passed, 33 skipped |
| Residue | AlveraTest_ 1 (2026-11-16 leftover); AlveraWalk_ 0; AlveraRestore_ 0; no API process |

**Confirmed:** no migration and no permission change were introduced. Stop conditions were not reached.
