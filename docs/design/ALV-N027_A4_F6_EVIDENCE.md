# ALV-N027 Amendment A4 R03, slice F6 (own pages): evidence and inventory map

Session CC-20261123-q4vn. F6 rows: 60, 82, 12 (A4 R03 §3). This file is completed in the F6 evidence step; rows are added as they land.

## Owner-approved correction to A4 R03 §1.4 (2026-11-30, row 12, Q2 (a))

A4 R03 §1.4 says the read-only Details view shows "the household and guarantor sections (rows 14 and 15)". **Corrected by the owner:** Household & guarantor stay in their own workspace tab ("Household & guarantor", `/patients/:patientId/household`), which is the **authoritative presentation**; they are not duplicated on Details. This is an approved correction of §1.4, not an implementation deviation. Rows 14 and 15 keep their F2 side-panel conversions in that tab.

Also decided for row 12 (owner Q1 (a)): "Patient status" (Inactivate / Reactivate) stays on the read-only Details view with its existing permission checks and behaviour.

## Row map

| Row | Final state | Commit | Real-backend proof | Mocked browser proof | Notes |
|---|---|---|---|---|---|
| 60 | Own page: `/admin/form-templates/new`, `/admin/form-templates/:templateId` | 06a9932 (test-mechanics fix in the row 12 commit) | forms walkthrough 12/12 | F6 spec (template cases) | deep link, refresh, focus to the row / New template / heading |
| 82 | Own page: `/admin/backup/restore?backupId=` or `?archiveRef=`; server `GET /api/backup/backups/{id}` (Addendum 01); client-page middleware (Addendum 02, U-075 closed) | 9948940 | auth walkthrough 15/15; focused backend 51/51 | F6 spec (restore cases) | exactly one parameter; invalid sources start nothing |
| 12 | Read-only Details view + own edit page `/patients/:patientId/details/edit` (EditPatients inside ViewPatientRecords) | the row 12 commit | workspace walkthrough 16/16; patients walkthrough 7/7 | F6 spec (patient details cases) | save body equal to the 620478a baseline; Save -> Details heading, Cancel -> Edit details; merged and view-only never show the form |

## Deep-link and refresh checks (A4 R03 §5.5)

- `/admin/form-templates/new`, `/admin/form-templates/:templateId`: deep link and refresh proven (forms walkthrough, F6 spec, unit tests).
- `/admin/backup/restore?backupId=…` / `?archiveRef=…`: deep link and refresh proven (auth walkthrough, F6 spec, unit tests).
- `/patients/:patientId/details/edit`: deep link and refresh proven (workspace walkthrough, F6 spec, unit tests).
