# ALV-N028 U-135 Option A — fix record (completion performed-time default)

Session CC-20261123-q4vn, 2026-12-15. This record carries the focused evidence before R16.

- **Owner approval (2026-12-15):** Option A. Readiness returns the server time and the acceptance times; the default is the later of the two, rounded up to a representable whole second; it must round-trip through the practice-local validation, or the user is asked; an entered time is kept, and a conflict is explained; the server validation stays.
- **Status:** R16 is not frozen, no window has started, and nothing is pushed. ALV-N028 stays PLANNED.
- **Evidence root** (outside git, kept): `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\ah1-u135-fix\`.

## 1. Commits (local, unpushed)

| Commit | Content |
|---|---|
| `e881bc7` | **Product change** with its tests |
| `1b548ff` | Inventories B, C-5 and R-2; contract counts; the authorized-exception sentence (contract §2.2); `environment.json` pins; U-135 marked FIXED |
| (this commit) | This record |

## 2. Exact product-file changes for R16

Product paths changed since the approved implementation `9e580f1`, beyond the two earlier authorized exceptions (react-router upgrade; U-132 `FollowUpService.cs`). Each file is pinned in `authorizedProductExceptions`; sha256 is of the committed blob at `e881bc7`.

| File | sha256 | Change |
|---|---|---|
| `src/Alveara.Api/Architecture/Completion/CompletedProcedureService.Readiness.cs` | `99425e51…14bbcd` | Readiness adds the per-item acceptance the performed-time rule applies, and the server time. For an open item this is the completion's rule; for a legacy item, the adoption's rule. |
| `src/Alveara.Api/Architecture/Completion/CompletionViews.cs` | `6e43c8c8…438a1d` | `ItemReadiness.AcceptedAtUtc` and `CompletionReadiness.ServerTimeUtc`, both optional trailing fields (additive) |
| `src/alveara-client/src/services/completionApi.ts` | `789df065…c410d` | Client types for the two optional fields |
| `src/alveara-client/src/pages/treatmentplan/performedDefault.ts` (new) | `9cd90b93…e907b9` | `proposePerformed`, `performedConflict`, `instantsForLocal`, `ceilSecond`, `latestAcceptance` (pure) |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanReviewComplete.tsx` | `dff9b7e7…ab76aa` | Default from the readiness, not the browser clock. Entered time kept. Conflict or "enter the time" note under the field, linked by `aria-describedby`. |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanReviewComplete.test.tsx` | `ab2aa96f…7a2324` | The fixture readiness carries `serverTimeUtc`. No assertion changed. |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanReviewComplete.performedTime.test.tsx` (new) | `13a31952…05ae7f` | 7 component tests |
| `src/alveara-client/src/pages/treatmentplan/performedDefault.test.ts` (new) | `160795a5…c34537` | 10 pure tests |

**Not changed:**
- the server's performed-time rule (`PerformedTimeProblem`) and the practice-local validation (`PracticeLocalInput`);
- the adoption form;
- every other product path.

`CheckEnvironment` on `1b548ff` passes 41/41, including the 8 new pins.

## 3. Behaviour

**The default.** It is `ceilSecond(max(serverTimeUtc, latest acceptedAtUtc among the selected procedures))`.

- It is offered only when its practice-local text maps back to exactly that instant. This mirrors the server, which refuses local times in a DST gap or overlap.
- Otherwise the field stays empty, and the user is told: "…falls in a daylight-saving change… Enter the time the procedure was performed." Without a server time or a practice zone the user is told: "Enter the time the procedure was performed."
- The workstation clock is not used.

**Entered times.**
- Once the user edits the field, selection changes and readiness reloads never replace the value.
- If the entered time is earlier than the latest selected acceptance, the screen says so. The note names the procedure and the earliest valid time, for example "Change the performed time to 2026-12-15 14:08:31 or later, or unselect that procedure".
- Submission is still allowed; the server still judges it and refuses it.

## 4. Proof

### Client: `performedDefault.test.ts` (10) and `TreatmentPlanReviewComplete.performedTime.test.tsx` (7)

| Scenario | Shown |
|---|---|
| Reproduced boundary: acceptance `:21.400`, server `:21.250` | The old default (`localInputValue` at `:21.900`) is `14:08:21` and is in conflict. The new default is `14:08:22`, and that value is sent. |
| Slow workstation clock (10 min behind) and fast (20 min ahead), via `vi.setSystemTime` | The default is the server time rounded up (`14:10:06`) in both cases, and that value is sent. |
| Several selected procedures | The latest selected acceptance decides (`:25`). Unselecting that procedure moves an unedited default (`:22`). The conflict names the right procedure. |
| Manual edit, then a selection change and a readiness reload (409, then Reload) | The entered `14:08:23` is kept. After the reload (acceptance now `:30.500`) the conflict is explained ("… 14:08:31 or later"), linked to the field. The corrected `14:08:31` is sent and succeeds. |
| Entered time before the acceptance | Explained, still sent, and the server's refusal is shown under the field. |
| DST | One instant normally, none in a gap, two in an overlap. A default in an overlap is not offered; with no time, nothing is sent. |

**Negative control.** With the old `TreatmentPlanReviewComplete.tsx` swapped in temporarily, **all 7** component tests fail. The file was restored, and `git diff` was checked.

### Server (`CompletedProcedureServiceTests`, 21/21)

`Readiness_gives_the_server_time_and_the_applicable_acceptances_and_the_default_built_from_them_is_accepted`:
- the server time is the injected clock;
- the acceptances are to the millisecond for open items, null for a pending item, null after completion, and present for a legacy item (adoption);
- the old cut-down default is **refused** on `performedAtUtc`;
- the new rounded-up default is **accepted** for 2 procedures.

The existing tests still pass:
- `A_second_precision_…_is_refused_and_the_next_second_is_accepted` (the boundary);
- `A_performed_time_before_the_plan_existed_or_before_the_procedure_was_accepted_is_refused…` (an explicit time before the acceptance is still refused).

### Focused backend group (`backend/u135-fix-focused.trx`)

Classes: `CompletedProcedureServiceTests`, `CompletedProcedureEffectsTests`, `CompletedProcedureHistoryTests`, `CompletionApiTests`, `CompletionAdoptionApiTests`, `CompletionDeadlockTests`, `PracticeLocalInputApiTests`, `TreatmentPlanEditVersionTests` and `BillingChargeSourceApiTests`.

- Result: **130/131**. The one failure was the new test itself: its fixture expected the acceptance message, but in that synthetic plan the old default was also before the plan's creation, so the server named that bound first.
- I corrected the assertion to "refused on `performedAtUtc`, by either rule" and reran: `CompletedProcedureServiceTests` 21/21 (`u135-fix-service-rerun.trx`).
- The group took 11 min 3 s, slightly over the 10-minute guide; it was an approved focused run.

### Client suites

- **Vitest:** 3,023/3,023 in 234 files.
- **tsc** passes (`tsconfig.app.json`).
- **Stabilization (R-2):** 181 (180 + 1 skip).

### Walkthroughs (host mode, evaluator, candidate `1b548ff`, served build rebuilt with the fix)

| Step | Spec | Result |
|---|---|---|
| W14 | completion-adoption | PASS 8/8 |
| W15 | completion | PASS 11/11 |
| **W23** | finalized-encounter (U-135) | **PASS 1/1** |
| W60 | treatment-plans-complete | PASS 12/12 |

Checks:
- browsers unchanged (Edge 159.0.4402.55, Chrome 159.0.8154.59);
- leak inventory identical before and after;
- 0 request logs; ports free;
- SecretScan 0 hits;
- plan current (133); coverage current.

## 5. Other readiness consumers

| Consumer | Effect |
|---|---|
| `TreatmentPlanAdoptCompletion.tsx` | Unchanged. It ignores the new fields and keeps its browser-clock default. Its acceptance always precedes the legacy completion, so a same-second race cannot occur. A workstation clock far behind could still precede an acceptance; that is not in this change's scope. |
| Chain stages 7 and 9 | Call `complete-procedures` directly. Unaffected. |
| Chain stage 13 | Only probes the readiness permission (status code). Unaffected. |
| Mocked Playwright specs | None mock the readiness. The mocked lists are unchanged. |

## 6. Inventories

| Inventory | Before | After | Change |
|---|---|---|---|
| B | 7,641 / 4,746 | **7,642 cases / 4,747 methods** | +1 test |
| C-5 | 3,006 / 232 | **3,023 tests / 234 files** (2,412 declarations) | +17 tests, +2 files |
| R-2 | 181 | **181** | C1 renamed for the new backend counts |

Every delta is exactly the new or renamed identities; nothing was removed.

## 7. Not run

- the full backend suite;
- the chain (X);
- the 91-step sweep.

Stage 2's windows run the full suite and the chain on the R16 candidate.

## 8. Next (owner)

Review this record. Then the R16 freeze, and one owner Go per window.
