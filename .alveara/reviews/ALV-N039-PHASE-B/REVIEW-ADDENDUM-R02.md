# ALV-N039 Phase B — Review Addendum R02

Evidence identifier: `ALV-N039-PB-R02`. Base: `beee0740cec5fd995a5f3b0cf475a838aaf4830d` on `feature/alv-n039-phase-b`, uncommitted and unstaged. R01, the brief and the approval record are unchanged.

## 1. Finding: a stale refresh after a patient switch

**Root cause.** A Follow-ups panel or a prescription composer opened for patient A keeps the `refresh` function it was given for A. If A's write finishes after the user has switched to B, that function still runs. It:
- replaces the counts state with an A-keyed entry, which clears B's count;
- calls `load(kind)`. Aborts and generations are tracked per kind, so this aborts B's pending count request, moves the generation on (so any answer B gets is dropped) and fetches A's count.

The result is that B's badge never appears.

**Fix** (`src/alveara-client/src/app/workspaceCounts.ts`, at the shared refresh boundary):
- A `currentPatient` ref is updated in a layout effect whenever `patientId` changes.
- `refresh(kind)` returns at once when the patient it was created for is no longer the current one, or when the account may not see that count. It returns before it clears state, aborts a request, moves the generation on or starts a fetch.
- Refreshes for the current patient and the permission checks behave as before.

## 2. Changed paths (since R01)

- `src/alveara-client/src/app/workspaceCounts.ts`: the guard.
- `src/alveara-client/src/PatientWorkspace.counts.test.tsx`: the delayed-write regression test, plus fake-server support (a follow-up complete handler, `holdAll`, a task fixture).
- `src/alveara-client/e2e/prescription-workflow-real-backend.spec.ts`: badge assertions in the existing FINALIZING step.
- `.alveara/reviews/ALV-N039-PHASE-B/REVIEW-ADDENDUM-R02.md`: this file.

## 3. Delayed-write regression test and its negative control

The new test is under the describe block "review R01 finding: a write for the previous patient that finishes after a switch". It:
1. opens A's Follow-ups and holds A's complete-follow-up write;
2. switches to B and holds B's count request;
3. releases A's write, then releases B's count.

It asserts four things:
- A's late completion starts no new count request for A;
- B's count request is not aborted (count requests are told apart by their AbortSignal);
- B's pill shows "2";
- B's description reads "2 open follow-ups".

**Negative control** (pre-fix `workspaceCounts.ts`, same test):
- The test fails at the first assertion: "A's late completion starts no count request for A: expected 3 to be 2".
- With soft assertions, all four effects appeared on the old code: an extra request for A, B's request aborted, no pill for B, and no description.
- The file was then restored, and a byte comparison confirmed it matches the fixed version.

**With the fix:** the counts test file has 13 tests and all pass.

## 4. D-1 closed: the Prescriptions count during a real finalize

The existing FINALIZING step in the prescription-workflow walkthrough keeps all of its earlier assertions. It now also checks the Prescriptions badge in the "Patient workspace sections" tab list:

| Point in the flow | Pill | Description | Accessible name |
|---|---|---|---|
| After the earlier discard | none | none (`aria-describedby` absent) | Prescriptions |
| Confirmation open (one draft) | `1` | "1 open prescription draft" | Prescriptions |
| After finalizing, with no reload | none | none | "Prescriptions" (exact) |

The run recorded `finalizeCount = {afterDiscard:0, atConfirmation:1, afterFinalize:0, reloaded:false, nameStaysPrescriptions:true}`. D-1 is closed.

## 5. Verification on the final tree

| Check | Result |
|---|---|
| `git diff --check` | clean |
| `tsc -p tsconfig.app.json --noEmit` | pass |
| oxlint on all changed files | 0 errors; 2 warnings, both already there before this change (an unused `saved` in the Phase A R03 walkthrough step, and a fast-refresh export in `PatientWorkspacePage.tsx`) |
| Vitest: PatientWorkspace\*, sub-tab contrast, follow-ups, prescription | 8 files, 184/184 pass |
| Client build | build `219813a9f048a9dc`; the runner reported "client serving at start-up: 11 of 11 files match build 219813a9f048a9dc" before each walkthrough |
| patient-workspace walkthrough | 20/20 pass, 0 flaky (report SHA-256 prefix `DE53550632231453`) |
| prescription-workflow walkthrough | 20/20 pass, 0 flaky (report SHA-256 prefix `0D70D1A0C5888AF6`) |

The two walkthroughs were run one after the other. The repository checks, which share port 5072, were not run alongside them. Raw logs and reports are kept privately under `ALV-N039-PB-R02`, outside Git.

## 6. Remaining gaps (corrected in section 7)

The original list follows; the "multi-digit and `200+`" line is corrected in section 7.

- A real 200 % browser zoom was not tested. Reflow is checked at 640 px and 320 px widths.
- Multi-digit and `200+` pills are tested only in unit tests; the walkthrough data reaches single digits only. **(Incorrect for `200+`; see section 7.)**
- The full client suite and the repository checks were not rerun after this change; the reruns cover the affected areas (section 5).

## 7. Follow-up pass: finalize proven as 2 → 1, and the coverage statement corrected

Evidence identifier: `ALV-N039-PB-R02-B`. This pass changed tests only.

**Why.** The section 4 proof ended at "no pill". The pill is also absent while a refresh is still pending, so that end state does not show that a refreshed count arrived.

**Change** (`src/alveara-client/e2e/prescription-workflow-real-backend.spec.ts`, FINALIZING step only):
- After the existing discard checks, a second open draft (Cefalexin, created through the API) is added for the same synthetic patient. The list is reopened and shows it, and the pill shows `1`.
- When the Amoxicillin draft is saved and the confirmation opens, the pill shows `2` and the description reads "2 open prescription drafts".
- After confirming and returning to the list (no reload, the patient is not reopened), the test waits for the pill to show `1`. The description must read "1 open prescription draft", the accessible name must stay exactly "Prescriptions", and Cefalexin must still be listed under Open drafts. A positive `1` can only appear once the refreshed count has arrived.
- Cleanup sits in a `finally` block: the Cefalexin draft is discarded with its current row version, so later steps keep their existing assumptions.
- The existing finalize, safety, audit, navigation and focus assertions are unchanged.

**Result.** The prescription-workflow walkthrough passed 20/20 (0 flaky, 0 skipped) on client build `219813a9f048a9dc`. No product source changed since that build. The runner reported "client serving at start-up: 11 of 11 files match build 219813a9f048a9dc". Report SHA-256 prefix: `2D01C8AA5456B53D`. Recorded evidence:
`finalizeCount = {afterDiscard:0, secondDraftOpen:1, atConfirmation:2, afterFinalize:1, descriptions:["2 open prescription drafts","1 open prescription draft"], reloaded:false, nameStaysPrescriptions:true}`.
The earlier 1 → 0 result (section 4) is kept as the prior record. Checks: `git diff --check` clean, oxlint clean, and no type errors in the spec.

**Coverage correction.** The patient-workspace real-backend walkthrough already proves `200+` in a browser. Its ALV-N039 PHASE B step seeds 201 open follow-ups for one synthetic patient and asserts the Follow-ups pill reads `200+` (`patient-workspace-real-backend.spec.ts`, the seed near line 1174 and the assertion near line 1314). That step passed in the section 5 run.

**Still unverified:**
- An exact multi-digit badge (for example `12`) has no browser evidence; it is covered by unit tests only.
- A real 200 % browser zoom remains on the final manual E2E list.
- The full client suite, the repository checks and the patient-workspace and dependent walkthroughs were not rerun in this pass (not required for a change to the spec only).

No commit, staging, push, PR, chain, integrated regression or release work was done. Stopped for independent re-review.
