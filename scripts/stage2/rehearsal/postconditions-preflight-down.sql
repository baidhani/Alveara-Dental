-- ALV-N028 S2-G step 6a: after the three preflight migrations are rolled back (target 20261211161237_AddLateArrivalAndNoShow), each Down has removed exactly what
-- its Up added (no guard: they hold no data of their own). INV|<name>|<expected>|<found>; the expected values come from each migration's Down.
SET NOCOUNT ON;
DECLARE @inv TABLE (n int IDENTITY, name nvarchar(200), expected nvarchar(400), found nvarchar(400));
-- AddStaffCreateRequestHash Down: the column and its check are gone.
INSERT INTO @inv (name, expected, found) SELECT N'P29.down.column gone', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM sys.columns WHERE object_id = OBJECT_ID(N'StaffProfiles') AND name = N'CreateRequestHash';
INSERT INTO @inv (name, expected, found) SELECT N'P29.down.check gone', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM sys.check_constraints WHERE name = N'CK_StaffProfiles_CreateRequestHash';
-- AddHistoryRecordSequence Down: the three RecordedSequence columns, their triggers and the sequence are gone.
INSERT INTO @inv (name, expected, found) SELECT N'P24.down.columns gone', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM sys.columns WHERE name = N'RecordedSequence' AND object_id IN (OBJECT_ID(N'DocumentStatusChanges'), OBJECT_ID(N'ExternalCaseEvents'), OBJECT_ID(N'FollowUpTaskEvents'));
INSERT INTO @inv (name, expected, found) SELECT N'P24.down.sequence and triggers gone', N'0/0', CONCAT((SELECT COUNT(*) FROM sys.sequences WHERE name = N'HistoryRecordSequence'), N'/', (SELECT COUNT(*) FROM sys.triggers WHERE name LIKE N'TR[_]%[_]RecordedSequence'));
INSERT INTO @inv (name, expected, found) SELECT N'P24.down.history rows kept', N'3', CONVERT(nvarchar(10), COUNT(*)) FROM FollowUpTaskEvents WHERE TaskId = 'A0000000-0000-0000-0000-000000000301';
-- RepairMergeGuardDrift Down: the stand-aside line and the seven added scope columns are taken out again (the drifted shape the earlier migrations left).
INSERT INTO @inv (name, expected, found) SELECT N'P25.down.stand-aside removed', N'0', CONVERT(nvarchar(10), CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_Guard')) LIKE N'%/*patient-merge*/%' THEN 1 ELSE 0 END);
INSERT INTO @inv (name, expected, found) SELECT N'P25.down.scope columns removed', N'0', CONVERT(nvarchar(10),
    (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Appointments_MergeScope')) LIKE N'%UPDATE(\[ReplacesAppointmentId\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Appointments_MergeScope')) LIKE N'%UPDATE(\[ReplaceRequestSha256\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_BillingEntries_MergeScope')) LIKE N'%UPDATE(\[AppointmentId\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedAppointmentId\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedRangeFromDate\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedRangeToDate\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedAppointmentStartUtc\]) OR %' ESCAPE N'\' THEN 1 ELSE 0 END));
INSERT INTO @inv (name, expected, found) SELECT N'P25.down.triggers still present', N'4', CONVERT(nvarchar(10), COUNT(*)) FROM sys.triggers WHERE name IN (N'TR_Notifications_Guard', N'TR_Appointments_MergeScope', N'TR_BillingEntries_MergeScope', N'TR_Notifications_MergeScope');
SELECT CONCAT(N'INV|', name, N'|', expected, N'|', ISNULL(found, N'(no row)')) FROM @inv ORDER BY n;
