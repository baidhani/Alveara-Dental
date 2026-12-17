# Review request R02: ALV-N036 pre-implementation brief, revision 2

- **Date:** 2026-12-11. **Session:** CC-20261123-q4vn. On the owner's Go of 2026-12-11 (review R01 points, `.alveara/reviews/ALV-N036-BRIEF/R01.md`).
- **Brief:** `docs/design/ALV-N036_PRE_IMPLEMENTATION_BRIEF.md` rev2, committed in the local planning-only commit that adds this request (parent `cf8d7a0`, the local ALV-N030 screenshot-removal commit, on rev1 `9279fad` and `71107bd`; not pushed). **SHA-256 of the committed blob bytes:** `acda628e38a2bc946c86c4de3a52508de4500fbcbf36ec72920e812d6d243ad3`. Rev1 (`9279fad`, `7e50ca78...0371e7`) and request R01 are unchanged in git.

## R01 points and where rev2 answers them

| R01 | Rev2 |
|---|---|
| 1. Replay bound to the normalized request incl. reason and notes; replay rechecked under the locks before a stale/already-replaced refusal; tests | Sections 2 (`ReplaceRequestSha256`), 3.1 (normalization, current views on replay), 4 steps 2 and 8, 5 (table), 11 (replay tests) |
| 2. Availability under the locks; plan eligibility and links protected through commit; race tests with original and links intact | Section 4 steps 5, 6, 9, 12; 5.4 (plan rows `UPDLOCK, HOLDLOCK`, re-read, link-sequence index, lock order); 11 (race tests, negative controls); known limit on weekly-hours edits recorded (unchanged from booking) |
| 3. Q-7 wording | Sections 3, 4 step 3, 7, 9 (Q-7 now an owner decision; reviewer recommendation to allow), acceptance 9 |
| 4. 600-line rule | Section 14: narrow extraction (66 lines, step S0 with a five-part model-unchanged proof), about 722 lines after; one-time exception E-1 brought to the owner |

## Owner decisions needed before implementation
- **Q-7:** replace a still-eligible original whose start has passed into a future slot (reviewer: allow).
- **E-1:** `AlveraDbContext.cs` stays above 600 (787 -> about 722; one added call line, 66 lines moved out, nothing else added).

## Requested decision
`APPROVED_FOR_IMPLEMENTATION`, or `CHANGES_REQUIRED` with numbered findings, recorded in `.alveara/reviews/ALV-N036-BRIEF/R02.md`.
