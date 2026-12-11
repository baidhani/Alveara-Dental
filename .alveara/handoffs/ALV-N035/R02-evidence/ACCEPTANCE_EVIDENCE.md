# ALV-N035 R02: acceptance evidence

Proposed **9/9**. Rows 1, 2, 6, 7, 8, 9: unchanged from `R01-evidence/ACCEPTANCE_EVIDENCE.md` (review R01: supported).

| AC | Status | Evidence |
|---|---|---|
| 3. Migration without loss; legacy profile keeps working; completion keeps the name | passed | R01: `StaffProfileMigrationTests`, legacy-routes test, W2a SP-3. R02 FU-1: legacy profile (`profileComplete: false`) offered by id in the provider picker (`FU-1-provider-picker-legacy.png`), provider created, appointment booked on the Schedule page (`FU-1-booked.png`), after reload listed by `/api/appointments` with `providerName` = legacy name and opened in the calendar details dialog (`FU-1-calendar-reloaded.png`); still incomplete afterwards |
| 4. Duplicate names; username/replay unchanged; distinct labels; selection by id | passed | R01: API duplicate test, W1a W5, W2a SP-6. R02: `staffNameLabels.test.ts` 4-char collision -> 8 chars, 8-char collision -> whole id, unique tails kept (R2-a; negative control R2-b fails both on the R01 helper); `TransferPracticeOwnerDialog.test.tsx` second same-name candidate chosen by label, `newOwnerStaffProfileId` = its staff id, success message uses its label |
| 5. Photo upload/replace/remove, refusals, failed replacement keeps current; shown in My profile | passed | R01: `StaffPhotoTests`, `StaffPhotoAction` tests, W2a SP-5. R02 FU-2: own photo request 200 `image/*`, image visible with `naturalWidth > 0` (`FU-2-my-profile-photo.png`); admin route 403 for the same Hygienist |
