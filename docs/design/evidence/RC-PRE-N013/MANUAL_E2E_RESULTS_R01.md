Written for: the independent reviewer and the owner, recording the outcome of the RC-PRE-N013 R05 manual end-to-end run.

# RC-PRE-N013 manual E2E run: results (R01)

Session: CC-20261219-usk5. Recorded: 2026-12-27.

## What was run

- **Candidate:** the R05 build, served by the product API from the verified client build (identity 108b01293149e19c). Every restart during the run was followed by the client serving check, which passed each time with 11 of 11 files matching.
- **Run sheet:** the owner's R05 run sheet: 163 approved case IDs plus the checkpoint step. Its review history is in review notes R01 to R03.
- **Environment:** a throwaway owner-walkthrough installation (database `AlveraWalk_owner_<id>`), synthetic data only, on the local SQL Server Express. The development database was not touched.
- **Dates:** run day Wednesday 12/23/2026, continuation days to 12/27/2026. Practice time zone America/Chicago.
- **Tester:** the owner, by hand in Edge InPrivate. The agent did only the server-side steps the sheet assigns to it: checkpoint, API stop and start, the stored-file rename for Case 8.11, the restore, and teardown.

## Result

**PASS.** The owner reports that every case they ran passed. The owner decided that the cases below count as PASS.

| Case | Outcome | Note |
|---|---|---|
| Checkpoint (after 3.14) | PASS | Copy-only, checksummed backup; RESTORE VERIFYONLY valid. |
| 3.14 | PASS (owner) | The cancelled appointment showed on the Calendar but not on the Schedule list. Logged as U-153 for a by-design decision. |
| 8.01 | PASS (owner) | Run as the dentist account. The office manager sees only non-clinical document categories by default, which the owner confirmed is intended. Granting and removing the clinical-document permission for the manager both worked. The sheet named the wrong account. |
| 8.06 | PASS (owner) | Run as the owner account. Editing document details needs the document-management permission, which the dentist account doesn't hold. The sheet named the wrong account. |
| 8.11 | PASS | One stored file was renamed (the referral letter). The app reported it Missing and didn't serve it. After the file was put back, the check found every file intact. |
| 9.06 | PASS (owner) | The lab case was recorded with FDI tooth 16; the sheet had asked for Universal 3. Logged as U-149. |
| 13.05 | PASS | Connection-lost banner shown while the API was down; typed text kept; banner cleared by itself after restart. |
| 13.06 | PASS | Database restored from the checkpoint. Stored document files stayed on disk, as expected. |
| N42-3.2 | BLOCKED (planned) | No legacy prescription record exists; this was decided before the run (review note R03, fixture decision). |

## Findings raised from the run

Recorded in `docs/stabilization/UNASSIGNED_FINDINGS.md`. All are open and unassigned. None of them blocked a case.

- **U-149:** the lab-case Tooth field takes and shows the raw FDI number instead of the numbering system in use.
- **U-150:** there is no tooth-numbering setting. The gap was first recorded when STORY-006 and ALV-006-C01 were built, and no story has ever owned it.
- **U-151:** the password-reset code appears only in a short-lived toast; the sign-in page has no link to the reset page; and the reset page asks for the internal User ID.
- **U-152:** the menu has no voluntary "change my password" entry.
- **U-153:** the cancelled appointment is missing from the Schedule list but shown on the Calendar.

## Run sheet corrections owed

These are errors in the sheet, not in the product:

- Case 8.01 should use a clinical account. Case 8.06 should use an account holding the document-management permission.
- Case 9.06 should give the tooth as FDI `16`. This is already corrected in the owner's copy.
- Case 10.01 describes a "bell at the top". The control is **Notifications**, with an unread count, near the bottom of the left menu.
- Case 3.14's expectation depends on the U-153 decision.

## Deviations during the run

- **API restart without the client build setting.** The first agent restart for Case N38-3.7 left out the setting that points the API at the client build, so pages returned 404 until the agent restarted the API with the setting. The owner repeated N38-3.7 step 4 after the fix. Every later restart included the setting and passed the serving check.
- **API restarts outside the launcher.** The agent restarted the API five times, each through the same supervisor script and session. The session record still named the first API process. At teardown the agent therefore stopped the running API and its supervisor first, then ran the standard stop script.
- **Teardown run by the agent.** The owner asked the agent to shut the run down. The sheet had expected the owner to run the stop command.

## Teardown

- Database dropped and confirmed gone. Session folder deleted and confirmed gone.
- Ports 5072 and 5173 free; no candidate processes left running.
- Residue `33 0 0`, equal to the recorded baseline of 33 pre-existing test databases.
- The stop script exited with code 2. As the sheet explains, this only means the residue differs from the script's built-in default of "1 0 0". The teardown is clean.

## Evidence

Kept in the owner's private evidence store, outside the repository, under the run date, before teardown. Source and copy match: 17 files, 44,543,186 bytes. The copy contains:

- the checkpoint backup and a verified final-state backup;
- the stored document and import files;
- the app's backup set and its notification files;
- the API supervisor log and the session record;
- the owner's filled-in run sheet.

The session's data-protection keys were left out on purpose. No password, setup token or session cookie appears in this note.
