# Independent Review — ALV-N027 Slice 6 Addendum 05 R04

- **Reviewed document:** `docs/design/ALV-N027_S6_ADDENDUM_05_PROVIDER_SPECIALTY_CONTRACT.md`
- **Reviewed revision:** 4
- **Document commit:** `6ecfd0d`
- **Document SHA-256:** `3e889c4cda025ac9f42a7391ed5d14371e134f8b957a3407d79740111c18feeb`
- **Review date:** 2026-12-02
- **Decision:** **APPROVED FOR IMPLEMENTATION**

## Decision

Addendum 05 revision 4 is approved as the controlling contract for ALV-N027 slice 6 Part B, N27-S6-01 (F-023 and F-024). It amends the specialty and API portions of the pre-implementation brief only within the scope it states.

## Review findings closed

- **R01:** the C# and frozen migration implementations, request presence and precedence, trimmed-storage constraint, deterministic per-code report and client catalogue failure states are fully specified.
- **R02:** W is a fixed ordered set of 25 numeric code points, independent of runtime Unicode classification, and SQL constructs it visibly with `CONCAT(NCHAR(...))`.
- **R03:** the production C# declaration is one printable-ASCII line containing exactly 25 `\uXXXX` escapes in the frozen order. The committed document contains no member of W as hidden data other than ordinary document spaces and line terminators. The source test is correctly limited to the two construction declarations.

The revision-4 declaration was independently checked: 25 escapes, no control or non-ASCII character on the declaration line, and exact numeric order. The document checksum matches the submitted value.

## Implementation boundary

Implementation is authorized only within revision 4, including:

- catalogue v1 and its fixed aliases;
- the separate C# helper and frozen migration SQL with real-database parity proof;
- the coded columns, constraints, migration report and guarded Down behavior;
- the compatibility request adapter and additive response/field-error contract;
- the catalogue endpoint and its loading, failure, retry, abort and late-answer states;
- the provider-eligibility and needs-review matrix;
- the stated completion-fixture repair and focused evidence plan.

The SQL construction remains a mandatory stop condition: if the supported SQL Server rejects `TRIM(CONCAT(...) FROM value)`, or if C# and migration SQL differ on any parity case, stop and return for review. Do not silently substitute another whitespace or matching rule.

No additional endpoint, permission, schema field, catalogue entry, alias, fuzzy match, eligibility exception, migration guard or audit content is authorized by this approval.

## Repository-control and next step

Commit this R04 record unchanged, with its SHA-256 and a PROGRESS entry. The documentation chain through `6ecfd0d` and that review-record commit may then be pushed to `origin/main`.

After the review record is durable, Part B may proceed with the previously proposed measured baseline: run the first unmeasured backend class, report its duration and the resulting estimate before the remaining multi-class campaign. Product code, fixture changes and migration work may then follow the approved per-change sequence and stop rules.
