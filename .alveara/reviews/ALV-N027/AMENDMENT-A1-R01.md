# ALV-N027 Amendment A1 — Independent Review R01

**Decision:** CHANGES_REQUIRED

**Reviewed amendment:** Section 0b and N27-S1-04 of `docs/design/ALV-N027_PRE_IMPLEMENTATION_BRIEF.md`, dated 2026-11-27  
**Change:** U-047 temporary-password format from `Word-Word-NN` to `Adjective-Noun-NNN`  
**Effect on prior approval:** `BRIEFING-R03.md` remains approved for every unchanged ALV-N027 requirement. The amended U-047 generator and its two word lists are **not authorized** yet.

## Ruling on the format

The `Adjective-Noun-NNN` format is acceptable in principle:

- `256 × 1,024 × 1,000 = 262,144,000` combinations, approximately 27.97 bits;
- it is stronger than the approximately 26.6-bit format whose risk the owner already accepted;
- the three digits are random, not personal data;
- the 10-day expiry, forced first-use change, one-time display, lockout and no-logging rules remain intact; and
- the deterministic injectable-random-source tests are appropriate.

The issue is the actual proposed vocabulary, not the format or entropy calculation.

## Blocking issue — the generated lists do not meet their own contract

The committed candidate outputs satisfy the simple mechanical checks: 256 adjectives, 1,024 nouns, lowercase ASCII, four to six letters, no duplicate or overlapping entries, and no prefix relation. They do **not** satisfy the brief's semantic and phone-readability rules.

Examples from `TemporaryPasswordNouns.v1.txt`:

- entries that are not ordinary concrete nouns in the intended use include `ardent`, `argue`, `bland`, `ever`, `fiscal`, `iced`, `ignite`, `jovial`, `linger`, `molten`, `sunny`, `timid`, `upward`, `verbal` and `yummy`;
- words with silent letters include `autumn`, `castle`, `climb`, `column`, `design`, `honor`, `lamb` and `salmon`, contradicting the stated no-silent-letter rule;
- words likely to be difficult to spell correctly from speech include `cairn`, `caviar`, `cruet`, `dahlia`, `ensign`, `geyser`, `jalopy`, `lariat`, `mohair`, `ocelot`, `pewter`, `sienna`, `sierra`, `siphon` and `toucan`; and
- `ankle`, `enamel` and `organ` conflict with the stated exclusion of medical/anatomical terms.

The build script checks only membership in hand-written exclusion sets and a narrow one-letter confusability rule. It does not prove part of speech, concreteness, pronunciation, absence of silent letters or ease of spelling. Its comments therefore overstate what it validates.

The claim that every adjective “reads naturally before any noun” is also too strong. Even mechanically valid adjective/noun pairs can be awkward or meaningless. The product can promise a short grammatical adjective-noun phrase, not that all 262,144 word pairs have natural meaning.

## Required correction

1. Keep the owner-approved `Adjective-Noun-NNN` format and entropy.
2. Manually curate both frozen lists. The noun list must contain ordinary, concrete nouns that are familiar, pronounceable and reasonably spellable when heard. The adjective list must contain familiar descriptive adjectives suitable for spoken credentials.
3. Remove or replace the examples above and perform the same review across the complete lists; correcting only the cited examples is insufficient.
4. Amend the contract from “every combination reads naturally/has meaning” to the enforceable rule that the output is a grammatical adjective-noun phrase made from familiar spoken words. Avoid claims that cannot be proven across every combination.
5. Make the build script and automated tests accurately distinguish:
   - mechanically proven rules: count, characters, length, duplicates, overlap, prefix relations, fixed blocked sets and deterministic selection; and
   - human-reviewed rules: correct adjective/noun classification, ordinary vocabulary, pronunciation, spelling clarity and sensitivity.
6. Record the SHA-256 of each corrected frozen list in the resubmitted amendment so the approved vocabulary cannot change silently during implementation.
7. Show the corrected complete lists to the owner before approval. Do not generate the application password code against the rejected lists.

## Review route

Submit Amendment A1 R02 with the corrected lists, their hashes and the narrowed vocabulary claim. No broad briefing rewrite or test run is required.

The coding agent may continue work that is unchanged by Amendment A1 under `BRIEFING-R03.md`, but N27-S1-04 must remain paused. Alternatively, reverting N27-S1-04 to the previously approved `Word-Word-NN` design restores the existing approval without this amendment.

This review does not authorize a push.

