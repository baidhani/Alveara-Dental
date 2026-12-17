# ALV-N028 G9: stage 2, and stages 0-4 proven in numeric order

Session CC-20261123-q4vn, 2026-12-12. Brief: G9-BRIEF-R02. Owner Go of 2026-12-12: "Continue G9 with stage 2, then prove stages 0-4 in order."

## Result
Development run 14, `c2da35d9`, ran `-OnlyStage 0,1,2,3,4`:
- **Result:** PARTIAL; PASS 81, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0; exit 0; 7.6 minutes.
- **Order:** every manifest step of stages 0 to 4 executed in manifest order, from S00.0010 to S04.0080, with none missing, extra or out of order.
- **Status:** a 0-4 prefix in numeric order, but still a PARTIAL development diagnostic, because stages 5 to 14 are not built. Partial runs never qualify.

The blocking exceptions remain OPEN until the full qualifying diagnostic run passes (owner, 2026-12-12).

## What was built
### `stage-02.spec.ts`: registration, S02.0010 to S02.0110 (R05 2.02 to 2.13)
All steps run as frontdesk1.
- **2.02:** Alice, registered in S01.0070, opens with her registration fields, in the API and on her page.
- **2.03:** the identical person is refused: 409 `duplicate_patient`, naming Alice's id.
- **2.04:** Alicia (same birth date and address) gives 409 `possible_duplicate`, with candidates that include Alice.
  - Acknowledged without a reason: 400 `override_reason_required`, and nothing is registered.
  - With a reason: 201.
- **2.05:** phone "5550" gives 400 with a field error on `phone` only.
- **2.06:** a future birth date and "31/02/1990" each give a field error on `dateOfBirth` only.
- **2.07:** "Zoë O'Neil" round-trips through the API, the search, the list link and the record page.
- **2.08:** Carla and Daniel Diaz are added. Brian, Carla and Daniel each exist exactly once.
- **2.09:** two simultaneous registrations with one key give one 201 and one 200, with the same id and one patient. A double-click on Register patient in the browser also leaves one patient.
- **2.10:** search by last name, name fragment, birth date and phone finds the expected patients. A search with no match shows "No patients found".
- **2.11:** Brian's phone is edited. It reads back after a reload, and a stale edit is refused with 409.
- **2.13:** Carla is set as Daniel's guarantor, and the link shows on both records.

### `stage-02b.spec.ts`: S02.0120 to S02.0230
All steps run as the administrator.
- **11.01:** the file is sent from the Data import screen and the batch is listed.
- **11.02:** the dry-run reports "8 rows: 2 valid, 3 rejected, 2 skipped, 1 waiting for a decision." Nobody is registered.
- **11.03:** a person decides the likely duplicate (Carly, next to Carla Diaz) as a different person. The audit log records the decision.
- **11.04:** the commit gives Committed with 3 accepted, 3 rejected, 2 skipped and 0 unresolved. The three new patients exist once each.
- **11.05:** reconciled, with no problems. The error report lists rows 5 to 7 and repeats no value from the file.
- **11.06:** sending the same file again registers nobody:
  - after the commit, a new batch is created (201);
  - sending it once more while that batch is open returns the same batch (200, `created: false`);
  - its dry-run has 0 valid rows and 0 waiting.
- **11.07:** an empty file and a ragged file are each refused with `import_file_rejected`. The ragged file's problem names row 2 and the column, and repeats no value. No batch is made.
- **11.09:** Alice's data package is created from Export patient data. The test opens the .zip:
  - the manifest names the package format, with a scope of 1 patient whose subject is Alice;
  - every file matches its manifest hash;
  - the data holds her id, surname and birth date, and not Alicia.
- **11.10:** Alice's own patient file, imported again, is refused as already registered ("Nothing was imported."). The refusal links to her record, and nothing is created. The screen says the data package cannot be imported (F-147).
- **11.11:**
  - Dismissing Alice and Alicia as not duplicates without a reason gives 400, and nothing is stored (F-148).
  - The merge is refused without a confirmation (400), then goes through after the preview with the confirmation.
  - Alicia is retired, and her page says she was merged.
  - The merge is undone after its preview, and Alicia is active again.
- **Part G section 2:** each stage-2 person exists exactly once, and the refused ones not at all.
- **Part G section 3:** the guarantor link shows on both records. Brian's phone history entry carries frontdesk1's account and the old and new values (F-041).

## Differences from R05 (later approved decisions win)
1. **11.03:** the duplicate-queue decision is "register as new" or "skip", with no typed reason (ALV-018-C02). The system records who decided and when.
2. **11.06:** R05 says re-sending "returns the existing batch". The product returns the existing batch only while that batch is still open. After a commit it makes a new batch in which no row is valid (ALV-018-C02). The step proves both, and that nobody is registered twice.
3. **11.10:** the data package cannot be imported anywhere (ALV-N025 F-147, owner: wording only). The round trip uses the single patient file instead.

## Assumptions (logged)
1. **2.02 and 2.08:** these build on stage 1's minimal 2.01 (Alice and Brian already registered), instead of registering those people again.
2. **Import fixture:** the 8 rows are chosen here to give R05's outcomes: valid, already registered, repeated, bad phone, bad date, missing address, and a likely duplicate.
3. **Names:** stage-2 names, phones and addresses differ from those stage 3 looks up by exact full name.

## Development runs
| Run | Result | Cause | Fix |
|---|---|---|---|
| dev13 | 68 pass, 1 fail (11.06), 6 not run | The test read `mapping` from the mapping suggestion. The field is `suggested`, so an empty mapping was sent and correctly refused (400). | Use `suggested` |
| dev14 | 81 pass, 0 fail, exit 0 | - | - |

There was no product change. The new non-blocking ids named in titles (F-036, F-041, F-147, F-148) were added to the register's `noExceptionFindingIds`. A new helper, `chain/zipEntries.ts`, reads the package .zip.
