# Review request R01: ALV-N035 pre-implementation brief (staff profiles, U-048)

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Requested by:** the implementation agent, on the owner's Go of 2026-12-10 ("prepare the ALV-N035 staff-profile brief using Part B of the combined brief ... submit the brief for independent review").
- **Brief (committed review snapshot):** `docs/design/ALV-N035_PRE_IMPLEMENTATION_BRIEF.md`, revision 1, committed in the local planning-only commit that also adds this request (parent `4ed69f6`; not pushed). **SHA-256 of the committed blob bytes:** `f5bba9a5c732451736a69ade44bbf2a48e6279cb74a7bd4bd4dcf4d016553fdd` (staged index blob, LF line endings). Verify with `git show <commit>:docs/design/ALV-N035_PRE_IMPLEMENTATION_BRIEF.md`, hashed as raw bytes.
- **Relation to the combined brief:** Part B (sections 4 to 8) of `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` has had no review decision. This brief carries Part B section 4 forward for ALV-N035 and makes it testable. The combined brief is not changed. A separate `PART-B-R01.md` for ALV-N036, ALV-N031 and ALV-N032 remains open.

## The owner's constraints (Go of 2026-12-10) and where they are met

| Constraint | Brief |
|---|---|
| Keep the approved fields | sections 0 and 2.1: only the U-048 fields; no identification numbers; D-8 exclusions kept |
| Preserve existing display names | sections 2.2 (no data update), 4 and D-N35-3 (completion never renames); acceptance 3 |
| Keep legacy profiles usable | sections 2.3 and 4 (no existing route requires the new fields); acceptance 3 |
| Focused proof that the wizard's staff step works with the expanded form | sections 3 and 8; acceptance 7 and 8; W1 (both ALV-N034 wizard specs, updated and run) |

## Points found by the code survey that differ from Part B's wording

1. **No "Manage staff" permission exists.** Staff routes use `ManagePracticeConfiguration` (D-N35-5).
2. **Prescriber identifiers already exist** on `StaffProfile` (`LicenseNumber`, `LicenseJurisdiction`, `Npi`; ALV-N026). They are read as professional credentials, outside the "no identification numbers" ruling (D-N35-6; U-048 places NPI and DEA with providers).
3. **Existing document storage strips no image metadata.** Metadata removal comes from reusing the ALV-N020-C01 image pipeline (section 6).
4. **The document integrity sweep would list staff photos as orphans removable by a reviewer.** It must learn the new reference (section 6, a required shared-component change).
5. **Display names are unique** (`staff_name_taken`), so a derived name can collide (D-N35-2).
6. **Unknown request fields are not refused anywhere today.** They are added to the staff request records only.
7. **Making fields required on the server** changes the create request for every caller: 9 backend test files, 5 client test files and 8 real-backend specs. Two of those specs are run here; six are deferred to ALV-N028 (section 8, ledger N35-4).

## Owner decisions pending

Section 9, D-N35-1 to D-N35-8, has recommendations. The owner's answers are needed before implementation, whatever the review decision.

## Requested decision

`APPROVED_FOR_IMPLEMENTATION`, or `CHANGES_REQUIRED` with numbered findings, recorded in `.alveara/reviews/ALV-N035-BRIEF/R01.md`.
