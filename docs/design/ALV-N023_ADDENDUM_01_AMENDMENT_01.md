# ALV-N023 addendum 01, amendment 01: reconciliation adoption on a locked plan (owner decision, 2026-11-29)

**Status:** ACCEPTED 2026-11-29 (`.alveara/reviews/ALV-N023/ADDENDUM-01-AMENDMENT-01-R01.md`): the client correction in its own commit before the F2g presentation commit; no server change; the withdrawn-plan server proof permanent.
**Raised by:** ALV-N027 S3-11 (Amendment A4, F2g) walkthrough repair, session CC-20261123-q4vn.
**Amends:** `ALV-N023_ADDENDUM_01.md`, section "Effect on the approved section 4.6 matrix", the definition of **Locked**. Nothing else in ALV-N023 or Addendum 01 changes.

## 1. What was found
`completion-adoption-real-backend.spec.ts` (ALV-008-C02) seeds a plan whose three procedures were completed the old, state-only way. Since ALV-N023 PD-14 / Addendum 01 that plan is **Completed and locked**, and the client offers a locked plan only "Revise anyway…" (`TreatmentPlanActions.tsx`, `plan.locked` branch). So **"Adopt earlier completions…" is hidden**, and the legacy completions on such a plan cannot be reconciled from the screen. The walkthrough fails at its first screen step and cannot reach Gate D ("every legacy completion is adopted").

Targeted probe on a disposable walkthrough database (2026-11-29, 34 s in all, the probe test 1.5 s; a temporary spec, deleted after the run), the dentist calling the normal authenticated route `POST /api/treatment-plans/{plan}/items/{item}/adopt-completion` with CSRF:

| Checked | Result |
|---|---|
| Read model before | `planState` Completed, `locked` true, `hasAdoptable` true |
| Adoption | **200**, not a replay, no error |
| Stored | one completion record (provider, encounter, performed time); one charge, $140, `created`; the linked chart finding moved to Completed |
| Same request again | 200, `replayed` true; no second record or charge |
| Read model after | still `locked` true; `hasAdoptable` still true (two legacy completions remain) |
| Screen | "Adopt earlier completions…" **not shown**; "Revise anyway…" shown |

Server rules (read, not changed): `CompletedProcedureService.Adopt.cs` refuses only a **withdrawn** plan (`RequireOpen` -> `plan_withdrawn`), a procedure that is not a legacy completion (`not_a_legacy_completion`), a stale version, and the usual provider / encounter / performed-time / chart / idempotency rules. The locked-plan guard (`plan_finished`) applies to the treatment-plan service's own writes only. `PlanView.HasAdoptable` = some live procedure is Completed with no completion record, whatever the lock.

So the server and the screen disagreed: the server accepts reconciliation on a locked plan, and the read model says there is something to adopt, but the screen hid the only way to do it.

## 2. Owner decision (verbatim)
> Allow reconciliation adoption on a locked plan. Amend ALV-N023 Addendum 01 so that a locked plan remains read-only except for its existing permitted views/actions and the reconciliation action "Adopt earlier completions…" while eligible legacy completions remain.

## 3. Amended definition
Addendum 01 (old):
> **Locked** (read-only except Activity, revision history, patient copy and the warned Revise anyway; no Withdraw - CR-3 unchanged) = Completed, or Closed **and containing completed care**.

Addendum 01 (new):
> **Locked** (read-only except Activity, revision history, patient copy, the warned Revise anyway, **and the reconciliation action "Adopt earlier completions…" while the read model reports an adoptable legacy completion**; no Withdraw - CR-3 unchanged) = Completed, or Closed **and containing completed care**.

The exception:
- does **not** unlock the plan (`locked` and the derived state are unchanged by an adoption);
- does **not** allow adding, editing, renaming, withdrawing, accepting, declining, scheduling or completing plan procedures;
- does **not** represent new care: it records the missing provider, encounter, performed time, chart effect and charge of care already marked complete;
- uses the existing adoption endpoint, permissions, validation, idempotency, concurrency, chart, encounter, provider, charge and audit behaviour **unchanged**;
- appears **only** when the read model reports `hasAdoptable`;
- **disappears** once every eligible legacy completion has been adopted (`hasAdoptable` false);
- is **unavailable for a withdrawn plan**, consistent with the server rule (`plan_withdrawn`); the client already draws no change controls on a withdrawn plan.

## 4. Planned change (after approval)
- **Server:** none. The behaviour is already correct.
- **Client, one place:** `TreatmentPlanActions.tsx`, the `plan.locked` branch: offer "Adopt earlier completions…" beside "Revise anyway…" when `plan.hasAdoptable`, opening the same adoption form (in F2g, in its side panel). No other control is added to the locked branch.
- **Walkthrough:** `completion-adoption-real-backend.spec.ts` keeps its checks; only the steps that F2g changes (opening the panel) and the ALV-N023 DR-5 rename reason are touched.

## 5. Proof (permanent)
| # | Required proof | Where |
|---|---|---|
| 1 | A completed, locked plan with an eligible legacy completion shows "Adopt earlier completions…" | client unit test (`TreatmentPlanAdoptCompletion.test.tsx`), and the completion-adoption walkthrough RETIRED/ADOPT steps |
| 2 | Adoption succeeds and the plan stays locked | walkthrough ADOPT step: response 200 and `locked` still true afterwards; client unit test that the locked branch is still drawn |
| 3 | Repeating the adoption creates no duplicate completion or charge | walkthrough (same key replays, completion and charge counts unchanged); existing server tests stay as they are |
| 4 | The action stays available while another eligible completion remains | walkthrough after the first adoption; client unit test with `hasAdoptable` true on a locked plan |
| 5 | It disappears after the last eligible completion is adopted | walkthrough after the final adoption; client unit test with `hasAdoptable` false on a locked plan |
| 6 | Every other locked-plan editing action stays unavailable | client unit test: on a locked plan only "Revise anyway…" and "Adopt earlier completions…" are drawn (no Add, Revise plan, Rename, Reference code, Accept/Decline, Review and complete, Withdraw, target date, per-procedure withdraw) |
| 7 | A withdrawn plan cannot adopt | server: the existing rule (`plan_withdrawn`) proven by a new focused server test on a seeded withdrawn plan with a legacy completion (test only, no server code change); client unit test: a withdrawn plan draws no adoption control |
| 8 | The repaired completion-adoption walkthrough passes Gate D | the walkthrough, run before (pre-F2g tree with the client fix) and after F2g |

## 6. What this does not decide
- It does not change which plans are locked, the CR-3 no-withdraw rule, "Revise anyway", or anything in the adoption service.
- It does not add an adoption path for a withdrawn plan.
