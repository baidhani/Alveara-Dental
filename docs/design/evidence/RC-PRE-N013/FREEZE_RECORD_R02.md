# RC-PRE-N013 freeze record, revision 02

**The candidate is the commit that adds this file.** A commit can't contain its own SHA, so the candidate is read from `HEAD` and reported outside the commit. Its parent is the R01 candidate **`e42ed532383379a0825b54d6ad657f676635e27c`**, which descends from the reviewed product baseline `8361b154b5b1ee1fe8830821619e2f7193ce0487` (FR-1 holds). Branch: `rc/pre-n013-freeze-r02` (local only). R01 (`rc/pre-n013-freeze`, `e42ed532`) and its three Window 1 attempts are kept unchanged.

## Authority

The owner's order of 2026-12-21 approves the test-only fix reviewed in `WINDOW1_ATTEMPT3_FOLLOWUP1_R01.md` and authorizes this replacement local freeze and its clean-candidate preflight. **Neither official window is authorized by it**; Window 1 needs a separate Go. `FREEZE_RECORD_R01.md` stays in force for everything this record doesn't change (scope, O-1, O-2, owner decisions, reviewed tooling).

## Why a replacement

Window 1 attempt 3 failed at B06. Two assertions in `ReversibleNotificationVisibilityMigrationTests` compared the stored `TR_Notifications_Guard` text (CRLF line breaks as stored) with source constants (LF in a byte-exact checkout). The reproduction showed line breaks were the only difference.

## Change against R01

| Path | Change |
|---|---|
| `src/Alveara.Api.Tests/ReversibleNotificationVisibilityMigrationTests.cs` | `Lf()` reads CRLF as LF on both sides of the four stored-trigger comparisons; positions are taken on the normalised text. The source-to-source check, the stand-aside position, tokens, error codes and row preservation stay exact. Test names unchanged |
| `docs/design/evidence/RC-PRE-N013/FREEZE_RECORD_R02.md` | this record |
| `PROGRESS.md` | entry |

Product code, migrations, product SQL, the plan, expectations, caps and R26 records are unchanged. The plan uses `{CANDIDATE}` and embeds no SHA, so it is kept: **`stage2-plan.json` sha256 `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685`**, if the backend inventory and partition re-check match.

## Required before Window 1 (owner, 2026-12-21)

- Byte-exact checkout of this candidate, verified by a filename-safe sweep.
- Debug API and ChainHost builds before R-2.
- The clean-candidate preflight repeated, including a fresh backend test listing on the clean, probe-free build that must equal the 7,665-case inventory and the frozen partition.
