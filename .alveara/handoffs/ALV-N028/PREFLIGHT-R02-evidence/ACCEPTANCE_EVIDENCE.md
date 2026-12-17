# PREFLIGHT-R02 acceptance evidence (proposal section 8 acceptance per group)

"Completed" means a run that finished with its own exit code. Aborted or failed historical runs are named as such and are never cited as passing evidence.

| Group | Proposal acceptance | Evidence (completed runs) | Historical, not counted | Met |
|---|---|---|---|---|
| G1 | Rulings recorded in an owner decision record | `docs/design/ALV-N028_OWNER_DECISION_RECORD.md` (4aa9cd9) | - | Yes |
| G0 | One records-only commit with the before/after table | a8e3143; `g0/G0_RECORDS_EVIDENCE.md`, `g0/findings_before_after.json` | - | Yes |
| G2 | 5 failing tests pass; product untouched; rest of the classes green | `g2/G2_TEST_RESULTS.md` (the diff touches tests only) | first attempts in that file | Yes |
| G3 | Root cause per test; each file 20/20 alone; full-suite check in G8 | `g3/G3_TEST_RESULTS.md`; G8 full vitest 3006/3006 (`g8/G8_final_vitest_full_2.log`) | `g8/G8_final_vitest_full.log` 3005/3006 (before the race fix) | Yes |
| G4 | Guards 0 failures; U-080 negative control caught; affected tests pass | `g4/G4_TEST_RESULTS.md` | - | Yes |
| G5 | Each fix: happy-path and failure-path tests and a negative control; affected walkthrough once | `g5/G5_*.md` (one per item) | - | Yes |
| G6 | Listing proof; billing walkthrough passes | `g6/G6_TEST_RESULTS.md` | - | Yes |
| G7 | Cases pass; negative controls non-zero; mapping complete; each closed entry has both halves | `g7/G7_TEST_RESULTS.md`; `docs/design/ALV-N028_BLOCKING_EXCEPTION_MAP.md`; `TRACKED_EXCEPTIONS.json` closedEvidence (30bdb78); the register tests require both halves and every tagged step | - | Yes |
| G9 | Each stage asserts its source-map steps; every exception tagged; qualifying proof per entry; a failing tagged step turns the run red | `g9/G9_STAGE*_EVIDENCE.md`; manifest; qualifying run 2 `273329a3` + independent review; `g9/G9_HARNESS_EVIDENCE.md` (negative control) | qualifying run 1 `2c6da8e7` FAILED; launch failure; dev runs | Yes |
| G10 | Firefox mocked and walkthrough sets green; each defect fixed with a failing-first test; version recorded | `g10/G10_BROWSER_EVIDENCE.md` | - | Yes |
| G8 | No known release blocker and no applicable failing test carried into Stage 1; register 0 OPEN; U-103 overflow fixed before the freeze | `g8/G8R02_EXIT_CHECKS.md`: repository checks 58/58 exit 0; backend G1 complete (81/84, 3 failures fixed, then 8/8); backend G2 134, G3 283, G3b 16, G4 157 passed, each exit 0 with no abort; vitest 3006/3006; U-103 4/4 exit 0; register 22 CLOSED, 0 OPEN | R01 backend G2-G4 logs **ABORTED**; first repository-checks run 55/58 | Yes |

Register: `docs/stabilization/TRACKED_EXCEPTIONS.json`, committed SHA-256 `144ec783a14510668ed17987c78c894d1ace735c79fbf4c4995ebd5e472d5ce7`. All 22 release-blocking entries are CLOSED, 0 OPEN: F-021, F-037, F-155, F-014 (ALV-N020); F-107, F-118, F-053, F-061, F-071, F-059, F-063, F-065 (ALV-N021); F-103, F-078, F-086, F-084, F-085, F-111 (ALV-N022); F-185, F-188, F-221 (ALV-N023); F-114 (ALV-N024).

ALV-N028's own story acceptance (4 items) is not claimed here. It belongs to Stage 1 and Stage 2.
