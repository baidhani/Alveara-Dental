# ALV-N034: wording correction to the approved brief (for the handoff)

- Approved brief: `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md`, revision 4, commit `2a9dfbb`, SHA-256 of the committed blob
  `1bcb15d0f13ec537e6a710a73c1ffa86f64b4f1191a569b0d9c7e8bf1c7a8219` (Part A review R02, APPROVED_FOR_IMPLEMENTATION).
- Correction ordered by the owner on 2026-12-10 after real-backend run W-1; no new brief review required (owner).
- Why: W-1 showed that `PUT /api/config/visit-workflow` answers 200 (not 409) when the values sent equal the stored values, whatever row version
  it carries (`PracticeConfigurationService.SaveVisitWorkflowAsync` returns before the expected-version check takes effect, because nothing is written).
  The date-format route documents the same rule. Nothing can be overwritten either way; the wizard never sends that retry because it reloads first.

## Exact wording changes (section 3)

1. "Save-outcome reconciliation" paragraph.
   - Before: "so a retry of a PUT that already succeeded is answered as stale (409)."
   - After: "so a retry of a PUT that already succeeded is normally answered as stale (409); a route that writes nothing when the values already
     match (visit workflow, date format) answers 200 with the current row version instead, so it cannot overwrite either (correction 2026-12-10,
     found by the ALV-N034 real-backend run W-1). The wizard never sends that retry: it reloads first."
2. Focused proof, "Stale PUT retries" (a).
   - Before: "the retry carries the old row version or revision and gets the stale answer, and the wizard shows a **confirmed save** after reload;"
   - After: "the wizard reloads instead of retrying, sends no second PUT, and shows a **confirmed save** (where the route has no-write-on-equal
     behaviour, a direct probe with the old row version answers 200 with the same row version);"

## Evidence

- W-3 (`walkthrough/W-3_output.txt`, test W2): exactly one visit-workflow PUT, a reload GET of `/api/config/practice` before the confirmed save,
  and the separate API probe with the old row version answered 200 with the same row version. The genuinely conflicting edit (practice renamed
  elsewhere) is shown as a conflict, a repeated stale save overwrites nothing, and reload-inspect-edit then saves.
- W-1 (failed: the original 409 assertion) and W-2 (failed: test did not answer the product's discard question in W5) are kept as failed runs.
