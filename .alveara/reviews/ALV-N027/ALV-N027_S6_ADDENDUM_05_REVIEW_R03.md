# Independent Review — ALV-N027 Slice 6 Addendum 05 R03

- **Reviewed document:** `docs/design/ALV-N027_S6_ADDENDUM_05_PROVIDER_SPECIALTY_CONTRACT.md`
- **Reviewed revision:** 3
- **Document commit:** `81f88e2`
- **Document SHA-256:** `b0769225b0992be8d35ae001dc49c4950409362029b19de0e3d2abfea7f1571a`
- **Review date:** 2026-12-02
- **Decision:** **CHANGES REQUIRED**

## R02 disposition

Revision 3 accepts the frozen 25-code-point list as the authority, removes runtime Unicode classification from pass/fail behavior, constructs the SQL set numerically, supplies a complete CHECK expression and requires real-database proof of the executed set. That design resolves the substance of R02.

The stated reliance on SQL Server accepting `TRIM(CONCAT(...) FROM value)` is acceptable only because the real-migrator tests must execute the actual expression. If the supported SQL Server rejects it, implementation must stop and return for review rather than substitute a different rule silently.

## Blocking finding

### 1. The committed C# example contains the invisible characters it says are forbidden

The paragraph beginning `SpecialtyCatalogueV1.Whitespace` says the C# array is written as numeric escapes, but the committed document does not show numeric escapes. Its example contains:

- a literal U+0009 tab after the first quote;
- a literal line break splitting the next character literal across two document lines;
- a literal U+3000 ideographic space before the final quote.

That directly contradicts “No invisible characters in any source file” and the proposed printable-ASCII source test. It also leaves the implementation agent with two conflicting instructions: use visible escapes, but copy an example containing actual invisible characters.

Replace the example with printable ASCII escape text, for example:

```csharp
'\u0009', '\u000A', '\u000B', /* ... */, '\u3000'
```

The complete production declaration must use visible numeric escapes for all 25 entries. Narrow the source-text test wording so it checks the C# whitespace declaration and `WhitespaceSql` construction, not every source character in unrelated prose or code. Pin those two declarations to printable ASCII plus the expected escape/expression syntax.

After editing, inspect the committed bytes around the example and confirm that no U+0009, U+000A-as-data, U+3000 or other member of W appears inside the example itself; ordinary line terminators between Markdown lines are of course allowed.

## Non-blocking scope accepted

Everything else in revision 3 is accepted, including the ordered numeric W list, `CONCAT(NCHAR(...))` SQL construction, complete CHECK expression, executed-SQL pin, ASCII matching rule, R01 corrections, migration behavior, API contract, eligibility matrix and client failure states.

## Required next step

Prepare revision 4 with this literal-source correction and a History entry for R03. Do not begin Part B implementation, fixture changes, migration work or the held baseline campaign until revision 4 is independently reviewed and approved.
