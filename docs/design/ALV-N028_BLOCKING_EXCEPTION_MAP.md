# ALV-N028 preflight: map of the 22 OPEN release-blocking tracked exceptions (G7, step 1 of proposal section 6)

Session CC-20261123-q4vn, 2026-12-11. Register: `docs/stabilization/TRACKED_EXCEPTIONS.json` (22 entries, all OPEN and blocking). Documents only: no entry is closed here.

An entry closes only when both halves of its exit condition hold: (1) the owning story's approved acceptance evidence, cited below, and (2) every chain step tagged with the finding passed in an approved diagnostic chain run with no `TRACKED_EXCEPTION` (proposal section 6, steps 3 and 4). Half (2) needs the chain stages G9 builds; it exists today only for F-021, F-037 and F-155.

| Finding | Owner (package) | Owner's approving review | Acceptance evidence naming the finding | Tagged chain step today | G9 action |
|---|---|---|---|---|---|
| F-021 | ALV-N020 (PKG-03) | `.alveara/reviews/ALV-N020/R02.md` (APPROVED) | `.alveara/handoffs/ALV-N020/R01-evidence/ACCEPTANCE_EVIDENCE.md` | stage-1 `F-021` | qualifying run only |
| F-037 | ALV-N020 (PKG-02) | same | same | stage-1 `F-037` | qualifying run only |
| F-155 | ALV-N020 (PKG-02) | same | same | stage-1 `13.05` | qualifying run only |
| F-014 | ALV-N020 (PKG-02) | same | same (and `TEST_RESULTS.md`) | none | add a stage-1 step |
| F-107 | ALV-N021 (PKG-04) | `.alveara/reviews/ALV-N021/A1-R02.md` (APPROVED) | `.alveara/handoffs/ALV-N021/A1-R01-evidence/ACCEPTANCE_EVIDENCE.md` | none | tag a step in its R05 stage |
| F-118 | ALV-N021 (PKG-04) | same | same | none | same |
| F-053 | ALV-N021 (PKG-05) | `.alveara/reviews/ALV-N021/A2-R02.md` (Stage 1 approved) and the A2 Stage 2 record `A2-R02-STAGE2.md` | `.alveara/handoffs/ALV-N021/A2-R01-evidence/ACCEPTANCE_EVIDENCE.md` | none | same |
| F-061 | ALV-N021 (PKG-05) | same | same | none | same |
| F-071 | ALV-N021 (PKG-05) | same | same | none | same |
| F-059 | ALV-N021 (PKG-05) | same | same | none | same |
| F-063 | ALV-N021 (PKG-05) | same | same | none | same |
| F-065 | ALV-N021 (PKG-05) | same | same | none | same |
| F-078 | ALV-N022 (PKG-06) | `.alveara/reviews/ALV-N022/A3-R01.md` (APPROVED; attempts A1, A2 reviewed before it) | attempt A1 by `docs/design/ALV-N022_SCOPE_MATRIX.md` ("banner refreshes after any clinical write") | none | same |
| F-086 | ALV-N022 (PKG-06) | same | attempt A1 by the scope matrix | none | same |
| F-084 | ALV-N022 (PKG-06) | same | attempt A1 by the scope matrix ("allergies only: no second item for any live match") | none | same |
| F-085 | ALV-N022 (PKG-06) | same | attempt A1 by the scope matrix ("encounter medication goes to the chart") | none | same |
| F-111 | ALV-N022 (PKG-06) | same | attempt A1 by the scope matrix (with F-085) | none | same |
| F-103 | ALV-N022 (PKG-07) | same | attempt A2 by the scope matrix, under **amended OD-06** (owner 2026-11-17, `ALV-N022_A2_STEP0_AND_ADDENDUM_01.md`): same-patient completion, adoption and append-only amendment may attribute to a Draft or Finalized encounter without changing it; diagnosis creation/re-link on a Finalized encounter is refused (`encounter_finalized`). The scope-matrix wording "completion and adoption refuse a finalized encounter" is superseded | none | same |
| F-185 | ALV-N023 (PKG-08) | `.alveara/reviews/ALV-N023/R01.md` (APPROVED) | `.alveara/handoffs/ALV-N023/R01-evidence/ACCEPTANCE_EVIDENCE.md` | none | same |
| F-188 | ALV-N023 (PKG-08) | same | same | none | same |
| F-221 | ALV-N023 (PKG-08) | same | same | none | same |
| F-114 | ALV-N024 (PKG-09) | `.alveara/reviews/ALV-N024/R02.md` (APPROVED) | `.alveara/handoffs/ALV-N024/R01-evidence/ACCEPTANCE_EVIDENCE.md` | none | same |

**Disclosed limits of this map.**
- ALV-N022's handoffs cite its decisions (PD-09a, OD-01 to OD-06) rather than finding ids, so its six findings are linked to the evidence through `ALV-N022_SCOPE_MATRIX.md` (finding -> attempt). The exact acceptance rows are named in each entry's `closedEvidence` at closure and checked by the reviewer then.
- The approving review files do not name the findings either; the finding-level link is the handoff evidence column.
- Findings that chain steps name without an exception (F-007, F-049, F-151) are listed in the register's new `noExceptionFindingIds`, so the register-agreement check accepts them; any other finding a step names refuses the run.

## Final tag coverage and closure (G7 closure, 2026-12-13)

All 22 entries are CLOSED in `docs/stabilization/TRACKED_EXCEPTIONS.json`, each `closedEvidence` naming both halves of its exit condition (the exact acceptance rows are named there). The "Tagged chain step today" and "G9 action" columns above are the pre-G9 state and are superseded by this table. Qualifying run `273329a3499746bcb375f433ffeb1d06` on `ef5568e`, manifest sha256 `79963a7b...d250`, independently reviewed APPROVED (`evidence/ALV-N028/g9/ALV-N028_G9_QUALIFYING_RUN_2_INDEPENDENT_REVIEW.md`). Pre-closure register kept unchanged at `evidence/ALV-N028/g7/TRACKED_EXCEPTIONS_PRE_CLOSURE.json` (sha256 `6a11609e...ce72`).

| Finding | Tagged chain step(s), all PASS in the qualifying run with the finding in `staleEntries` |
|---|---|
| F-021 | S01.0100 |
| F-037 | S01.0080 |
| F-155 | S01.0120 |
| F-014 | S01.0130 |
| F-107 | S08.0050 |
| F-118 | S09.0160 |
| F-053 | S04.0030, S04.0070 |
| F-061 | S04.0050 |
| F-071 | S04.0010 |
| F-059 | S04.0020 |
| F-063 | S04.0080 |
| F-065 | S04.0040 |
| F-078 | S05.0010 |
| F-086 | S05.0130 |
| F-084 | S05.0120 |
| F-085 | S05.0130 |
| F-111 | S05.0140 |
| F-103 | S06.0090, S07.0040 |
| F-185 | S07.0180 |
| F-188 | S07.0100 |
| F-221 | S07.0160 |
| F-114 | S09.0080 |

Reviewer attention: ALV-N022's evidence names decisions, not finding ids; its six findings link through `ALV-N022_SCOPE_MATRIX.md`. F-086 ("not established" reflects encounter chart reviews) is the most indirect: no acceptance row names it; the closure cites A1 rows 21 and 38 and the passing not-established test cases in the A1 artifacts.
