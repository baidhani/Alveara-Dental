# Independent Review — ALV-N027 Slice 6 Addendum 05 R02

- **Reviewed document:** `docs/design/ALV-N027_S6_ADDENDUM_05_PROVIDER_SPECIALTY_CONTRACT.md`
- **Reviewed revision:** 2
- **Document commits:** `b21fcd3`, followed by documentation-only checksum correction `d9a6c57`
- **Document SHA-256:** `f77c37c0b87e0b14e5012ce5847ce7a33c0a8ef265a20b92e7db455620c1ec05`
- **Review date:** 2026-12-02
- **Decision:** **CHANGES REQUIRED**

## R01 disposition

Revision 2 substantively resolves all five R01 findings:

1. C# and migration SQL are separate frozen implementations with real-migrator parity tests.
2. Field presence, dual-form agreement and stored-text precedence are specified.
3. The database constraint and failed-Up test now enforce trimmed custom storage.
4. The audit report lists all 15 codes deterministically and defines repeat-Up behavior.
5. The catalogue form has loading, ready, failure, retry, abort and stale-answer behavior with tests.

Those corrections are accepted and need not be reopened except where the single blocker below requires a local change.

## Blocking finding

### 1. The frozen whitespace rule is still tied to mutable runtime behavior and an unstable invisible SQL literal

The addendum correctly declares W to be an exact, frozen set of 25 code points, but two implementation requirements undermine that guarantee.

First, the proposed pin says the explicit C# array must equal whatever `.NET char.IsWhiteSpace` returns over all UTF-16 code units. `char.IsWhiteSpace` follows the runtime's Unicode tables and may change after a .NET/Unicode upgrade. A future runtime change must not silently redefine catalogue-v1 matching or force a test-driven edit to the frozen set. Pin the C# array directly to the 25 literal numeric code points. A test may record that the current supported runtime classifies those 25 as whitespace, but runtime classification outside the frozen set must not determine pass/fail behavior or authorize changing v1.

Second, requiring a source literal `N'…'` that physically contains tab, CR, LF, NEL and the other invisible characters is not checkout-stable. Git line-ending conversion can transform an embedded LF into CRLF, and invisible source characters are difficult to review reliably. The CHECK example also contains the placeholder `N'<W>'`, so it is not yet the complete executable expression the text says is frozen.

Revise section 2 and the CHECK expression to construct W visibly and deterministically from numeric code points, for example with an explicit ordered `NCHAR(...)` concatenation assigned to an SQL variable or an explicit values table. The migration must use that same visible construction for trimming, replacement and the constraint. Pin the ordered numeric list and the actual migration behavior; do not require invisible characters to appear literally in the C# or SQL source. Keep the real-migrator parity cases from revision 2.

Add one test proving a checkout/source line-ending difference cannot change W—for example, the executed migration's numeric construction yields the exact ordered 25-code-point string regardless of source-file line endings.

## Non-blocking scope accepted

All other revision-2 scope is accepted, including the ASCII-only matching gate, coded-field authority, internal-whitespace preservation, legacy blank-row refusal, guard 51314, exact 15-code audit sentence, catalogue failure states, eligibility matrix and fixture direction.

## Required next step

Prepare revision 3 with a History entry for this R02 finding. No Part B product code, fixture changes, migration work or held baseline campaign is authorized until revision 3 is independently reviewed and approved.
