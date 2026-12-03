# Independent Review — ALV-N027 Slice 6 Addendum 05

- **Reviewed document:** `docs/design/ALV-N027_S6_ADDENDUM_05_PROVIDER_SPECIALTY_CONTRACT.md`
- **Reviewed revision:** 1
- **Document commit:** `2f2e245`
- **Document SHA-256:** `c85b79396ac641629606bf4b597c49906bd4a0b1bd33529149c008ee778ef0e1`
- **Review date:** 2026-12-02
- **Decision:** **CHANGES REQUIRED**

## Blocking findings

### 1. The normalization contract is not implementable as one function across C# and migration SQL

Section 2 says one normalization function is used by the migration, API and compatibility adapter. A committed EF migration cannot call the later runtime C# helper: its catalogue and matching SQL must remain a frozen migration snapshot. Revise the contract to require:

- one C# catalogue-v1 normalization/resolution helper for current API paths;
- one self-contained, frozen catalogue-v1 SQL mapping inside the migration;
- parity tests that run the same cases through both implementations and compare the resulting code and custom text.

The SQL case rule must also be exact. Applying `COLLATE Latin1_General_BIN2` only after `UPPER(...)` does not prove installation independence, because case conversion may already have used the database or column collation. State the complete SQL expression with the fixed collation applied before case conversion, and pin it in the migration tests. Define what “whitespace” means for trimming and collapsing so C# and SQL do not disagree on tabs, line breaks, non-breaking spaces or other Unicode whitespace. Include labels, every alias, odd case, repeated whitespace, accents and representative Unicode edge cases in the parity set.

### 2. Dual-field request resolution leaves the stored custom text ambiguous

Section 4.1 allows legacy `specialty` and coded fields to agree by normalized custom text, but does not say which spelling, case or internal spacing is stored when the two supplied texts normalize equally but differ. It also does not freeze whether null, empty and whitespace-only JSON strings count as supplied.

Revise the request contract to define, for every field:

- omitted, null, empty and whitespace-only behavior;
- the exact equality rule when both request forms are present;
- which field is authoritative for the stored custom text when the two forms agree;
- whether stored custom text preserves internal whitespace or stores the collapsed normalization.

A safe rule is that the coded fields are authoritative after agreement is proved, and the trimmed `specialtyCustomText` is stored; the legacy field is only corroborating compatibility input. Add boundary tests for each presence state and for agreeing custom values that differ only in case, surrounding whitespace and internal whitespace.

### 3. The database constraint does not enforce the stated trimmed-storage invariant

Section 3 requires custom text to be trimmed, but `CK_ProviderProfiles_SpecialtyCustom` only requires at least one character after trimming. A direct write can therefore store padded text while satisfying the proposed constraint. Revise the CHECK so a CUSTOM value must equal its defined trimmed form as well as be non-empty, and keep standard-code text null.

Because the existing column has no database trim constraint, add a migration failure test for a legacy whitespace-only value. It must show that Up refuses and leaves the original schema, rows and audit log unchanged. The test list must also prove that padded custom text is rejected by the new CHECK. These cases must use the same whitespace definition settled under finding 1.

### 4. The count-report format contradicts the brief’s “counts per code” requirement

Section 7’s example includes `CUSTOM=0` and an aggregate `other standard codes=0`, while the next bullet says only codes with non-zero counts are named. Neither rule is a deterministic count for every catalogue code.

Freeze one exact, testable format that lists all 15 catalogue-v1 codes in table order, including zeros, followed by the providers-needing-review count. Do not use an “other standard codes” aggregate. The exact-details test must pin the complete sentence and prove it contains no provider name, account name, identifier or specialty text. Clarify that a later Down and re-Up appends another truthful migration audit event rather than rewriting or deleting the first one.

### 5. The new catalogue endpoint has no client failure contract

The provider form now depends on `GET /api/config/provider-specialties`, but the addendum defines only the successful response and permission refusal. Specify what the configuration page does when the catalogue read fails, is malformed or arrives after the active form/context has changed.

The failure state must not show an empty list as if no specialties exist, must not permit a save with stale or missing catalogue data, and must provide a retry or reload path. Add client tests for refusal/network failure, malformed data and a late answer that must not replace the current form’s catalogue state.

## Non-blocking scope accepted

The following direction is accepted and need not be reopened in revision 2 unless a blocking correction requires a local wording change:

- catalogue-v1 codes, labels and aliases remain exactly those approved in brief section 6;
- `SpecialtyCode` and `SpecialtyCustomText` replace the old storage column;
- legacy one-character values survive migration as CUSTOM, while API writes require 2–100 characters;
- Down reconstructs labels/custom text, refuses with guard 51314 before any change when custom text exceeds 80 characters, and is meaning-preserving rather than byte-exact;
- the legacy request adapter, additive response fields, display-string behavior and catalogue endpoint are acceptable in principle;
- a staff profile without an account is ineligible;
- existing ineligible providers remain readable and schedulable, may be deactivated, and cannot be created, ordinarily edited or reactivated until eligible;
- availability and blocked-time edits are scheduling operations and remain allowed;
- `needsReview` is computed from the current account role;
- a durable, transactional, value-free migration audit row is an acceptable reporting mechanism;
- fixture repair may give the completion fixture a Dentist account after the contract is approved.

## Required next step

Prepare revision 2 with a History section mapping each blocking finding to its correction. Do not implement Part B product code, fixture changes or the migration, and do not begin the held multi-class baseline campaign, until revision 2 is independently reviewed and approved.
