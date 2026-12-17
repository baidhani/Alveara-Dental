# ALV-N028 G9 - stage 5 evidence (clinical record, notes, safety)

Session CC-20261123-q4vn, 2026-12-12. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-05.spec.ts`, manifest steps S05.0010-S05.0140 (status BUILT). It runs as R05 dentist1 and hygienist1 on Alice Anderson; Daniel Diaz (stage 2, never seen clinically) is the patient with no diagnosis and no encounter.

| Step | Source | What it proves |
|---|---|---|
| S05.0010 | 4.01 | items saved in an encounter through the UI; one banner updates without a reload; Safety tab and chart agree (F-078) |
| S05.0020 | 4.02 | a note draft autosaves and survives a reload |
| S05.0030 | 4.03 | finalize after the sections are addressed; read-only; addendum leaves the original |
| S05.0040 | 4.04 | note edit, new entry and clear-review refused with `encounter_finalized` |
| S05.0050 | 4.05 | template fills sections; a required Assessment blocks signing (`documentation_incomplete`); signed note refused with `encounter_signed` |
| S05.0060 | 4.06 | alert needs a source (`source_required`) and a resolve reason (`reason_required`); clearance resolves only once received (`clearance_not_received`) and with a reason |
| S05.0070 | 4.08 | hygienist1 starts an encounter and saves a progress note |
| S05.0080 | Step 113 | hygienist1 resolves an alert; the banner stops counting it |
| S05.0090 | Step 114 | the resolved alert shows who and why, with history; an urgent message's unread count clears when opened |
| S05.0100 | Step 115 | hygienist1 reopens and resolves; both history lines carry the reasons |
| S05.0110 | Steps 136-138 | Daniel: plan form shows "no current diagnosis" and no procedure fields; Diagnoses shows "no encounter yet" and no Record button; Clinical tab shows the four cards |
| S05.0120 | L334 | duplicate allergy (active and resolved matches) is refused 409 `duplicate_item` with `existingItem {id, kind, status}` (F-084) |
| S05.0130 | L343 | a medication added in the encounter is on the chart, Safety tab and banner without a reload (F-085); reviewed sections leave the gaps, none-reported with an active item gets 409 `section_has_active_items` (F-086) |
| S05.0140 | L612 | hygienist Safety tab matrix; the finalized encounter's `recordedHere` is unchanged after a later dose change, and the item history names the encounter (F-111) |

## Runs (all partial, stages 0-5 in numeric order)

| Run | Id | Result | Cause (all test-side) |
|---|---|---|---|
| dev15 | 7b3afdc8 | 86 PASS, 2 FAIL | alert history is `{versions}`, not an array; S02.0210 merged-page text now matches two true notes (use the exact sentence) |
| dev16 | 9e82365f | 91 PASS, 1 FAIL | the plan's no-diagnosis note shows after "Create a treatment plan" is opened |
| dev17 | cf970391 | 92 PASS, 1 FAIL | encounter entries need `rowVersion` (400 `row_version_required`) |
| dev18 | c2337b1f | **95 PASS, 0 FAIL** | - |
| dev19 | 1bec326a | **95 PASS, 0 FAIL** | confirmation with F-078/084/085/086/111 tagged IN_PLACE |

No product change. No credentials or clock tokens in this file.
