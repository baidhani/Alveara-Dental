# ALV-N028 G9 - stage 1 completion and stage 4 finding proof

Session CC-20261123-q4vn, 2026-12-12. Brief: G9-BRIEF-R02 (approved for implementation). Owner Go of 2026-12-12 for the F-063 permission proof.

These are development runs of stages 0, 1, 3 and 4 (`Invoke-AccumulatedChain.ps1 -OnlyStage 0,1,3,4`). Each is a **PARTIAL diagnostic, not a 0-4 prefix**: stage 2 does not exist yet. No result here qualifies. Each run took about 7 minutes, within the 45-minute development allowance.

## What was built

### Stage 1 (`stage-01.spec.ts`)
- **S01.0130, F-014.** The test stops the runner's own API (the 13.05 control). Sign-in then says the server cannot be reached and never "Invalid username or password." After the restart, the same credentials sign in.
- **S01.0150, D1 to D6.** Six R05 logins are created disabled and with no role (`r05Accounts.ts`). A disabled login sees the disabled message. Each login is then given its role and enabled, and the user list shows the role and Enabled.

### Stage 1b (`stage-01b.spec.ts`, S01.016010 to S01.016090)
E1 to E9, the practice configuration, one step per area:
- **E1:** practice details (F-019).
- **E2:** staff profiles.
- **E3:** providers from eligible staff only (PD-31).
- **E4:** location and operatories. A duplicate name gives 409 `operatory_name_taken`.
- **E5:** appointment types. 47 minutes gives 400 `invalid_duration`.
- **E6:** weekly hours, blocked time and the availability check.
  - A backwards window gives 400 `invalid_range`, and the revision is unchanged.
  - The screen's row error (F-025) is checked.
  - Switching provider shows that provider's own hours.
- **E7:** the scheduling preview shows the label and local times and never the private reason (F-026).
- **E8:** the catalog, L1000 to L5000 (`r05Catalog.ts`).
  - The duplicate code and the negative fee are refused.
  - The fee is checked for every code.
  - One code system (F-020, F-027, F-028).
- **E9:** the registration requirements page.

### Stage 4 (`stage-04.spec.ts`)
- **S04.0010, F-071 (ADD).** Dev is booked for tomorrow and confirmed. Check-in today gives 409 `check_in_wrong_day`. Completed and CheckedOut are refused, and nothing changes.
- **S04.0020, F-059.**
  - The front desk's start and end of treatment get 403 `booked_provider_only`.
  - Its card shows no Start or End button.
  - The step also checks that no role completes from Checked in:
    - desk and manager: 409 `illegal_transition`;
    - dentist: 403 `not_the_one_who_started_treatment`;
    - hygienist and assistant: 403 `complete_not_permitted`.
- **S04.0030 and S04.0070, F-053.** Both were already in place and are verified against the acceptance.
- **S04.0040, F-065.** After checkout, the card says "Ready for checkout - every item is resolved; the visit can be completed." Both the front desk and the treating dentist are offered Complete. The manager then completes.
- **S04.0050, F-061 (ADD).** Reassigning onto a busy provider gives 409 `provider_double_booked`. Onto a busy room gives 409 `operatory_conflict`. Onto the provider's blocked time gives 409 `provider_unavailable` (`blocked_time`). Nothing moves, and no reassignment event is written.
- **S04.0080, F-063 (new step; F-063 moved here from S04.0020).** The permission is changed only through the existing policy API, `PUT /api/permissions/overrides`. No product code and no default role permission was changed. The step goes in this order:
  1. **Original setting read.** `Hygienist / CompleteOwnStartedVisit`: effective false, source default.
  2. **Visit set up.** Dev is booked with Harper at 16:00. The visit takes the whole path: the desk confirms and checks in, the assistant marks ready and seats, and Harper starts and ends treatment.
     - The server reports only `departure` open. The follow-up item is resolved by the server itself, because Dev's 2026-01-16 visit is already booked.
  3. **Not granted.** Completing gives 403 `complete_not_permitted`, and the visit stays CheckedOut.
  4. **Granted.** Completing gives 409 `checkout_incomplete` while the departure is open. Nothing moves.
  5. **Departure recorded.** Harper completes. The history names her account.
  6. **Restored.** `Revert` runs in a `finally` block, so it runs even if the test fails. The setting read back matches the original (effective false, source default).
  7. **Audit history.** The history total grew by exactly 2:
     - Granted, false to true;
     - Reverted, true to false.

     Both have their reasons and the same administrator (`stage0-admin`). The run attached them to its report. The copy is kept in `F063_PERMISSION_AUDIT_dev11-8d76aca4.json`, scanned: no tokens or credentials.

## Development runs and what each found
All failures were in the new test code. No product defect was found, and no assertion was loosened. Each fix either corrects a wrong assumption or waits for the screen instead of reading it once.

| Run | Result | Cause | Fix |
|---|---|---|---|
| dev1 | 44/44 pass, exit 1 | The manifest was edited during the run (11 new steps reported missing) | Do not edit the manifest during a run |
| dev2 | exit 2 | Register refusal for F-019, F-020, F-025, F-026, F-027, F-028. The row locator in S01.0150 was wrong. There was no active location for E4. | Added to `noExceptionFindingIds`. Row located by its role label. Location created in stage 1, and stage 3 creates it only when it is missing. |
| dev3 | E6 fail | Picked the provider by the label "Dentist". The product stores the free-text specialty as "Custom: Dentist". | Select by provider id |
| dev4 | E6 fail | "Window 2" was Tuesday's saved window, not the added one. The discard question was declined, so the screen correctly stayed. | Use window 6, and assert "Unsaved changes" is gone before switching |
| dev5 | E7 fail | The preview's 14 days start at the browser's date (2026-12-12). The server ran on the injected 2026-01-15. | E7 gives the browser the server's injected time (`page.clock.setSystemTime`, time keeps running) |
| dev6 | E8 fail | The fee is per version (`version.fee`) | Read `version.fee` and check every code |
| dev7 | E8 and 3.13 fail | The catalog is a list, not a table. 3.13 counted calendar blocks before they rendered. | Rows found by the "Fee and change history of" label. 3.13 waits with `toHaveCount`. |
| dev8 | 51/51 pass, exit 1 | Expected: F-014 was in the title but not yet IN_PLACE | F-014 set IN_PLACE |
| dev9 | S04.0020 fail | The refusal `reason` is `null`, not absent | Expected value corrected |
| dev10 | S04.0080 fail | The follow-up was already resolved (Dev's later booking), so completion was allowed | The departure is left open across the grant instead. The test also asserts the open items. |
| dev11 | 52/52 pass, 58 checks, exit 1 | Expected: F-063 in the title, not yet IN_PLACE | F-053, F-059, F-061, F-063, F-065 and F-071 set IN_PLACE and added to the titles |

Development run 12 (titles tagged) is the confirmation run. Its result is in PROGRESS.md.

## Assumptions (logged)
1. **Procedure codes and fees.** R05 keeps L1000, L3000 and L4000 in full. L2000 (Adult cleaning, 110), L5000 (Extraction, 200) and the crown fee (950) are chosen here.
2. **Location.** The "Chain Dental" location is created in stage 1 (E4). Stage 3 creates it only when no active location of that name exists.
3. **Moved step.** 6.4:L141 moved from the stage-1 consolidation to its own stage-9 step S09.0170 (TO_BUILD), because it needs a used procedure.
4. **Browser clock.** Wherever a screen works out "today" in the browser, the chain gives the browser the server's injected time. In real use the two clocks agree. Later stages that read "today" in the browser need the same alignment.
5. **Specialties.** E3 sends the specialties as free text, "Dentist" and "Hygienist". The product shows them as "Custom: Dentist" and "Dental Hygiene": "Hygienist" matches a catalog entry, "Dentist" does not.

## Logged, not fixed
- **U-122.** The permission-policy history uses the machine clock (`PolicyWriteService.cs:138`, `:211`), not the clock service. Under the injected clock it was stamped 2026-12-12, while the rest of the run carries 2026-01-15. There is no production effect.

## Checks
- `node scripts/chain/ChainManifest.mjs --check-specs`: clean.
- Every changed chain spec type-checks (`tsc --strict`).
