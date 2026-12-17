# ALV-N028 preflight G5 - U-108 (staff-member create: key reuse with different details)

Session CC-20261123-q4vn, 2026-12-11. Decision OD-3.

## Change
`StaffMemberService.CreateAsync` still looks up the replay by the derived id (actor + Idempotency-Key) first, but now
validates and normalises the input, and when a replay exists compares the request with what the first call stored
(names, job title, every private field, username, role, Practice Owner flag). Same details -> `200 already_created` as
before. Different details -> `409 idempotency_key_reused`; nothing is written. The comparison runs before the
username-taken check, so a reused key never reports a misleading `username_taken`.

## Test
`StaffMemberAndOwnerTests.A_key_reused_for_different_details_is_refused_and_an_identical_retry_still_replays`:
four variants (phone, last name, job title, role) each 409 with no private value in the body; the stored member is
unchanged and there is still one member; the identical retry is `already_created`; the changed phone is in no log entry.

## Results
- StaffMemberAndOwnerTests: 12/12 passed (68 s; wall 86 s).
- Negative control: comparison disabled (`if (false && ...)`) -> the new test fails (Expected Conflict, Actual OK);
  file restored from a copy, `git diff` shows only the intended change, rebuild clean.

## Disclosed behaviour change
A retry with the same key after an administrator legitimately edited the member in between now answers 409 instead of
replaying. Clients mint a fresh key per create (key `staff-member:<username>` in the tests), so this only affects a
retry that races an edit; the 409 is the safe answer (no silent overwrite, no misleading success).

---

## Reopened by the owner (2026-12-11) - two gaps in 787b0d3

The text above is kept as it was. The owner's check of 787b0d3 found:
1. **Concurrent requests:** the duplicate-key recovery path (`catch DbUpdateException when IsDuplicate`) still answered a successful replay without
   comparing the submitted details.
2. **Mutable details:** the comparison was with the profile as it is now, so after a legitimate edit the original request was refused and the edited
   details were accepted as a "replay".

The "disclosed behaviour change" above was a symptom of gap 2 and no longer applies.

### Fix
- New nullable column `StaffProfiles.CreateRequestHash` (`char(64)`, check constraint: lower-case hex or NULL), migration
  `20261212040610_AddStaffCreateRequestHash` (add column + constraint; Down drops both). It is set once, at creation, and never updated.
- `StaffMemberService.CreateRequestHash`: SHA-256 of the normalized request (names, job title, phone, email, date of birth, emergency name, relationship
  and phone, username, role, Practice Owner flag). Each field is length-prefixed and absent is distinct from empty. Only the hash is stored; it is compared, never logged.
- `BoundReplay` is used on **both** replay paths, the pre-check and the duplicate-key recovery path. A stored hash equal to the request's means a replay
  (`already_created`, no password); a different hash means 409 `idempotency_key_reused`, and nothing is written.
- **Legacy rows** (null hash: profiles created before this column) keep the earlier replay answer. There is no original request to compare with, and a
  replay writes nothing and shows no password. Disclosed, not hidden.
- `SameAsStoredAsync` (compare with the current profile) is removed.
- New test hook `TestHook_AfterChecks` (after the replay/username checks, before the transaction) drives the recovery path deterministically.

### Tests (StaffMemberAndOwnerTests, 17/17, 88 s)
- `After_the_profile_is_edited_the_original_request_still_replays_and_the_edited_details_are_refused`
- `A_concurrent_create_with_the_same_key_replays_only_for_the_same_request`: the winner commits inside the hook, and the loser's insert meets the primary
  key. Different details give 409 and the winner's row is kept; identical details give a replay.
- `Parallel_api_creates_with_one_key_and_different_details_make_one_member_and_one_refusal`: real parallel HTTP, 5/5 repeated runs passed.
- `A_legacy_profile_without_a_fingerprint_keeps_the_earlier_replay_answer`
- `The_fingerprint_covers_every_field_and_cannot_be_forged_by_shifting_text_between_fields`
- The original `A_key_reused_for_different_details...` test still passes, unchanged.

### Negative controls (all red, file restored and cmp-identical afterwards)
- NC1: recovery path returns the winner unbound -> concurrent and parallel tests fail.
- NC2: fingerprint ignored -> concurrent, reused-key, parallel and edited tests fail.
- NC3: legacy null hash refused -> legacy test fails.

### Regression (focused)
MigrationTests, MigrationUpgradeTests, StaffProfile*, StaffInactivationNotificationSchemaTests: 42/42 (2 min 13 s).

### Limits
- `CreateLegacyLoginAsync` was not changed. Its replay is already bound to the profile id and to the account derived from the key, and it is not part of U-108.
- The parallel HTTP test accepts `staff_member_conflict` as well as `idempotency_key_reused`. If the loser reaches the username insert before the profile's
  primary key, it meets the username unique index first. Either way exactly one member exists and no success is reported for the different request.

---

## Second owner check (2026-12-11, of 35d8051) - legacy replay and migration coverage

The text above is kept as it was. The owner confirmed that both gaps are closed for new members. One limit remained: a legacy profile (null fingerprint)
still answered `already_created` to any request with that key. The owner asked for an explicit conflict whenever the original request cannot be verified.
The "Legacy rows ... keep the earlier replay answer" bullet and `A_legacy_profile_without_a_fingerprint_keeps_the_earlier_replay_answer` above are
superseded.

### Fix
- `BoundReplay`: a null stored hash now throws `KeyUnverifiable()` = 409 `idempotency_key_unverifiable`, on both the pre-check and the concurrent
  recovery path. Even an identical retry against a legacy row is refused, because there is nothing to verify it against. Nothing is written.
- Test renamed and rewritten: `A_legacy_profile_without_a_fingerprint_is_an_explicit_conflict_and_never_a_success`. The same and a different request
  each get 409; the API answers 409 too; the row is unchanged and no fingerprint is invented.

### Migration coverage (populated database, Up / Down / Up)
`MigrationUpgradeTests.AddStaffCreateRequestHash_upgrades_and_rolls_back_a_populated_database_without_losing_staff_rows`, in the same class and fixture
as the G2 (U-112) populated upgrade test:
- Migrate to the migration before `AddStaffCreateRequestHash` and seed a legacy staff row in that schema.
- Up: the column and the CHECK exist; the legacy row is kept with a NULL fingerprint and its data unchanged.
- The CHECK accepts 64 lower-case hex characters and refuses upper-case or non-hex values.
- Down on a populated database: the column and the CHECK are gone, and both rows are kept.
- Up to latest: no pending migrations; the column and the CHECK are back; the dropped values are not restored (both rows are NULL, so they are
  unverifiable, which means a 409, never a guess).

### Results
- StaffMemberAndOwnerTests + MigrationUpgradeTests: 19/19 (1 min 45 s). MigrationUpgradeTests rerun after the controls: 2/2.
- NC4 (legacy replays again): the legacy test fails. NC5 (migration Down keeps the column): the migration test fails (Assert.Equal). Both files restored;
  `git status` shows no change to the migration.
