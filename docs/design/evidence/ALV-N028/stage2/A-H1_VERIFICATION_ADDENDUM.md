# ALV-N028 A-H1 verification — addendum (U-134, U-135, U-136)

Session CC-20261123-q4vn, 2026-12-15. This addendum follows the main record, [A-H1_VERIFICATION_RECORD.md](A-H1_VERIFICATION_RECORD.md) (`41330a9`), and the independent review `ALV-N028_A-H1_VERIFICATION_INDEPENDENT_REVIEW.md`. Status:

- **R16 not frozen; no window started; nothing pushed.**
- **U-135 product-fix proposal awaits the owner** (section 4).
- ALV-N028 stays PLANNED.

Evidence root (outside git, kept): `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\ah1-addendum\`.

## 1. Commits (local, unpushed)

| Commit | Content |
|---|---|
| `dc6d19e` | U-136: the sign-in helper takes the expected landing page. U-134: the PrescriptionIssued check. U-135: the backend boundary test, a client test (moved in `64321a6`), and the expectations and contract. |
| `64321a6` | The U-135 client proofs move to `tests/stabilization/completion-form-default.test.mjs` (see §6). C-5 is back to 3,006 / 232. R-2 is 181. |
| (this commit) | This addendum. |

**No product source changed.** `git diff 9e580f1 64321a6 -- src/alveara-client/src` is empty, and CheckEnvironment passes 33/33.

## 2. U-136, owner-transfer recovery (W35): FIXED

**What changed.** `signIn(page, user, password, landing)` now asserts the landing page for the account being signed in:

| Call (spec line) | Account and state | Assertion |
|---|---|---|
| C01-b (126) | `ownerA` just designated Practice Owner, guided setup not started | `/setup-wizard` URL and "Practice setup" h1 (ALV-N034 D-1) |
| C01-c (207) | `ownerA` after the transfer, now an ordinary Administrator | "Dashboard" heading, and not `/setup-wizard` |

**Not changed:** the transfer itself, the locked owner role, the Cancel check, the step-up, and the check that the former owner's session ends.

**Result.** W35 ran in full with the evaluator, on `dc6d19e` and again on `64321a6`. It reported `PASS W35: playwright 4 tests {"passed":4} (expected 4)`, covering C01-a to C01-c and the transfer dialog.

## 3. U-134, the remaining W47 privacy check: FIXED

**What changed.** The PrescriptionIssued assertion now applies the structured check to each audit entry:

- `auditContent(entry)` must not match `/Amoxicillin|Ann/`;
- it must not match `wholeNumber(250)`.

The actor, timestamp and audit-count assertions are kept.

**Proofs** (`tests/stabilization/audit-privacy-check.test.mjs`, 7/7):

- an entry whose id and correlation id begin with `250` passes (the old whole-record check would have failed on it);
- these planted values in content fields fail: a bare `250`, `Dose 250`, `250 mg`, `250mg twice daily`, the patient (`Ann Walker`), the medication (`Amoxicillin`), and a non-GUID id-named field holding `250 mg`.

**Result.** `PASS W47: playwright 15 tests {"passed":15}`, on `dc6d19e` and on `64321a6`.

## 4. U-135, the W23 validation refusal: ASSIGNED to ALV-N028; boundary REPRODUCED

### Server rule

`CompletedProcedureService.PerformedTimeProblem` refuses a completion when `performed < acceptedAt`. The field key is `performedAtUtc` and the message begins "Procedure n was recorded as accepted at …". The acceptance is the recorded time of the state row, kept to the millisecond.

### Client default

`TreatmentPlanReviewComplete.tsx:43` sets the performed-time default to `localInputValue(new Date())` when the form opens. That value is in the practice zone and is cut to the second. It is sent unchanged as `performedAtLocal`.

### Deterministic synthetic tests (new)

**Backend:** `CompletedProcedureServiceTests.A_second_precision_performed_time_from_the_same_second_as_a_fractional_acceptance_is_refused_and_the_next_second_is_accepted`. The class ran 20/20.

| Input | Result |
|---|---|
| Acceptance recorded with a test clock at `ss.400` (stored as `ss.400`) | — |
| Form opened at `ss.900`, so the default is `ss.000` | **refused**: field `performedAtUtc`, rule "recorded as accepted"; nothing written |
| Next whole second, `ss+1.000` | **accepted** |

**Client:** `tests/stabilization/completion-form-default.test.mjs`, 2/2. It bundles the real `completionReviewRules.ts` with the client's own rolldown.

| Opening moment | Default |
|---|---|
| `20:08:21.900Z` | `14:08:21` (America/Chicago) |
| `20:08:21.400Z` | `14:08:21` |
| `20:08:22.000Z` | `14:08:22` |

The default text is sent unchanged, so the fraction is not restored.

### Disposition

**The application can propose an invalid default.** It happens whenever the completion form opens before the end of the second in which the acceptance was recorded. In ordinary use this needs one of three things:

- a person who opens the form within the same second (unlikely);
- automation;
- a workstation clock behind the server clock. The default comes from the browser clock and the acceptance from the server clock. A workstation a few seconds behind the server turns the one-second window into a window of several seconds, so this is the realistic case.

**W23 fits this exactly.** The acceptance request was received at `x.037` and took 181 ms, and the form opened about 0.8 s later in the same second. It is still **not proven** to be W23's cause, because the 53-character alert text is not captured by design. The original failure and the private trace are kept.

### Product-fix proposal (for the owner; not implemented)

| Option | Change | Effect | Risk |
|---|---|---|---|
| **A (recommended)** | The completion readiness returns each item's acceptance time. The client's default becomes the later of "now" and the latest acceptance among the selected items, rounded **up** to the next whole second. | No invalid default from same-second timing or a slow workstation clock. The server rule is unchanged. | Adds a readiness field; client and server change together; the readiness contract test is extended. |
| B | The server compares at second precision: a performed time in the same second as the acceptance is allowed. | Fixes same-second timing only. | Relaxes a clinical-record rule; does nothing for clock skew. |
| C | The client rounds the default up to the next second. | Fixes same-second timing only. | Does nothing for clock skew; the default is up to 1 s in the future, which is allowed by the 5-minute tolerance. |

Under the freeze, any of these is a product change, and it would need re-proof: the affected completion tests, W23, and the readiness consumers. **The owner decides** whether to fix before R16, or to carry U-135 into R16 as a known, documented risk.

## 5. Expectation deltas (each checked: only the new or renamed identities)

| File | Before | After | Change |
|---|---|---|---|
| `B.json` | 7,640 cases / 4,745 methods | 7,641 / 4,746 | +1: the U-135 backend test |
| `R-2.json` | 177 | 181 (180 + 1 skip) | +2 U-134 proofs, +2 U-135 client proofs; the C1 inventory test renamed for 7,641 / 4,746 |
| `C-5.json` | 3,006 / 232 | 3,006 / 232 (restored) | none |

The contract (§3.0 and §3.12) records the new counts. The 133-step plan is unchanged and current. The existing freeze records are untouched.

## 6. Disclosures

- **The client test was first placed in the frozen client source tree.** It went under `src/alveara-client/src/` (in `dc6d19e`), which is a frozen product path. CheckEnvironment on `dc6d19e` **failed** on it ("changes since the approved implementation … `completionReviewRules.test.ts`"). In `64321a6` the same proofs moved to `tests/stabilization/`, C-5 was restored, and CheckEnvironment passes 33/33. The full Vitest run with the misplaced file passed 3,008 / 233; that output is kept in `exp/`.
- **The C-5 JSON generated from that run listed tests in run order**, which made a large ordering-only diff. It is not used: the committed C-5 is the earlier file, restored byte for byte.
- **Invocation errors (my scripts).** One R-2 regeneration was invoked on the folder rather than the file glob, so Node ran no stabilization tests; it was refused by the generator and redone. Two PowerShell case clashes (`$v`/`$V`, `$a`/`$A`) broke the after-run checks; each check was redone. All partial files are kept in `exp/`.
- **The W35/W47 runs on `dc6d19e`** (`w35-w47`) were superseded by `w35-w47-final` on `64321a6`. Both passed; both are kept.

## 7. Checks on `64321a6`

| Check | Result |
|---|---|
| W35 (evaluator) | PASS 4/4, 39 s |
| W47 (evaluator) | PASS 15/15, 51 s |
| Build identity | serving 11/11 |
| Browsers | Edge 159.0.4402.55 and Chrome 159.0.8154.59 before and after |
| Leak inventory | identical before and after (33 DBs, 9 files, 16 folders, 211 run folders, 0 logins) |
| Request logs and ports | 0 request logs; ports 5072 and 5173 free |
| CheckEnvironment | 33/33 |
| Plan | current (133) |
| Coverage | current |
| SecretScan | 0 hits (97 files) |
| CompletedProcedureServiceTests | 20/20 |
| R-2 | 181 PASS |

**Not repeated, per the owner and the review:** the 91-step sweep. No product or shared-harness change resulted.
