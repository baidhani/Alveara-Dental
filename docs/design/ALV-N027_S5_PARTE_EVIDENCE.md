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

**Backend:** `ExternalCaseChangedFieldsTests` (new, 16):
- each lab field (8) and each referral field (5) named alone when only it changed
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
