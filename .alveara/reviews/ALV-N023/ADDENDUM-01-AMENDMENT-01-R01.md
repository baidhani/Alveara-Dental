# ALV-N023 Addendum 01 Amendment 01 Review

**Reviewed artifact:** `docs/design/ALV-N023_ADDENDUM_01_AMENDMENT_01.md`  
**Decision:** **ACCEPTED**  
**Date:** 2026-11-29

## Ruling

The amendment is accepted.

It resolves the client/server contract mismatch without reopening the treatment plan or permitting new care. Adoption remains a reconciliation action for an eligible legacy completion: it records the missing completion attribution, encounter, performed time, chart effect and charge for care already marked complete.

## Accepted rule

A Completed or otherwise locked plan remains locked and read-only under ALV-N023 Addendum 01, with one additional permitted reconciliation action:

> **Adopt earlier completions…** is available while the read model reports an eligible adoptable legacy completion.

The exception:

- does not change the plan's derived state or `locked` value;
- does not enable adding, editing, renaming, withdrawing, accepting, declining, scheduling or completing procedures;
- does not change the adoption endpoint, permission, validation, concurrency, idempotency, provider, encounter, chart, charge or audit rules;
- remains unavailable for a withdrawn plan;
- remains available while another eligible legacy completion exists; and
- disappears after the final eligible legacy completion is adopted.

## Implementation conditions

- Keep the client correction in its own disclosed commit before the F2g presentation commit, so the pre-existing ALV-N023 gap is distinguishable from the form-panel conversion.
- Change only the locked branch of `TreatmentPlanActions.tsx`: when `plan.hasAdoptable` is true, expose the existing adoption workflow beside **Revise anyway…**.
- Add no other locked-plan action.
- Preserve the existing server implementation unchanged.
- Make the proposed withdrawn-plan server proof permanent even though it is a test-only addition.
- Update the stale walkthrough only to approved ALV-N023 behavior and the accepted F2g opening steps; do not weaken Gate D or other behavioral assertions.

## Required evidence

The eight proof items in section 5 are required. For the F2g before/after comparison:

1. apply the accepted adoption-visibility correction and repaired approved-behavior specs to the pre-F2g product tree;
2. establish the completion-adoption walkthrough baseline there;
3. run the same walkthrough after the F2g panel conversion; and
4. disclose the adoption correction and F2g conversion as separate changes.

## Review transition

The narrow client correction and permanent tests may be implemented. After its focused proof passes, F2g may continue and use the repaired completion-adoption walkthrough as part of its before/after evidence.
