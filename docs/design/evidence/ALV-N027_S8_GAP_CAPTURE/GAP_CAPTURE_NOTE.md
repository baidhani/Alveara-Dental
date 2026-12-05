# ALV-N027 slice 8: six-gap pre-change capture (note)

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-04.
- **Authority:** baseline review R04 and gap-test Go (`c0f3f900…`); accepted by gap-capture review R05 (`2f1c268f…`, committed byte-unchanged as `.alveara/reviews/ALV-N027/S8-GAP-CAPTURE-R05.md`).
- **Product code:** unchanged (tree `ca212e7`). Test-only additions; the type check passed before the runs.
- **Hashes:** committed-blob SHA-256 is primary.

## Gap 1 correction

The baseline plan (`ALV-N027_S8_BASELINE_PLAN.md` §3.1, kept unchanged as the record of what ran) listed the appointment panel's "When" as a gap. That was an inventory mistake: the mapping searched for the word "When", not the date text. Existing assertions already capture it: `Calendar.test.tsx:307` (the drawer's `2030-01-14 09:00–10:00 (60 min)`) and `Calendar.test.tsx:470` (the step note `Now 2030-01-14 11:00–12:00 (60 min) with …`). Both ran and passed in baseline K6. No new test was added for it.

## Gaps 2–6: new tests and runs (21:52:29–21:53:38; cap 5 min per run, 10 min for the segment)

| Gap | Test file and new test | Run | Result | Time | Output SHA-256 (committed blob) |
|---|---|---|---|---|---|
| 2 appointments tab | `PatientWorkspace.grouping.test.tsx`: the When link reads `2030-01-14 09:00` and links to that calendar day | G2 | 7/7 | 10 s | `561c605a0d038e37513da90b8703f6ad1c1f975cfb1e2cea8b1a80fd29118a07` |
| 3 search date of birth | `PatientWorkspace.test.tsx`: Ben Moss's row has the cell `1990-01-01` | G3 | 28/28 | 13 s | `994a125e087e738b62347beb58bb09217a6b60574f590eed4f2606e7e3a19800` |
| 4 merge date of birth | `patientmerge/PatientMergeScreens.test.tsx`: the review row reads `1985-03-09` twice; the pair list cell `1985-03-09` (two tests) | G4 | 41/41 | 15 s | `ef9cfd0b9c10cba4fdcbf930d096bb5ff056d36553c3598ce2f8aaa068cd6837` |
| 5 responsibility `effectiveFrom` | `billing/BillingLedgerPanel.test.tsx`: ", effective from 2030-01-01." and the history cell `2030-01-01` | G5 | 35/35 | 14 s | `30448ecda868dcd8ded75b40599c51d1c9688f142db4039385fd9747ba991b3f` |
| 6 case-document option | `externalcases/ExternalCaseScreens.test.tsx`: the option `Bitewing (Radiograph, 2026-10-02)` (34 in baseline K5, now 35) | G6 | 35/35 | 13 s | `441f3e8da99216b8f7a3e4fd2cfd82f187b9ea8213aabc8a26b7a2cd4cf1d9d7` |

Test files (committed blob): `PatientWorkspace.grouping.test.tsx` `d4024ddb6e0ac9bc2527a77d80222c69ccad1fc3eb53150b58dd588837cd63c3`; `PatientWorkspace.test.tsx` `3cef2eb981278c5a04027fa64f11459160d358433221e7be4d528b6f36142c53`; `pages/patientmerge/PatientMergeScreens.test.tsx` `aa7021b4123477630b590e030e8234ab2f03e6287a7327bd06844383053d0c8a`; `pages/billing/BillingLedgerPanel.test.tsx` `9dc0531d743d28639979a9270ecf9b49433d384af46c025180eea830c6390c5c`; `pages/externalcases/ExternalCaseScreens.test.tsx` `ef0aba6fa3a890519145051e245754217e6ebe5837e91ca28ad0957ea7b76add`
