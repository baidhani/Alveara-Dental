# ALV-N028 G9 - stage 6 evidence (tooth chart, periodontal, diagnoses)

Session CC-20261123-q4vn, 2026-12-12. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-06.spec.ts`, manifest steps S06.0010-S06.0090 (status BUILT), as R05 dentist1 (hygienist1 in 5.08) on Alice Anderson. Tooth keys are FDI; surfaces are the stored letters (M, O, D, B, L / I, F).

| Step | Source | What it proves |
|---|---|---|
| S06.0010 | 5.01 | caries (O) on tooth 14 is on the chart with a Recorded history event; a retried record adds nothing; the chart button reads "1 finding, Diagnosed" |
| S06.0020 | 5.02 | Diagnosed -> Planned keeps both states in the tooth and finding history; a stale row version is refused (409) |
| S06.0030 | 5.03 | an Existing missing tooth refuses another finding (`tooth_absent`); an Existing missing tooth cannot sit with active findings (`tooth_has_findings`); a Planned missing tooth coexists (PD-09); every finding keeps its stored tooth in every version |
| S06.0040 | 5.04 | a periodontal session on 16 and 26 saves and finalizes (12 readings); the page shows 50% bleeding |
| S06.0050 | 5.05 | 25 mm is refused 400 `validation_failed` / `out_of_range`; the draft is unchanged (same row version, no readings) and abandoned |
| S06.0060 | 5.06 | the second chart compares with the first: bleeding 50% -> 17%, 12 matched sites, none worse; the comparison opens on the page |
| S06.0070 | 5.07 | a diagnosis on tooth 14 and a new open encounter is listed once (idempotency key replay), linked to the finding, refused without a reason, resolved with one |
| S06.0080 | 5.08 | hygienist1 (ManageClinicalNotes) sees "Record a diagnosis" and records one |
| S06.0090 | F-103-dx | a diagnosis on a stage-5 finalized encounter is refused 409 `encounter_finalized` and writes nothing; a correction cannot move it to that encounter; the form's encounter picker offers only open encounters; the finalized encounter reads back byte-identical (F-103) |

Difference from R05: R05 says "re-linking" a diagnosis to a finalized encounter is refused. The product has no re-link: a correction carries no encounter, so the test proves that a correction naming the finalized encounter leaves the diagnosis on its own encounter.

## Runs (all partial, stages 0-6 in numeric order)

| Run | Id | Result | Cause |
|---|---|---|---|
| dev20 | - | S06.0010 FAIL | test sent the surface as "Occlusal"; the product stores letters (400 `validation_failed`) |
| dev21 | - | S06.0010 FAIL | test expected the condition name in the tooth button; it gives the count and state |
| dev22 | 3fe07861 | 100 PASS, 1 FAIL | the comparison table opens from "Compare with the previous chart" |
| dev23 | 12ff463b | 100 PASS, 2 FAIL | diagnoses list is `{patientId, diagnoses}`; **S01.0150 once**: manager1's sign-in page said "The server cannot be reached" (transient, passed in every run before and after; nothing changed for it - if it recurs, capture diagnostics and log a U-entry) |
| dev24 | b30da3f1 | **104 PASS, 0 FAIL** | exit 1 only because F-103 was not yet recorded IN_PLACE |
| dev25 | 07613b84 | **104 PASS, 0 FAIL, exit 0** | confirmation with F-103 IN_PLACE |

No product change. The Playwright error snapshots in the local chain-output folders show the typed R05 fixture password (the test-only value already in `chain/r05Accounts.ts`); they are not copied into any evidence document. No credentials or clock tokens in this file.
