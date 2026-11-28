# ALV-N027 Amendment A1 — Independent Review R02

**Decision:** APPROVED

**Reviewed request:** `.alveara/reviews/ALV-N027/AMENDMENT-A1-R02-REQUEST.md`  
**Reviewed scope:** U-047 / N27-S1-04 only  
**Prior amendment review:** `AMENDMENT-A1-R01.md`  
**Effect on story approval:** `BRIEFING-R03.md` remains approved for every unchanged requirement. U-047 is now approved under Amendment A1 R02.

## Approved design

Temporary passwords use:

`Adjective-Noun-NNN`

Example: `Silver-Harbor-427`.

- 256 frozen adjectives;
- 1,024 frozen nouns;
- three independently generated random digits;
- `256 × 1,024 × 1,000 = 262,144,000` combinations, approximately 27.97 bits;
- 13 to 18 characters because the owner approved familiar nouns up to seven letters; and
- the already approved 10-day expiry, one-time display, forced first-use change, lockout and no-logging controls.

This remains a deliberately owner-accepted temporary-credential risk. It is not presented as equivalent to the prior approximately 80/93-bit formats, and online lockout is not presented as protection against offline guessing of a stolen password hash.

## R01 correction disposition

| R01 requirement | R02 ruling |
|---|---|
| Keep format and entropy | **Resolved.** The owner-selected format is unchanged and its entropy calculation is correct. |
| Curate complete lists | **Resolved.** Both lists were reviewed in full; the owner approved the complete vocabulary and the seven-letter noun exception. |
| Remove the rejected vocabulary | **Resolved.** The R01 examples and owner-struck adjectives are absent and pinned in the rejected set. |
| Narrow the phrase claim | **Resolved.** The brief promises a grammatical adjective-noun phrase made from familiar spoken words, not that every combination has natural semantic meaning. |
| Separate mechanical proof from judgment | **Resolved.** The checker and brief distinguish mechanically enforced properties from human vocabulary review. |
| Pin exact list versions | **Resolved.** The committed files match the recorded SHA-256 values below. |
| Owner review before implementation | **Resolved.** The owner reviewed and approved both complete lists before this resubmission. |

## Frozen approved resources

The approved version-1 files are pinned exactly as follows:

- `TemporaryPasswordAdjectives.v1.txt`  
  SHA-256: `1a63bf01825a7b68fe753b4b2aca72cb40e53bccbe2ba3bde91cf8bcffce9029`
- `TemporaryPasswordNouns.v1.txt`  
  SHA-256: `4124c12826480df95c88548bf5fbffb2d1aa116e0d37376ba34626c5ee5a36c2`

The files contain 256 and 1,024 entries respectively and satisfy the defined mechanical structure: lowercase ASCII entries, sorted and unique, approved length ranges, no overlap, and no cross-list prefix relation. The checker is validation-only; it does not regenerate or silently edit the frozen resources.

Any change to either word list requires a new resource version, new hashes, owner approval and independent review. Implementation must not substitute a regenerated candidate list for the approved files.

## Implementation and proof authorization

The coding agent may now implement N27-S1-04 using the amended design. Required focused proof remains:

- exact format and list membership;
- deterministic index/digit mapping using an injectable fake random source;
- production generation through `RandomNumberGenerator`;
- password-policy acceptance;
- forced change after first sign-in;
- expiry at 240 hours ±1 second using the test clock;
- reissue resets the expiry; and
- no log line or audit detail contains the generated credential.

The general ALV-N027 controls in `BRIEFING-R03.md` remain in force: show the owner the slice code before its focused run, obtain approval for runs over five minutes, and stop for review if implementation evidence contradicts the approved design.

This amendment approval does not close ALV-N027, certify its implementation, authorize release or independently authorize a push.

