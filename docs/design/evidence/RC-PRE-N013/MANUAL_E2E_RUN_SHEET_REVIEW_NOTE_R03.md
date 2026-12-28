Written for: the independent reviewer of the RC-PRE-N013 R05 manual E2E run sheet (correction pass R03).

# R05 manual E2E run sheet — reviewer note R03 (correction pass)

Session CC-20261219-usk5. Documentation and read-only source inspection only. No case, fixture, checkpoint, restore, teardown or test was run, and the live session wasn't touched. Notes R01 and R02, and the earlier sheets, are unchanged. The edits are unstaged and uncommitted.

## Verification

The case IDs in the corrected private owner sheet were compared by script with the 163-row mapping in review note R01: **163 IDs, all unique, order identical.** A scan for cross-reference wording ("same screen", "see step", "closest", "PASS (replaced)") found nothing.

## Corrections applied

| # | Area | What changed | Source basis |
|---|---|---|---|
| 1 | 6.04 / 7.01 billing | Kept the R02 wording: completion posts the stored $180 L3000 charge (account entry 1). 7.01 checks that Procedures to bill is empty, then that Account shows one $180 charge and a $180 balance. Downstream: 180 → 130 → 130 (refused) → 180 → 170 → 165. Reports show charges $255, collections net $5 and adjustments −$10. 13.06 captures the actual balance first (165 expected) and expects $0 after the restore. All of this follows from the $180 opening balance. | completion spec; billing payment rules |
| 2 | Dates; 3.09 no-show | No owner-confirmed run date is recorded, so the date block is labelled **PROVISIONAL**: proposed Mon 12/28/2026, continuation Tue 12/29/2026, America/Chicago. Every fixed date was checked against both days. The no-show now uses a run-day slot: Zoë O'Neil, Emergency 30 min, Dana Dentist, Operatory 2, today 4:00 PM, booked before 3:55 PM. An immediate **Mark no-show** must be refused. A timed check after 4:00 PM marks the no-show. If no slot is feasible, the no-show part is BLOCKED, and the result is recorded on two lines with a partial-result note. Cancel-and-reuse is unchanged. The old 01/04/2027 Zoë booking was removed (3.14 updated), and so was the 10.01 deferral. | `AppointmentManager`: "An appointment can only be marked as a no-show once its start time has passed."; no-show fee and auto no-show are off by default (`PracticeSettings`), so the billing totals are unaffected |
| 3 | N42-3.2 | Startup item 1f records the decision: no verified synthetic legacy record exists, so the case is BLOCKED. The case tells the owner to mark BLOCKED, not to search, and to continue at N42-3.3. Fixture creation is left out. | fresh practice |
| 4 | 4.06 / 6.08 | Both are labelled **Covered by replacement cases** (N37-3.1–3.7; N42-3.1–3.9 and 6.08b), have no result of their own, and have no PASS instruction. Shutdown tally: 161 executed + 2 covered = 163; PASS + FAIL + BLOCKED = 161. | — |
| 5 | A-2 | It runs after 13.06 and sets up its own count: two open follow-ups on Brian Baker created as dentist1. This works whether the checkpoint was restored, skipped or unavailable. Expected announcement: the name "Follow-ups", tab, selected, description "**2 open follow-ups**" (the pill is hidden from assistive technology). Results go on two lines (name/state; count), and only the count line is BLOCKED if the prerequisite is missing. The N39-6.3 wording was aligned. | `workspaceCounts.countDescription`, `PatientWorkspacePage` (`aria-describedby`; the label stays the name) |
| 6 | Failure routing; shutdown | The dependency table was rebuilt from each case's actual inputs. It includes 3.01 → 3.02/3.03/3.04/3.07/3.08 and the 13.06 appointment check, plus per-patient, plan, prescription, payment, document, outside-party, message and import dependencies, and a continue-at for each. Shutdown is now separate from pause. It requires agent confirmation of the intended session and its `AlveraWalk_owner_` database, "confirmed gone", and residue **33 0 0** against the recorded baseline. It explains that exit code 2 only means the residue differs from the script's default "1 0 0", so the exit code alone doesn't prove a clean teardown. | `Stop-OwnerWalkthrough.ps1` (exit 0 = residue 1 0 0; 1 = step failed; 2 = residue ≠ 1 0 0) |

## Remaining owner input / case blockers

- **Run day:** the owner must confirm it before Part 1. If it isn't 12/28/2026, the agent rewrites the dates.
- **3.09 no-show part:** this needs section 3 to be reached before 3:55 PM on a test day; otherwise it's BLOCKED.
- **N42-3.2:** BLOCKED by decision (no legacy fixture). Preparing one needs separate authorization.
- **13.06:** BLOCKED if the checkpoint after 3.14 wasn't verified.
