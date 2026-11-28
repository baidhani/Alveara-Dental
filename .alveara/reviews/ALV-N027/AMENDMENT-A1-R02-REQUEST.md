# ALV-N027 Amendment A1: resubmission for review R02

**Submitted:** 2026-11-27 (session CC-20261123-q4vn)
**Answers:** `AMENDMENT-A1-R01.md` (CHANGES_REQUIRED)
**Scope:** N27-S1-04 (U-047) only. Every other point of `BRIEFING-R03.md` is unchanged. No generator code has been written; no test run is needed.

## What to review
- `docs/design/ALV-N027_PRE_IMPLEMENTATION_BRIEF.md`, section 0b ("R02 resubmission") and item N27-S1-04
- `docs/design/ALV-N027_OWNER_DECISION_RECORD.md`, addendum 5
- `src/Alveara.Api/Architecture/Identity/TemporaryPasswordAdjectives.v1.txt` (256 words)
- `src/Alveara.Api/Architecture/Identity/TemporaryPasswordNouns.v1.txt` (1,024 words)
- `scripts/dev/CheckTemporaryPasswordWords.py` (replaces `BuildTemporaryPasswordWords.py`)

## R01 points and answers
| R01 point | Answer |
|---|---|
| 1. Keep format and entropy | Unchanged: Adjective-Noun-NNN, 256 × 1,024 × 1,000, ~27.97 bits |
| 2. Curate both lists by hand | Nouns re-reviewed in full (~300 removed, 218 very common 7-letter nouns added on the owner's decision); adjectives reviewed word by word by the owner (43 struck). The owner approved both complete lists |
| 3. Whole-list review, not only the examples | Done. All R01 examples are gone and are in the checker's `REJECTED_IN_REVIEW` set, with the owner's struck adjectives |
| 4. Narrow the claim | "A grammatical adjective-noun phrase made of familiar spoken words"; no claim that every pairing reads naturally |
| 5. Separate proven and human-reviewed rules | The checker's header and the brief list each separately; the lists are hand-maintained, never regenerated |
| 6. Record SHA-256 | Adjectives `1a63bf01825a7b68fe753b4b2aca72cb40e53bccbe2ba3bde91cf8bcffce9029`; nouns `4124c12826480df95c88548bf5fbffb2d1aa116e0d37376ba34626c5ee5a36c2` |
| 7. Owner sees complete lists first | Done (2026-11-27) |

## One change beyond R01 (owner decision, ask the owner before rejecting)
Nouns may have 4 to 7 letters (was 4 to 6), so the password length is 13 to 18 characters (was 13 to 17). Reason: fewer than 1,024 familiar 4-to-6-letter nouns pass every rule. Condition set by the owner: only very common, very well-known 7-letter words.

## Evidence
`python scripts/dev/CheckTemporaryPasswordWords.py` prints both hashes above and "all mechanical rules pass" (exit code 0). A deliberately broken copy (an unsorted word and a prefix pair) was reported with 2 problems, so the checker does fail.
