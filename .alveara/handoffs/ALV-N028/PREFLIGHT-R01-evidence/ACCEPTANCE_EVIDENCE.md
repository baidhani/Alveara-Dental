# PREFLIGHT-R01 acceptance evidence (proposal section 8 acceptance per group)

| Group | Proposal acceptance | Evidence | Met |
|---|---|---|---|
| G1 | Rulings recorded in an owner decision record | `docs/design/ALV-N028_OWNER_DECISION_RECORD.md` (4aa9cd9) | Yes |
| G0 | One records-only commit with the before/after table | a8e3143; `g0/G0_RECORDS_EVIDENCE.md`, `g0/findings_before_after.json` | Yes |
| G2 | 5 failing tests pass; product untouched; rest of classes green | `g2/G2_TEST_RESULTS.md` (diff tests only) | Yes |
| G3 | Root cause per test; each file 20/20 alone; full-suite check in G8 | `g3/G3_TEST_RESULTS.md`; G8 full vitest 3006/3006 | Yes |
| G4 | Guards 0 failures; U-080 negative control caught; affected tests pass | `g4/G4_TEST_RESULTS.md` | Yes |
| G5 | Each fix: happy and failure test and a negative control; affected walkthrough once | `g5/G5_*.md` (one per item) | Yes |
| G6 | Listing proof; billing walkthrough passes | `g6/G6_TEST_RESULTS.md` | Yes |
| G7 | Cases pass; negative controls non-zero; mapping complete; each closed entry has both halves | `g7/G7_TEST_RESULTS.md`; `docs/design/ALV-N028_BLOCKING_EXCEPTION_MAP.md`; `TRACKED_EXCEPTIONS.json` closedEvidence (30bdb78); register tests require both halves and every tagged step | Yes |
| G9 | Each stage asserts its source-map steps; every exception tagged; qualifying proof per entry; failing tagged step turns the run red | `g9/G9_STAGE*_EVIDENCE.md`; manifest; qualifying run 2 + independent review; `g9/G9_HARNESS_EVIDENCE.md` (negative control) | Yes |
| G10 | Firefox mocked and walkthrough sets green; each defect fixed with a failing-first test; version recorded | `g10/G10_BROWSER_EVIDENCE.md` | Yes |
| G8 | No known release blocker and no applicable failing test into Stage 1; register 0 OPEN; U-103 overflow fixed before the freeze | `g8/G8_EXIT_CHECKS.md`; register 0 OPEN 22 CLOSED; U-103 4/4 with negative control | Yes |

ALV-N028's own story acceptance (4 items) is not claimed here; it belongs to Stage 1/Stage 2.
