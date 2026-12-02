# ALV-N027 slice 4, Part 1 (N27-S4-01, D-09): billing sub-tabs - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-01
- **Base tree:** 735e3d7
- **Approvals:** owner Go 2026-12-01 covered the proposal, the baselines, the unit-test and walkthrough adaptations, the three disclosed presentation changes, and the row 139 correction.
- **Not in this part:** Part 2 (Billing settings page) and Part 3 (Guarantor account sub-tab). Part 3 is blocked until Addendum 01 (`docs/design/ALV-N027_S4_ADDENDUM_01_GUARANTOR_SUMMARY_MRN.md`) is independently approved.

## 1. What changed

- **Billing tab:** now shows four sub-tabs, each at its own address:
  - Account (`billing`)
  - Procedures to bill (`billing/procedures`)
  - Statements & receipts (`billing/statements`)
  - Timeline (`billing/timeline`)
- **Unknown address:** an address under `billing/` that names no sub-tab is sent to Account.
- **Loading and status:** the shell (`BillingPanel.tsx`) loads the account once for all sub-tabs. It keeps the status line and the conflict banner above the sub-tabs.
- **Account section:** the content moved unchanged to `BillingAccountSection.tsx`, with all its forms, side panels and the reversal dialog. Permissions are unchanged (canWrite = ManageBilling; canPay = ManageBilling or CollectPayments).
- **Route:** `App.tsx` route `billing` became `billing/*`.

**Presentation changes approved by the owner:**
1. The Receipt action on Account opens Statements & receipts with that receipt. `BillingDocuments` opens it only once its list of issued documents is known, so an existing receipt is shown (PD-17), never a new preview. This deferral fixes a defect in the first version of the hand-off, which the adapted PD-17 unit test caught.
2. The ledger introduction says "The Timeline sub-tab tells the same history…".
3. The "Could not load the procedures ready to bill" alert is shown on Procedures to bill only.

**Guard and evidence:**
- Allowlist consumers for rows 131-138 moved to `BillingAccountSection.tsx`.
- Row 139 was reclassified INL (owner-approved correction; see section 6 of `ALV-N027_FORM_PRESENTATION_EVIDENCE.md`).
- U-080, U-081 and U-082 were logged.

## 2. Baselines on 735e3d7 (before any change)

| Run | Result | Duration |
|---|---|---|
| billing walkthrough | 10/10 | 71 s |
| billing-ledger walkthrough | 11/11 | 50 s |
| billing-statements walkthrough | 9/9 | 47 s |
| billing-integrity walkthrough | 7/7 | 36 s |
| billing unit files (5) | 98/98 | 17 s |

## 3. Pre-change browser scenario (baseline evidence)

The scenario is the new test `SLICE 4: the Billing sub-tabs each have their own address…` at the end of `e2e/billing-real-backend.spec.ts`.

**Where it ran:** a detached worktree at 735e3d7 that differed from it only by that spec file (`git status`: one modified file; `node_modules` linked; package files identical).

**Run 1** (89 s): the test's 30 s timeout expired while the failing soft checks waited out their 5 s each, so the final hard checks never ran. It is kept as evidence and not counted. The fix was `test.setTimeout(120_000)` in this new test only.

**Run 2** (101 s, counted):
- The 10 existing tests passed.
- The new test failed **only on soft checks**: the expected presentation differences, listed below.
- **Every hard check passed:**
  - the plain address shows the server's balance and the full history
  - on every address a reader gets no form and no Bill/Record button
  - opening sub-tabs and previewing a receipt recorded nothing (entries, balance and row version unchanged)

The 11 soft checks that failed on the product before slice 4:
```
> 359  sub-tab row: Account, Procedures to bill, Statements & receipts, Timeline   (no such row)
> 360  Account is the current sub-tab                                            (no such tab)
> 361  statements are on their own sub-tab                                      (Statements and receipts was on the same page)
> 379  deep link billing/statements shows Statements and receipts               (address unknown)
> 380  Statements & receipts is the current sub-tab                              (no such tab)
> 382  billing/no-such-section is sent to billing                                (stayed on the unknown address)
> 383  ... and shows Account history                                             (nothing shown)
> 389  Receipt for payment N opens billing/statements                            (stayed on billing)
> 398  /procedures, /statements, /timeline are Billing sub-tabs for a reader     (three addresses unknown)
```

The run logs are outside the repository: `%TEMP%\s4-pre-run1\s4-pre-scenario.log` and `%TEMP%\s4-pre-run2\s4-pre-scenario2.log`.

## 4. Existing tests adapted (navigation only; no assertion removed or loosened)

**Unit tests** (helper `src/test/billingRoutes.tsx`: the panel rendered at the real route shape `/patients/:patientId/billing/*`):
- `BillingPanel.test.tsx`
  - Each test now starts on the sub-tab that holds its behaviour.
  - Billing a procedure starts on Procedures to bill, then opens Account through its link to check the new balance.
  - The reader test also checks Procedures to bill for no controls (added).
- `BillingLedgerPanel.test.tsx`
  - Tests start on Account.
  - F-207 opens Statements & receipts through its link before the document action.
  - F-195 opens Timeline through its link before reading the timeline sentence.
  - The only test that had passed without a router (the U-014 money-box test) renders `BillingPaymentForm` directly, not `BillingPanel`.
- `BillingStatementsPanel.test.tsx`
  - Document tests start on Statements & receipts; source-of-charge tests start on Timeline.
  - The aging-and-timeline tests check aging on Account, then open Timeline.
  - The Receipt tests start on Account and so exercise the hand-off.
  - The accessibility test scans the refund form on Account and the previewed statement on Statements & receipts separately. They can no longer be open together.

**Walkthroughs** (helper `e2e/support/billingSections.ts`: clicks the visible sub-tab and waits until it is current):

| Spec | Adapted steps |
|---|---|
| billing | ACCEPTANCE 1: open Procedures to bill before the ready list; bill PERIO-1; status and "No completed procedure…" there; open Account for the $120.00 balance and the ledger row. |
| billing-ledger | PAYMENT ALLOCATION: open Procedures to bill, bill both, wait for "SCALE-1 billed", open Account for $190.00. |
| billing-statements | REFUND: as billing-ledger. RECEIPT, THEN CORRECTION: the Receipt click hands off (checked: Statements & receipts current); open Account to correct; open Statements & receipts for View receipt 1. TIMELINE AND AGING: aging on Account plus an added accessibility scan of it (label `aging`), then open Timeline. STATEMENT: open Statements & receipts. READ-ONLY: no-change check on Account, open Statements & receipts, the same check again, then preview. |
| billing-integrity | RECEIPT: after Close, open Account for the second Receipt click (hand-off). REVERSE: open Statements & receipts before the "Payment reversed" document row. STATEMENT: open Statements & receipts before the preview. |
| slice2-matrix | Setup: open Procedures to bill, bill both, wait for "SCALE-1 billed", open Account for $190.00. Test 8 is unchanged (its Receipt click hands off). |

## 5. Verification on the Part 1 tree

| Check | Result | Duration |
|---|---|---|
| billing walkthrough (incl. the SLICE 4 scenario, all checks) | 11/11 | 49 s |
| billing-ledger walkthrough | 11/11 | 50 s |
| billing-statements walkthrough | 9/9 | 51 s |
| billing-integrity walkthrough | 7/7 | 36 s |
| slice2-matrix walkthrough | 10/10 | 128 s |
| billing unit files + guard (7 files, incl. the new `BillingSections.test.tsx`, 12 tests) | 118/118 | 12 s |
| TypeScript (`npx tsc --noEmit -p tsconfig.app.json`) | clean | |
| Full client unit run | **2627/2629**: the 2 failures are the known U-054 (`MfaEnrollmentRequired.test.tsx`). The same file on the 735e3d7 worktree failed in 3 of 3 runs (2, 1, 1 tests). | 221 s |
| Build | ok | 9 s |
| Mocked Playwright (built client) | 191 passed, 33 skipped | 25 s |
| `node scripts/formInventoryCount.mjs` | exit 0 (139 product rows) | |
| Test database residue | AlveraTest_ 1 (2026-11-16 leftover), AlveraRestore_ 0, AlveraWalk_ 0; no API process | |

No backend run: Part 1 makes no server change.

## 6. Open for the owner

- **Timeline sentence:** the timeline says "The same history as the account history above…", but the account history is now on another sub-tab. It was left unchanged, and F-195's assertion still reads it. Only the ledger-side wording was approved.
- **U-080, U-081, U-082:** logged as UNASSIGNED in the findings register.
