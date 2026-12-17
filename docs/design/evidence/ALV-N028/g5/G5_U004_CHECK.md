# G5 check: U-004 (free-text references on periodontal chart links)

- Date: 2026-12-12. Session CC-20261123-q4vn. Owner assignment: OD-6 ("U-004 and U-005 go to ALV-N046 unless a verified integrity issue needs a fix before the freeze").
- **Question:** do the free-text "Reference" values on Treatment plan, Encounter and History entry links cause an integrity issue now?

## Code read (no change made)

| Concern | Finding | Where |
|---|---|---|
| Is the text resolved, followed or used as an id anywhere? | No. Its only reads are the duplicate-link check (`ExamId, LinkType, Reference`) and the view, which returns it as a string. | `PerioSessionService.Close.cs:104`, `PerioReads.cs:26` |
| Can it reach another patient's record? | No. The link row's `PatientId` is taken from the chart on the server (`exam.PatientId`), not from the text. Nothing loads a record by the text. | `PerioSessionService.Close.cs:106` |
| How is it shown? | As escaped React text inside `<strong>`; it is not a link and does not navigate. | `PerioChartExtras.tsx:66` |
| Input bounds | Trimmed, 1 to `MaxLinkReference` characters, refused otherwise. The Diagnosis type takes no free text, only the typed `DiagnosisId` with a same-patient database guard (51289, A3). | `PerioSessionService.Close.cs:84-98` |
| Change after creation | Rows are immutable (`TR_PerioExamLinks_Immutable`). | `PerioSessionModel.cs:98` |
| Merge and export | Merge moves the row by `PatientId` (`PatientOwnedData.cs:81`). The data package carries it as stored, in the periodontal domain. | |

## Result

No integrity issue was found. A free-text reference can be wrong or point to nothing, but it cannot change, expose or detach any record. This is the meaning and usability gap the finding describes, and it needs the typed-picker design (migration, foreign keys, same-patient guards) proposed for **ALV-N046**. U-004 stays assigned there. No fix is made before the freeze.
