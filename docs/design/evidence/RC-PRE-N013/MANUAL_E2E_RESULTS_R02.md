Written for: the independent reviewer and the owner. This record supersedes MANUAL_E2E_RESULTS_R01.md, which is kept unchanged.

# RC-PRE-N013 manual E2E run: results (R02)

Session: CC-20261219-usk5. Recorded: 2026-12-27.

## What R02 corrects in R01

1. **Source of the outcomes.** R01 read as if each case had been recorded as it ran. It wasn't. The owner ran the cases, sent exceptions and observations by case number while testing, and then confirmed the run. No run-sheet checkbox was ticked. This record is built from those case notes and that confirmation.
2. **Overall result.** It is now **Owner-reported PASS with documented exceptions**, not a plain PASS.
3. **Finding IDs.** R01 gave the two tooth-numbering findings IDs that already belonged to earlier findings. They now have new IDs; see "Finding IDs".
4. **N42-3.2.** It is now recorded as a planned fresh-install exception, with the automated evidence that covers its behaviour.
5. **Ledger obligations.** The five manual ledger obligations are summarized with the evidence actually available, and the open parts are named.

## What was run

- **Candidate:** R05 = `bd413ad54dc17ff3fe9a3fbad1d36f0bbc7f9feb` (local branch `rc/pre-n013-freeze-r05`). Nothing in the candidate was changed by this run or by this record.
- **Build served:** the product API served the verified client build. Its identity, `108b01293149e19c`, is the one recorded by the R04 official Window 1 run (`20261221-225159-w1-fdc1f361`), which R05 carries forward. Every API restart during the run was followed by the client serving check. Each check passed with 11 of 11 files matching.
- **Instructions used:** the owner's R05 run sheet (163 approved case IDs plus a checkpoint step; review history in run-sheet review notes R01 to R03). A copy of the sheet is archived with the private evidence. It is the set of instructions that was followed. It is not a record of results: its boxes are unticked, and its few written notes were added by the agent at the owner's request.
- **Environment:** a throwaway owner-walkthrough installation (`AlveraWalk_owner_<id>`) on the local SQL Server Express, with synthetic data only. The development database was not touched.
- **Dates:** run day 12/23/2026, continuing to 12/27/2026. Practice time zone America/Chicago.
- **Who did what:** the owner tested by hand in Edge InPrivate. The agent did only the server-side steps the sheet assigns to it: the checkpoint, API stops and starts, the stored-file rename for Case 8.11, the restore, and teardown.

## Overall result: Owner-reported PASS with documented exceptions

The owner reported that the cases they ran passed, subject to the exceptions and observations below. There is no independent per-case verification. This record gives no pass count. The agent can confirm only its own server-side steps (see "What the agent verified").

| Case | Outcome | Source and note |
|---|---|---|
| 3.14 | Owner-reported PASS; open finding | The owner reported PASS. Observed: Carla Chen's cancelled appointment showed on the Calendar but not on the Schedule list. Whether that is by design is undecided: **U-153**, open. |
| 8.01 | Owner-reported PASS, run as dentist | The office manager sees only the non-clinical document categories by default. The owner confirmed that is intended. Granting and removing the clinical-document permission for the manager both worked. The sheet named the wrong account. |
| 8.06 | Owner-reported PASS, run as owner | Editing document details needs the document-management permission. Neither the dentist nor the office manager holds it. The sheet named the wrong account. |
| 9.06 | Owner-reported PASS | The lab case was recorded with FDI tooth 16, because the field refused the Universal 3 the sheet asked for. Findings **U-154** and **U-155**. |
| 10.01 | Owner-reported PASS | The sheet describes "a bell at the top". The control is **Notifications**, with an unread count, at the bottom of the left menu. The sheet's wording was wrong, not the product. |
| N38-3.7 | Owner-reported PASS | Step 4 was repeated after the agent fixed its own faulty API restart (see "Deviations"). |
| 8.11 | Owner-reported PASS | The agent hid one stored file (the referral letter) and later restored it. See "What the agent verified". |
| 13.05 | Owner-reported PASS | The agent stopped and started the API on the owner's request. |
| Checkpoint, then 13.06 | Agent verified the backup and the restore; owner-reported PASS for the screen checks | See "What the agent verified". |
| **N42-3.2** | **BLOCKED: not executed manually; planned fresh-install exception** | See "N42-3.2". |

Every other case: owner-reported PASS, from the owner's overall confirmation.

## N42-3.2: planned exception for the fresh-install launch

- **What it checks:** how R05 shows an older quick-entry prescription ("Saved before instructions, quantity and refills were recorded. Amend it to add them; it cannot be printed until then."), and that the prescription can be amended.
- **Why it wasn't run by hand:**
  - No deployed practice is upgrading from the quick-entry workflow.
  - The launch dataset will contain no imported legacy prescriptions.
  - The run had no such record, and creating a fixture for it was not authorized. No fixture was created.
- **Automated evidence on R05**, both run with a synthetic legacy record:
  - The `prescription-workflow` walkthrough (W47), test "A PRESCRIPTION SAVED BEFORE THE WORKFLOW says so, cannot be printed, and is amended by filling in the rest". It saves through the legacy API, checks the wording, checks that no Print button is shown and that the server refuses a copy (`print_incomplete`), then amends into a draft that can't be finalized until it is complete.
  - The `prescriptions` walkthrough (W48), legacy-API test. It checks the same wording, that no PDF is offered, and that Amend is offered.
- **Standing of that evidence:**
  - Both steps ran on R05 in the diagnostic run `20261222-121452-diag-w2-e9c6096b`. The resume evidence manifest (RESUME_R05_R02.md, verified evidence for review) carries them as diagnostic reuse.
  - That makes them evidence for review, not an official window result. The official R05 Window 2 verdict stays **FAIL at W41**, unchanged.
- **Status:** N42-3.2 stays in the approved inventory and stays visible for the owner's release-transition decision. The other N42-3 cases (3.1 and 3.3 to 3.9) and 6.08b are owner-reported PASS.

## Ledger: the five manual obligations

From the "Pre-release stories after ALV-N028" section of `.alveara/PROGRAM_REGRESSION_LEDGER.md`. This record doesn't change the ledger: each row still reads "wording recorded here; not executed".

| Obligation | Cases in the run sheet | Evidence available | Open |
|---|---|---|---|
| N38-3 (treatment-plan tabs) | N38-3.1 to N38-3.7 | Owner-reported PASS. N38-3.7 step 4 was repeated after the restart fix. | No independent per-case record. |
| N42-3 (prescriptions) | N42-3.1 to N42-3.9, plus 6.08b | Owner-reported PASS, except N42-3.2. | **N42-3.2 not executed manually** (planned exception; automated W47/W48 evidence is diagnostic, not official). |
| N37-3 (Safety tabs) | N37-3.1 to N37-3.7 | Owner-reported PASS. | No independent per-case record. |
| N39-3 (Details and side menu, including real 200 % zoom) | N39-3.1 to N39-3.5 | Owner-reported PASS. | No independent per-case record. |
| N39-6 (workspace tabs and counts, including real 200 % zoom) | N39-6.1 to N39-6.5 | Owner-reported PASS. | The ledger calls item (4), a multi-digit count on one line, unit-covered only; the manual N39-6.4 result is owner-reported. No independent per-case record. |

## What the agent verified

These steps were done and checked by the agent; their outputs are in the private evidence.

- **Checkpoint after Case 3.14:** copy-only backup with checksum; `RESTORE VERIFYONLY` valid.
- **Case 8.11:** one stored file renamed, then restored to its original name; the storage listing was checked after each step.
- **Case 13.06:** checkpoint re-verified valid, then restored with `WITH REPLACE, CHECKSUM`. Database online and multi-user afterwards, with 0 documents. The stored files stayed on disk.
- **Serving check after every API restart:** 11 of 11 files matched build `108b01293149e19c` each time.
- **Teardown:**
  - Database dropped and confirmed gone; session folder deleted and confirmed gone.
  - Ports 5072 and 5173 free; no candidate processes left.
  - Residue `33 0 0`, equal to the baseline of 33 pre-existing test databases.
  - Exit code 2. That only means the residue differs from the script's built-in default of "1 0 0"; the teardown is clean.

## Deviations

- **API restart without the client build setting.** The agent's first restart, for Case N38-3.7, left out the setting that points the API at the client build, so pages returned 404 until the agent restarted it with the setting. The owner repeated step 4 afterwards. Every later restart included the setting and passed the serving check.
- **API restarts outside the launcher.** The agent restarted the API through the session's own supervisor script. The session record kept naming the first API process. At teardown the agent therefore stopped the running API and its supervisor first, then ran the standard stop script.
- **Teardown run by the agent**, at the owner's request. The sheet had expected the owner to run the stop command.
- **Accounts different from the sheet** in Cases 8.01 and 8.06, as recorded above.

## Finding IDs

`docs/stabilization/UNASSIGNED_FINDINGS.md` was reconciled with the candidate worktrees' registers and the earlier review records.

- **U-149 is the follow-up default-assignee race carried in R04.** U-150 is the W41 accessibility timing margin. Their rows were restored to the main register exactly as the R05 resume worktree holds them, with history and status preserved.
- **The two tooth-numbering findings were renumbered:**

  | Finding | R01 ID | New ID |
  |---|---|---|
  | Lab-case Tooth field ignores the numbering system in use | U-149 | **U-154** |
  | No tooth-numbering setting | U-150 | **U-155** |

  U-155's cross-reference now points to U-154.
- **U-151 to U-153 kept their IDs.** None of them appears in any candidate worktree, the private evidence or the earlier records.
- **Uniqueness check:** the register has 155 rows and 155 unique IDs; each of U-149 to U-155 resolves to one finding.
- **R01 left as it is:** R01 still names the old IDs and is kept unchanged as the original record. This table is the mapping.

## Run sheet corrections owed

These are errors in the sheet, not in the product:

- 8.01 should use a clinical account. 8.06 should use an account with the document-management permission.
- 9.06 should give tooth FDI `16`. This is already corrected in the owner's working copy.
- 10.01's control is Notifications, at the bottom of the left menu.
- 3.14's expectation depends on the U-153 decision.

## Remaining evidence gaps

- The outcomes rest on the owner's report. There are no ticked boxes, no per-case screenshots and no independent per-case verification.
- N42-3.2 has no manual execution. Its automated coverage is diagnostic evidence, not an official window result.
- The ledger's five manual rows still read "not executed". Updating them is not part of this record.
- Release-transition clearance is not recorded here, and ALV-N013 has not started.

## Evidence

Kept in the owner's private evidence store, outside the repository, under the run date, before teardown. Source and copy match: 17 files, 44,543,186 bytes. The copy contains:

- the checkpoint backup and a verified final-state backup;
- the stored document and import files;
- the app's backup set and its notification files;
- the API supervisor log and the session record;
- the archived run sheet.

The session's data-protection keys were left out on purpose. No password, setup token or session cookie appears in this record.
