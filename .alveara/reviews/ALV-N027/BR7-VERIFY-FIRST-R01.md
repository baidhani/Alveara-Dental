# ALV-N027 BR-7 verify-first proposal review R01

**Decision:** Proceed with the read-only verify-first checks. Correct the spec inventory in the proposal and any later manifest before freezing or running BR-7. This review authorizes no build, browser run, manifest freeze, or source edit.

**Reviewed:** `docs/design/ALV-N027_BR7_VERIFY_FIRST_PROPOSAL.md`, draft revision 1, SHA-256 `cb07b7b406234759610dd0011b6b6c1744c28cc3e9d830a54407226b007de011`, on HEAD `4c971ad`.

## Findings

1. The scope is supported by `ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` §12: one complete mocked Playwright UI suite after slice 8 on the final tree, together with the real-browser visual matrix. The owner walkthrough and ALV-N028 backend breadth remain separate. The proposed build prerequisite, one attempt per part, and separate Go are appropriate.
2. The visual matrix is the fixed ten-page list in `ALV-N027_SLICE2_VISUAL_MATRIX.md`. `slice2-matrix-real-backend.spec.ts` contains ten tests and exercises both themes across the three declared viewports. Reviewing its assertions against the current UI before the run is justified because the spec predates later slices.
3. **Correct the real-backend spec count and exclusion wording.** `git ls-files 'src/alveara-client/e2e/*real-backend.spec.ts'` returns **53** tracked specs. `playwright.config.ts` lists **52** in `REAL_BACKEND_SPECS`. The remaining `server-states-real-backend.spec.ts` is included in the mocked run but skips both of its tests per desktop and tablet project when `E2E_DB_STATE` is unset. Its four skips appear in the frozen K4 skip list and the saved K4 log. The proposal's statement that “the 52 real-backend specs are excluded” describes the config list, but should also account for the 53rd tracked spec and its four skips. Do not change the spec or config merely to make the count read 52.
4. The saved supplemental K4 log reports 224 tests across all four projects, with 191 passed and 33 skipped. The proposed 3–4 minute estimate and 10-minute cap are plausible from the recorded durations, but the run still needs its own owner Go.

## Next review point

Report the read-only matrix assertion audit, source/spec drift check, and corrected inventory. If an assertion needs updating, propose the exact test-only change and its site before editing. Then submit the frozen BR-7 manifest for separate review; preserve the 33 skip identities and the final source pin.
