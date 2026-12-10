# ALV-N029 R02: acceptance evidence map

Each criterion is quoted in short from brief section 5 and mapped to the test methods that assert it and the saved run that executed them. Test classes are in `src/Alveara.Api.Tests/`; client files in `src/alveara-client/`. Run logs: server `docs/design/evidence/ALV-N029_SERVER/`, client `docs/design/evidence/ALV-N029_CLIENT/`, walkthrough `docs/design/evidence/ALV-N029_WALKTHROUGH/`.

Legend: **met** = every sub-item asserted and passed in a saved run; **flagged** = supported, with the named sub-item proven indirectly or not asserted.

## AC-1 Modes, transitions and start date: met
| Sub-item | Assertion | Run |
|---|---|---|
| Manual ↔ Scheduled, Daily ↔ Weekly, Sequential ↔ Random; Manual restores the fixed background; each change audited | `LoginThemeRotationApiTests.Modes_switch_with_audit_a_future_start_shows_the_fixed_background_until_that_midnight_and_Manual_restores_it` | G2 run 2 |
| Future start: fixed until that midnight, rotation from it | same test; `LoginThemeScheduleTests.Manual_and_the_days_before_the_start_date_show_the_fixed_background_and_the_start_date_shows_the_first_rotation_theme` | G2 run 2, G1 |
| Changed date in the past / > 1 year / not a week-start day refused, never rounded; unchanged passed date kept; Weekly or week-start change rechecks | `LoginThemeRotationApiTests.Start_date_rules_a_changed_date_is_checked_an_unchanged_passed_date_is_kept_and_a_weekly_change_rechecks_it` | G2 run 2 |
| Browser | W1 R1 (Daily Random, start tomorrow, fixed shows), R5 (switch to Weekly Sequential), R10 (back to Manual) | W1 |

## AC-2 Daily boundaries: met
| Sub-item | Assertion | Run |
|---|---|---|
| Changes exactly at practice midnight (one instant before = old) in two zones | `LoginThemeScheduleTests.Daily_changes_exactly_at_practice_local_midnight` (America/Chicago, Asia/Tokyo) | G1 |
| Spring-forward and fall-back days are one period each | `A_dst_day_in_chicago_is_one_daily_period` (2030-03-10, 23 h; 2030-11-03, 25 h) | G1 |
| Zone whose DST change happens at midnight | `A_zone_whose_clocks_change_at_midnight_still_changes_the_period_at_the_start_of_the_practice_day` | G1 |
| Host's own zone set differently | Follow-up `LoginThemeHostZoneTests.Daily_boundaries_hold_in_practice_zones_that_differ_from_the_host_zone` (2 cases): zones chosen at run time to differ from the host by id and rules; every day of 2030 changes exactly at practice midnight; the DST zone has one 23 h and one 25 h day. Recorded: host "Central Standard Time", zones Europe/London and Asia/Tokyo. No machine setting changed | G4 |

## AC-3 Weekly boundaries: met
| Sub-item | Assertion | Run |
|---|---|---|
| Changes only at midnight of the week-start day, two week-start days, the same zones, DST week each direction, year boundary | `Weekly_changes_only_at_midnight_of_the_week_start_day` (Chicago Monday spring week; Chicago Sunday autumn week; Tokyo Monday across 2030/2031; Tokyo Sunday) | G1 |

## AC-4 Random order, repeats and "Shuffle again": met (R02 fix for review R01)
| Sub-item | Assertion | Run |
|---|---|---|
| Same background for every caller and after a restart | `LoginThemeRotationGraceApiTests.No_request_attribute_influences_the_public_result`, `A_restarted_host_gives_the_same_theme_for_every_instant_tested`; W1 R4 | G2 run 2, W1 |
| Each usable background once per cycle; no consecutive repeat over 1,000 periods, M = 2, 3, 4, 12, both schedules | `Random_never_repeats_consecutively_over_1000_periods_and_shows_each_background_once_per_cycle` | G1 |
| Searched colliding seed gets the swap | `A_searched_seed_whose_raw_permutations_collide_at_a_cycle_boundary_gets_the_swap` | G1 |
| Golden values | `Fixed_seed_golden_values` | G1 |
| Epoch never opens with its predecessor | `An_epoch_never_opens_with_its_preceding_background` (M = 2, 3, 4) | G1 |
| Shuffle: unchanged until the boundary, new order from it, outgoing link at the boundary, second shuffle keeps the grace link, 404 case with three backgrounds, A → B → A case | `A_second_shuffle_keeps_the_outgoing_order_for_the_whole_grace_period_and_pruning_never_changes_a_kept_period` (G1); `The_outgoing_link_survives_a_second_shuffle_for_the_whole_grace_period_and_is_404_once_neither_period_selects_it`, `With_two_backgrounds_A_then_B_then_A_keeps_As_link_valid_throughout` (G2 run 2); W1 R8 | G1, G2 run 2, W1 |
| Shuffle before the start applies from the first period | `A_shuffle_before_the_rotation_starts_re_seeds_the_first_order_and_applies_from_the_first_period` | G2 run 2 |
| D-9 exception documented | `The_saved_fixed_background_cannot_be_inactivated_in_any_mode_while_a_list_only_image_can_and_drops_out_at_once` (line 167: the current background changed at once) | G2 run 2 |
| Other saves keep the seed | Follow-up `LoginThemeRotationApiTests.A_save_that_is_not_shuffle_again_keeps_every_stored_seed`: footer notice, fixed background and entry display-mode saves leave every epoch's count, start date and seed unchanged (seeds compared as booleans, never printed) | G4 |
| **R02: a fixed-only switch before the start re-points the first order** (review R01 blocker) | `LoginThemeRotationFixedSwitchTests`: with A and B in the rotation, A saved as fixed, then only the fixed background switched to B (no scheduling field sent): B shows one tick before the start boundary and A at it; the single stored order starts on the same date with predecessor B; seed (compared as bytes, never printed), list and start date unchanged. Cases: Daily, Weekly (Monday start), and Daily with a list entry (added image) made unavailable after the Random save | **G5 53/53** |

## AC-5 Sequential order, fallback repeats and restart stability: met
| Sub-item | Assertion | Run |
|---|---|---|
| Sequential over usable entries; revision 2 counter-example | `Sequential_skips_unusable_entries_so_the_revision_2_counter_example_alternates` | G1 |
| Fallback no-repeat, both orders and schedules, usable set held steady | `With_unusable_entries_held_steady_no_two_consecutive_periods_repeat` (4 cases) | G1 |
| Empty / no usable entry → `teal-doodle` Tile; logged with its reason | `An_empty_list_or_no_usable_entry_gives_the_teal_tile_default`; `rotation_entry_unusable` log asserted in the protection test | G1, G2 run 2 |
| Restarted (second) host on the same database gives the same theme | `A_restarted_host_gives_the_same_theme_for_every_instant_tested`; W1 R4 | G2 run 2, W1 |
| Browser | W1 R5 (A then B), R6 (drop-out), R7 (three steady boundaries, no repeat) | W1 |

## AC-6 Validation and concurrency: non-blocking limitation (review R01)
| Sub-item | Assertion | Run |
|---|---|---|
| Every 3.8 rule refused with its code, nothing written; client seed refused | `Every_validation_rule_is_refused_with_its_code_and_nothing_is_written` (incl. `seed_not_accepted`) | G2 run 2 |
| Stale `RowVersion` 409; two concurrent saves, one winner | `A_stale_row_version_is_409_and_of_two_concurrent_saves_one_wins` | G2 run 2 |
| Save racing an inactivation decided under the catalog lock | `LoginThemeRotationRaceTests` (4 tests, both orders and released together; consistent read) | G2 run 2 |
| **`rotation_tile_not_allowed`** | **Not exercised.** Every bundled background in the current catalog allows Tile (`LoginBackgroundCatalog.cs` lines 16-20), so no request can reach this refusal (`LoginThemeRotationWriter.cs` line 86); no test covers it. Accepted by review R01 as a non-blocking limitation | — |

## AC-7 Public surface and the shared resolver: met
| Sub-item | Assertion | Run |
|---|---|---|
| Image route = previous period's public read, incl. day 1 (fixed) and Manual; only current and previous served, else 404 | `The_image_route_serves_exactly_the_current_and_previous_periods_images_including_the_fixed_background_on_the_first_day` | G2 run 2 |
| No request attribute influences the result; `no-store` | `No_request_attribute_influences_the_public_result` (asserts `no-store`) | G2 run 2 |
| Anonymous | W1 reads and links with fresh, signed-out request contexts | W1 |
| `no-store` on both routes, rate-limited | Follow-up `LoginThemeRotationGraceApiTests.Both_public_routes_are_no_store_and_rate_limited`: read 200, served image 200 and an image 404 all `no-store` (the image route moved from immutable caching to `no-store`, set before the lookup); on a fresh host per route, 120 x 200 then 429 | G4 |

## AC-8 Protection, authorization, audit, migration: met
| Sub-item | Assertion | Run |
|---|---|---|
| Fixed background protected in Manual, before and after the start; list-only image can be inactivated | `The_saved_fixed_background_cannot_be_inactivated_in_any_mode_while_a_list_only_image_can_and_drops_out_at_once`; W1 R6, R9 | G2 run 2, W1 |
| 403 without the permission, 401 without sign-in, nothing written | `Without_the_permission_403_without_sign_in_401_and_nothing_is_written` | G2 run 2 |
| Audit; seed never in an audit row, log line or read; no-op save writes no audit | `The_seed_is_never_in_an_audit_row_a_log_line_or_either_read_and_a_no_op_save_writes_no_audit` | G2 run 2 |
| `Up` keeps the manual selection; `Down` and re-`Up` succeed; constraints | `LoginThemeRotationMigrationTests` (3 tests) | G2 run 2 |
| Restore check with a rotation configured | `LoginBackgroundBackupRestoreTests.A_configured_rotation_naming_an_inactive_image_passes_the_restore_check_and_is_restored` | G2 run 2 |
| Migration inventory | `RealMigrationInventoryTests` (count 48) | G3 (passed) |
| Both tables in the export catalog | Follow-up `ExportDomainCatalogTests.The_sign_in_theme_rotation_tables_are_named_in_the_catalog_exactly_once` (both tables: a model table, named exactly once) passed in G4. Earlier indirect evidence, kept for the record: `ExportDomainCatalogTests.Every_table_of_the_model_is_named_in_the_catalog_exactly_once` FAILED in G3 (U-107, pre-existing); its output lists only `MfaRecoveryHandoffs` and `UserPreferences` as missing, so `LoginThemeRotationEntries` and `LoginThemeRotationEpochs` are named. The catalog source lists both (`ExportDomainCatalog.cs` line 60). | G3, G4 |

## AC-9 UI and real-backend proof: met
| Sub-item | Assertion | Run |
|---|---|---|
| Editor, fixed-background picker and preview: component tests | `SignInScreenTab.schedule.test.tsx` (7), `themeScheduleDraft.test.ts`, existing `SignInScreenTab.test.tsx` | V2 18/18 |
| Mocked browser: keyboard, dark theme, axe | `e2e/login-theme-schedule.spec.ts` (keyboard navigation with the date field filled programmatically; axe light and dark; 375 px) | P4 16/16 |
| Sign-in page's existing tests stay green | `e2e/login-presentation.spec.ts` 12/12 in P4; follow-up V3: `LoginPage.test.tsx`, `login/LoginLayout.test.tsx`, `login/loginLogo.test.ts`, `styles/loginContrast.test.ts` 34/34 | P4, V3 |
| Real-backend walkthrough, all ten steps | W1 R1-R10 (R0 fixture) | W1 11/11 |
| Restarted backend | R4 is a fresh backend process using the same database and storage (the runner's host is not restarted), the form AC-5 names ("a second host on the same database"). W1 ran on `44cac03`, before the cache-header change | W1 |

## Proposed tally
**8 of 9 fully met (AC-1, AC-2, AC-3, AC-4, AC-5, AC-7, AC-8, AC-9).** AC-4, the blocker of review R01 (`.alveara/reviews/ALV-N029/R01.md`), is fixed in `fdef31f` and proven by G5 53/53 (Daily, Weekly and unavailable-entry cases). AC-6 is carried forward as the reviewer's non-blocking evidence limitation: `rotation_tile_not_allowed` is unreachable with the current catalog and untested. R01 proposed 8/9 and the R01 review recorded 7/9 fully met; both stay as history. G3 stays 33/35, exit 1; U-105, U-106 and U-107 stay OPEN as ALV-N028 preflight items.
