# ALV-N028 G9 qualifying diagnostic run 2 — independent review

- Decision: **APPROVED — qualifying diagnostic evidence accepted for G7 exception closure.**
- Run ID: `273329a3499746bcb375f433ffeb1d06` (26.4 minutes; FRESH, FULL, non-strict).
- Clean implementation SHA: `ef5568ea97fd62811900f76beb28c2be82288456`.
- Result-record commit: `f124e9796abdf683f9ccda5d0d63346f6d8f8778` (only PROGRESS and result documentation differ from the implementation).
- Manifest SHA-256: `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250`.
- OPEN register SHA-256: `6a11609e7411d26b8024d6c95d243f1ab4a123a3c26ceca7c739e6b7d333ce72`.
- Production client build SHA-256: `c3f0db4ff8f0a3e24d82b699c3b7999087af4c5fb005dc8773b8b6cafb2a888d` (11 files; recorded build identity names the implementation SHA).

## Independent verification

I inspected the actual saved run files in `C:\.alvera-data\Test-Data\Temp\chain-output\273329a3499746bcb375f433ffeb1d06`, not only the agent's summary. The raw Playwright report contains **193 tests**, each with one passing attempt, zero skipped, unexpected or flaky outcomes. All 193 browser IDs match the expected manifest; the four runner-proved manifest steps have their required passing records. The overall evidence contains **209 PASS, 0 FAIL, 0 TRACKED_EXCEPTION, 0 SKIPPED_BLOCKED**, exit 0, no manifest problems. The metadata confirms the clean reviewed SHA, no `OnlyStage`, no resume and the injected clock mode. The current manifest and register file hashes match the recorded values; every one of the 22 blocking entries remains OPEN.

- SCRIPTS actually executed and passed 9/9 (not a zero-test success).
- 14.e: 193/193 scan records passed, 8,603 responses and 5,487 page texts scanned; 127 unread bodies classified (100 request_failed, 27 discarded_by_navigation, none unexplained), zero violations, none missing. These counts are evidence, not a claim that every unread body was inspected.
- 14.f: 8,730 interactive requests timed, slowest 1,118 ms against 3,000 ms; no long-operation exemptions, zero over-budget steps.
- CHECKPOINT, RESTORE, E10, CLEAN and the API stop/start steps passed. The restore record verifies the run-owned checkpoint identity, 151 tables, exactly one restore and both snapshot options on. The actual checkpoint-content and post-restore-content files have identical hashes. The injected clock was preserved across the restart. This is the approved isolated harness restore, not a production in-place restore claim.
- The failed first qualifying attempt and corrected-command launch failure remain historical evidence; neither is represented as passing. U-096 and U-128 remain watch items, not conclusively resolved root causes.

## Every blocking finding: exact passing chain evidence

For each of the following entries I compared the manifest's full set of tagged steps to the actual passing run records and verified that the finding occurs in their `staleEntries`. No mapped step is absent or reported as TRACKED_EXCEPTION.

| Finding | Passing required step IDs |
|---|---|
| F-021 | S01.0100 |
| F-037 | S01.0080 |
| F-014 | S01.0130 |
| F-155 | S01.0120 |
| F-107 | S08.0050 |
| F-118 | S09.0160 |
| F-053 | S04.0030, S04.0070 |
| F-061 | S04.0050 |
| F-071 | S04.0010 |
| F-059 | S04.0020 |
| F-063 | S04.0080 |
| F-065 | S04.0040 |
| F-078 | S05.0010 |
| F-086 | S05.0130 |
| F-084 | S05.0120 |
| F-085 | S05.0130 |
| F-111 | S05.0140 |
| F-103 | S06.0090, S07.0040 |
| F-185 | S07.0180 |
| F-188 | S07.0100 |
| F-221 | S07.0160 |
| F-114 | S09.0080 |

This satisfies the qualifying-chain half of the exit conditions for all 22 entries. Complete G7 closure by pairing **each** finding with its owning story's approved review and exact acceptance row (not merely story COMPLETE), the run ID, the above step IDs, manifest SHA and implementation SHA. Update the blocking-exception map to the actual final tag coverage and correct its stale F-103 wording: amended ALV-N022 OD-06 permits same-patient finalized-encounter completion/adoption/amendment without changing the encounter; diagnosis creation/re-link must be refused. The approved decisions and actual assertions govern. Record both halves of every exit condition in `closedEvidence`. If any owning-story evidence cannot be established, leave that entry OPEN and report it; no blanket closure. Keep the original result and pre-closure register immutable.

## Reviewed raw evidence identifiers (SHA-256)

| File | Hash |
|---|---|
| meta.json | 8c7066addd48baaA0e20acd5722590ba32948586c5b29ec6b99a8a98a039cfb4 |
| evidence.json | f0d7f419c961897e1fbebcd0edc58edb8c7ee549ce8538123d38434f41531d08 |
| playwright-report.json | b6a176dd98bbc515fad7218a27c3812a518923208d5feBD03a53421d7dcdcbc6 |
| runner-steps.json | 071bdc7fdec9beF1e918cf74cf563e81a70619d74f9d63c802ba3b320499f653 |
| scan-14ef.jsonl | 582a2c7ff047bd398ea75bcfc2ec198de467b53702165dcc3212e2ddaeda3485 |
| client-build.json | f27d9d3e6a3be4760d921c4c0542237e9c44152ea30e80fe61569feb09231adb |

Retain the original raw evidence privately and unchanged. Make durable, referenceable evidence available for G7 and the preflight handoff, with a committed inventory of exact hashes and appropriately sanitized copies where necessary. Do not commit or package credentials, control tokens or real patient data.

## Next stage and limitations

Record this review verbatim. On the owner's Go, complete G7's per-entry closure in one records-only commit, then G8's approved preflight exit checks. Any code change affecting the qualifying assertions requires re-established relevant qualifying proof before closing/freezing. Stage 1 must freeze the corrected register with zero OPEN blocking entries and the complete integrated regression manifest, and requires independent approval. The final Stage 2 strict, uninterrupted full chain must re-prove every tagged step on the same frozen candidate; the qualifying run is not Stage 2 or release certification. No push, final regression, production release or course-portal change is authorized by this review.
