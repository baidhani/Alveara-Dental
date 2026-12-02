# ALV-N027 slice 5, Part E: external-case history names its changed fields; remake dates rechecked; session lifetime recorded - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Items:** N27-S5-14 (Q-5br), N27-S5-15 (Q-5bt), N27-S5-16 (Q-5bu)
- **Owner direction:** Part E proposal approved (Go, the 20–26 minute verification, audit `Details` unchanged); sequenced after D2, which was approved and pushed (0fc630a).
- **Base:** 0fc630a
- **Also in this commit:** the owner's U-085 ruling (no permanent traces or API logs in the shared walkthrough; capture only on recurrence), added to the U-085 row and `docs/design/ALV-N027_S5_U085_RUNS.md`.

## 1. Changes

**Q-5br** (owner ruling: a fixed field-name allowlist, never values):
- **`ExternalCaseChangedFields`** (new, pure) names the fields whose stored value changed, in a fixed order:
  - **Referral:** `referred to`, `reason`, `due date`, `visit`, `notes`
  - **Lab case:** `laboratory`, `what is made`, `due date`, `tooth`, `treatment plan item`, `material`, `shade`, `notes`
- **History note:** `ExternalCaseService.UpdateReferralAsync` and `UpdateLabAsync` write "Changed: <names>." into the `Edited` event's existing `Note`, which the event's shape constraint already allows.
  - The party is compared using the value captured **before** `ChangePartyAsync` replaces it.
- **Unchanged:** the audit text ("Referral changed." / "Lab case changed."), the no-change refusal, row versions and the response shape.
- **Client:** no code change. The case history already shows an event's note after the label: "Edited by … — Changed: due date, shade.". An older `Edited` event without a note still reads "Edited".

**Q-5bt:** no change. The code already does it (`ExternalCaseService.Status.cs`: going out again sets `SentOn` to the new date and clears `ReceivedOn`). It is now rechecked on screen after a reload (§2).

**Q-5bu:** no change. The session lifetime is fixed by design (`SlidingExpiration = false`), and a sliding session is a security-posture decision outside this story. Recorded in the survey.

## 2. Tests

**Backend:** `ExternalCaseChangedFieldsTests` (new, 16; 17 after the §4 repair):
- each lab field (8) and each referral field (5) named alone when only it changed (pure helper tests, no database; see §4 for the real-database coverage)
- several fields in the fixed order; an unchanged save names nothing; the longest note fits the note column
- **Service, real SQL Server:**
  - a lab edit of due date, shade and notes, then of the tooth, gives exactly "Changed: due date, shade, notes." and "Changed: tooth."
  - the planted values "SECRET-SHADE-Q9" and "SECRET-NOTE-Q9" reach no event or audit row
  - the audit text is still "Lab case changed." (two rows)
  - a referral edit of party, reason and notes gives "Changed: referred to, reason, notes."
  - an older `Edited` event without a note stays exactly as it was

**Client:** `ExternalCaseScreens.test.tsx` (new test): the history row reads "Edited by hana … — Changed: due date, shade.", and an older edit reads "Edited by hana …" with no field names.

**Walkthrough:** the "SLICE 5 PART E" scenario in `external-cases-real-backend.spec.ts`. It uses a disposable test patient.
- **Hard before and after:**
  - the edit saves, and no value reaches the history (API or screen)
  - Q-5bt: a lab case goes out ten days ago, comes back three days ago, then goes out again for a remake. After a reload, "Went out" shows the remake's date (not the first) and "Came back" reads "Not set".
- **Soft before, hard after:** the history note "Changed: shade, notes." in the API and on screen.

**Negative controls** (planted, run, restored byte-identically; sha256 checked):

| Planted defect | Result |
|---|---|
| A value (the shade) is written instead of the field names | field tests 15/16: the no-value service test fails |
| An unchanged field (material) is also named | 7/16 fail: the fixed-order test and every single-field lab case |
| The history stops showing an event's note | client 32/34: both history tests fail |

## 3. Runs (one at a time)

| Run | Tree | Result | Duration |
|---|---|---|---|
| 1. Baseline: `ExternalCaseApiTests`, `ExternalCaseServiceTests`, `ExternalCaseSchemaTests`, `ExternalCaseRulesTests`, `ExternalCaseControllerPermissionTests` | before | 14, 25, 15, 39, 2 = 95/95 | 334 s |
| 2. `external-cases` walkthrough with the Part E scenario | before | 9 existing passed; Part E failed only its 2 soft Q-5br checks; every hard check passed, including Q-5bt | 78 s |
| 3. `ExternalCaseChangedFieldsTests` | after | 16/16 | 83 s |
| 3. Run 1's five classes | after | 95/95 | 288 s |
| 4. Client external-case tests + presentation guard | after | 42/42 | ~10 s |
| 5. `external-cases` walkthrough | after | 10/10 | 65 s |
| 5. `external-cases` walkthrough with every check hard | after | 10/10 | 69 s |
| 6. Full client unit run | after | **2690/2692**: the 2 failures are U-054 (`MfaEnrollmentRequired.test.tsx`). Not a green suite. | 211 s |
| 7. Build | after | ok | 12 s |
| 7. Mocked Playwright | after | 191 passed (the skipped count was not captured by this run's output filter) | 26 s |
| Negative controls | planted | all three caught; files restored (sha256 equal); test build redone from the restored source | 85, 81, 4 s |
| Residue | | AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0 | |

**Total:** about 22 minutes, inside the approved 20–26.

**Not in Part E:** no schema change, no migration, no permission change, no audit-text change. No ledger row.

## 4. Repair after the owner's review (2026-12-02)

**The defect (owner finding):** both update methods made the "no change" decision after `ChangePartyAsync` had already replaced `c.PartyId`. An edit that changed only the referral provider or the laboratory was therefore refused with `no_change` (409).
- The defect was older than Part E: the no-change check already ran after the party change.
- §2's real-database tests missed it because each edit changed the party together with another field. A party-only edit was never sent.
- **Coverage gap (found at this point):** the real-database tests did not yet exercise every field on its own, as the approved plan required. On the owner's direction, §5 closes it.

**Repair:** in `UpdateReferralAsync` and `UpdateLabAsync`:
- `partyChanged = partyId != previousParty` is computed before `ChangePartyAsync`.
- The party change and the no-change decision both use `partyChanged`, not the already-changed entity.

**Test:** `A_party_only_edit_is_accepted_for_both_kinds_and_names_only_the_party_field_without_any_party_value` (real SQL Server). A party-only edit of a lab case and of a referral:
- each succeeds, and the stored party is the new one
- the notes are exactly "Changed: laboratory." and "Changed: referred to."
- neither party's name or id (either format), old or new, appears in any event note or audit row
- one audit row each, with the unchanged texts "Lab case changed." and "Referral changed."

**Negative control:** the old check (`partyId == c.PartyId && …`) was put back in both methods (2 places). Field tests 16/17: only the new test failed. The file was restored byte-identically (sha256 `bc845ca9…0170` before and after), and the test build was redone from the restored source.

| Run (one at a time) | Result | Duration |
|---|---|---|
| `ExternalCaseChangedFieldsTests` (repaired) | 17/17 | 104 s (with build) |
| Negative control (old check planted) | 16/17, the new test failed | 94 s |
| `ExternalCaseChangedFieldsTests` (restored, fresh build) | 17/17 | 81 s |
| `ExternalCaseApiTests`, `ExternalCaseServiceTests`, `ExternalCaseSchemaTests`, `ExternalCaseRulesTests`, `ExternalCaseControllerPermissionTests` | 14, 25, 15, 39, 2 = 95/95 | 89, 120, 90, 4, 33 s |
| Residue | AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0 | |

One run is not counted above: my first negative-control attempt planted nothing, because PowerShell could not resolve the bracketed path. It ran the unchanged code (17/17, 87 s) and was redone with Python.

**Not rerun:** client tests and walkthrough. The repair is backend-only, and the screen, API shape and messages are unchanged.

## 5. One edit per field through the service and database (owner direction, 2026-12-02)

**Two new sequential real-database tests** in `ExternalCaseChangedFieldsTests`, test-only (no product change):
- **Lab case:** what is made, due date, treatment plan item, material, shade, notes, one edit each.
- **Referral:** reason, due date, visit, notes, one edit each.

**For each edit:**
- **Stored row:** a snapshot of every stored field, before and after. Exactly the intended field changes.
- **History:** the newest `Edited` note is exactly "Changed: <that field>.", and the whole sequence of notes is in order.
- **Audit:** one change row per edit, each with the unchanged wording "Lab case changed." / "Referral changed.".
- **No value:** none of the following appears in any event note or audit row (details and reason):
  - the submitted text (distinctive `Q9…` markers)
  - the due date (ISO and short form)
  - the plan item's or visit's id (both formats)
  - the party's name or id

**Fixtures:**
- **Treatment plan item:** the item is on tooth 36, the case's own tooth, and the request repeats tooth "36". The service fills the tooth from the plan item only when the request has no tooth, so the tooth does not change. No second field is derived, so only "treatment plan item" is named.
- **Visit:** Ann's own encounter from the test base. Choosing it changes nothing else.
- Earlier steps' values stay in later requests, so each step changes exactly one field.

**Coverage now on the real database, each field alone:**
- **Lab:** laboratory (§4), what is made, due date, tooth (§2), treatment plan item, material, shade, notes.
- **Referral:** referred to (§4), reason, due date, visit, notes.

**Negative control:** the lab update was changed to stop saving the material (`c.Material = material;` removed, 1 place).
- Result: 18/19, and only the new lab test failed. The note named "material", but the stored material did not change.
- The file was restored byte-identically (sha256 `bc845ca9…0170`), and the test build was redone from the restored source.

| Run (one at a time) | Result | Duration |
|---|---|---|
| `ExternalCaseChangedFieldsTests` (expanded) | 19/19 | 127 s (with build) |
| Negative control (material not saved) | 18/19, only the new lab test failed | 104 s |
| `ExternalCaseChangedFieldsTests` (restored) | 19/19 | 105 s |
| Residue | AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0 | |

**Not rerun:** client tests and walkthrough (owner: unnecessary for this test-only addition). The five other external-case classes are unaffected by a test-only change; their last run on this product code was §4 (95/95).
