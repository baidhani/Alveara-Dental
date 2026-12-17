-- ALV-N028 S2-G step 4: the postconditions of the migrations on the populated database, at head. One line each: INV|<name>|<expected>|<found>.
-- Each expected value is written out here, derived from the migration that produces it (named in the comment), never read back from the database.
-- rehearsalChecks.mjs invariants: every line must match, none may be missing (expectations: minimumPostconditions).
SET NOCOUNT ON;
DECLARE @inv TABLE (n int IDENTITY, name nvarchar(200), expected nvarchar(400), found nvarchar(400));

-- L050 AddPatientMrn: every patient numbered from its creation second (DATEDIFF_BIG seconds since 0001-01-01 UTC); distinct, so no collision step; archived once.
INSERT INTO @inv (name, expected, found) SELECT N'L050.mrn.avery', N'63926532001', CONVERT(nvarchar(30), Mrn) FROM Patients WHERE Id = 'A0000000-0000-0000-0000-000000000101';
INSERT INTO @inv (name, expected, found) SELECT N'L050.mrn.blake', N'63926532002', CONVERT(nvarchar(30), Mrn) FROM Patients WHERE Id = 'A0000000-0000-0000-0000-000000000102';
INSERT INTO @inv (name, expected, found) SELECT N'L050.mrn.cameron', N'63926532003', CONVERT(nvarchar(30), Mrn) FROM Patients WHERE Id = 'A0000000-0000-0000-0000-000000000103';
INSERT INTO @inv (name, expected, found) SELECT N'L050.mrn.archive matches every patient', N'3', CONVERT(nvarchar(10), COUNT(*)) FROM PatientMrnArchive a JOIN Patients p ON p.Id = a.PatientId AND p.Mrn = a.Mrn;
-- L050 AddPatientCountry: Country US by default; Sex and State normalised through the map (case-insensitive key), an unknown value ("M") left as it was.
INSERT INTO @inv (name, expected, found) SELECT N'L050.country default', N'US,US,US', STRING_AGG(Country, ',') WITHIN GROUP (ORDER BY Id) FROM Patients;
INSERT INTO @inv (name, expected, found) SELECT N'L050.sex', N'Female/M/(null)', STRING_AGG(ISNULL(Sex, N'(null)'), N'/') WITHIN GROUP (ORDER BY Id) FROM Patients;
INSERT INTO @inv (name, expected, found) SELECT N'L050.state', N'TX/TX/CA', STRING_AGG(State, N'/') WITHIN GROUP (ORDER BY Id) FROM Patients;
INSERT INTO @inv (name, expected, found) SELECT N'L050.normalisation history', N'sex:female>Female;state:Texas>TX;state:tx>TX',
    STRING_AGG(CONCAT(FieldName, N':', OldValue, N'>', NewValue), N';') WITHIN GROUP (ORDER BY PatientId, FieldName) FROM PatientHistory WHERE ChangeType = N'SystemNormalized' AND ChangedByUserId IS NULL;
-- L059 AddAccountKindSetupTokensAndPracticeOwner: exactly one profile-less Administrator -> AccountKind 1 (Deployment Administrator) with its audit row; no owner designated.
INSERT INTO @inv (name, expected, found) SELECT N'L059.account kinds', N'rehearsal.deploy:1', STRING_AGG(CONCAT(Username, N':', AccountKind), N',') WITHIN GROUP (ORDER BY Username) FROM UserAccounts WHERE AccountKind <> 0;
INSERT INTO @inv (name, expected, found) SELECT N'L059.audit row', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM AuditLogEntries WHERE EventType = N'DeploymentAdministratorAssigned' AND TargetUserAccountId = 'A0000000-0000-0000-0000-000000000011' AND PerformedByUserAccountId IS NULL;
INSERT INTO @inv (name, expected, found) SELECT N'L065.no owner designated', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM PracticeOwnerDesignations;
-- AddTemporaryPasswordExpiry / AddMustEnrollMfa / AddMfaRecoveryHandoffs: legacy accounts get no temporary-password expiry, no forced enrolment, no recovery.
INSERT INTO @inv (name, expected, found) SELECT N'L084.no expiry on legacy accounts', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM UserAccounts WHERE CONVERT(char(36), Id) LIKE 'A0000000-%' AND (TemporaryPasswordExpiresAtUtc IS NOT NULL OR MustChangePassword = 1);
INSERT INTO @inv (name, expected, found) SELECT N'L087.no account in recovery', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM UserAccounts WHERE MfaRecoveryRequired = 1 OR MustEnrollMfa = 1;
-- CodeProviderSpecialties: "General dentistry" matches catalogue term GEN; no custom text; the coding is audited.
INSERT INTO @inv (name, expected, found) SELECT N'L084.specialty code', N'GEN/(null)', CONCAT(SpecialtyCode, N'/', ISNULL(SpecialtyCustomText, N'(null)')) FROM ProviderProfiles WHERE Id = 'A0000000-0000-0000-0000-000000000034';
INSERT INTO @inv (name, expected, found) SELECT N'L084.specialty audit', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM AuditLogEntries WHERE EventType = N'ProviderSpecialtiesCoded';
-- L079 IndexRecallPlanAudit: EventType and EntityType nvarchar(100), the database default collation kept.
INSERT INTO @inv (name, expected, found) SELECT N'L079.audit columns', N'EntityType:100:SQL_Latin1_General_CP1_CI_AS;EventType:100:SQL_Latin1_General_CP1_CI_AS',
    STRING_AGG(CONCAT(COLUMN_NAME, N':', CHARACTER_MAXIMUM_LENGTH, N':', COLLATION_NAME), N';') WITHIN GROUP (ORDER BY COLUMN_NAME) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = N'AuditLogEntries' AND COLUMN_NAME IN (N'EntityType', N'EventType');
INSERT INTO @inv (name, expected, found) SELECT N'L079.recall audit index', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM sys.indexes WHERE name = N'IX_AuditLogEntries_EntityType_Target_EventType_Time';
-- L097 AddPracticeSetupProgress: an existing practice has no progress row, which the wizard reads as NotStarted.
INSERT INTO @inv (name, expected, found) SELECT N'L097.setup progress rows', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM PracticeSetupProgress;
-- L101 AddStaffProfileFields: legacy display names unchanged (also in the snapshot); the DisplayName index exists and is not unique.
INSERT INTO @inv (name, expected, found) SELECT N'L101.display name index unique', N'0', CONVERT(nvarchar(10), MAX(CONVERT(int, i.is_unique))) FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.object_id = OBJECT_ID(N'StaffProfiles') AND c.name = N'DisplayName' AND ic.key_ordinal = 1;
INSERT INTO @inv (name, expected, found) SELECT N'L101.legacy names not derived', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM StaffProfiles WHERE CONVERT(char(36), Id) LIKE 'A0000000-%' AND (DisplayNameDerived = 1 OR FirstName IS NOT NULL OR LastName IS NOT NULL);
-- L111 AddConfirmationReminders: settings defaults (reminders on, 1 day, both kinds); opening days seeded Mon-Fri 08:00, weekend closed.
INSERT INTO @inv (name, expected, found) SELECT N'L111.reminder settings', N'1/1/1/1/1', CONCAT(CONVERT(int, ConfirmRemindersEnabled), N'/', CONVERT(int, ConfirmReminderIndividualEnabled), N'/', ConfirmReminderIndividualDays, N'/', CONVERT(int, ConfirmReminderSummaryEnabled), N'/', ConfirmReminderSummaryDays) FROM PracticeSettings;
INSERT INTO @inv (name, expected, found) SELECT N'L111.opening days', N'0:0;1:1@08:00;2:1@08:00;3:1@08:00;4:1@08:00;5:1@08:00;6:0',
    STRING_AGG(CONCAT(DayOfWeek, N':', CONVERT(int, IsOpen), CASE WHEN OpensAt IS NULL THEN N'' ELSE N'@' + LEFT(CONVERT(nvarchar(8), OpensAt), 5) END), N';') WITHIN GROUP (ORDER BY DayOfWeek) FROM PracticeOpeningDays;
INSERT INTO @inv (name, expected, found) SELECT N'L111.no reminders created', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM Notifications WHERE Kind IN (N'appointment.confirm_reminder', N'appointment.confirm_summary');
-- L116 AddLateArrivalAndNoShow: automatic no-show and fee off, thresholds 10/30, no fee amount; no late notice, automatic event or fee created.
INSERT INTO @inv (name, expected, found) SELECT N'L116.late and no-show settings', N'0/0/(null)/10/30', CONCAT(CONVERT(int, AutoNoShowEnabled), N'/', CONVERT(int, NoShowFeeEnabled), N'/', ISNULL(CONVERT(nvarchar(20), NoShowFeeAmount), N'(null)'), N'/', LateThresholdMinutes, N'/', NoShowThresholdMinutes) FROM PracticeSettings;
INSERT INTO @inv (name, expected, found) SELECT N'L116.nothing late or automatic', N'0', CONVERT(nvarchar(10), (SELECT COUNT(*) FROM Notifications WHERE Kind = N'appointment.late') + (SELECT COUNT(*) FROM AppointmentEvents WHERE Automatic = 1) + (SELECT COUNT(*) FROM BillingEntries WHERE Kind = N'NoShowFee'));
-- L046 AddReceiptReplacementAndPayerEligibility: the two receipts already issued for one payment stay, neither marked as a replacement.
INSERT INTO @inv (name, expected, found) SELECT N'L046.duplicate receipts kept', N'2/0', CONCAT(COUNT(*), N'/', SUM(CASE WHEN ReplacesDocumentId IS NULL THEN 0 ELSE 1 END)) FROM FinancialDocuments WHERE PaymentEntryId = 'A0000000-0000-0000-0000-000000000611';
-- L042 AddTreatmentPlanItemAppointmentLinks ("No existing row is changed"; ALV-N023 brief 4.4 path 1): the legacy Scheduled item gets no link, the old closed
-- task keeps its old key and note, and the upgrade creates no new task (the v2 task is the recall job's, not the migration's). The rows are in the snapshot too.
INSERT INTO @inv (name, expected, found) SELECT N'L042.no link invented', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM TreatmentPlanItemAppointmentLinks;
INSERT INTO @inv (name, expected, found) SELECT N'L042.legacy task kept', N'Completed/unscheduled:a0000000000000000000000000000507:1/1',
    CONCAT(Status, N'/', SourceKey, N'/', CONVERT(int, ClosedBySystem)) FROM FollowUpTasks WHERE Id = 'A0000000-0000-0000-0000-000000000302';
INSERT INTO @inv (name, expected, found) SELECT N'L042.no task created by the upgrade', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM FollowUpTasks WHERE Kind = N'UnscheduledTreatment';
-- L027 / L106: no blocked-time label, no move destination, no cancel category, no replacement recorded for legacy rows.
INSERT INTO @inv (name, expected, found) SELECT N'L027.no calendar label', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM ProviderBlockedTimes WHERE CalendarLabel IS NOT NULL;
INSERT INTO @inv (name, expected, found) SELECT N'L106.no replacement', N'0', CONVERT(nvarchar(10), COUNT(*)) FROM Appointments WHERE ReplacesAppointmentId IS NOT NULL OR ReplaceRequestSha256 IS NOT NULL OR CancelCategory IS NOT NULL;
-- L078 ReversibleNotificationVisibility: the unread, read and hidden rows keep their times (also in the snapshot); none was re-dated.
INSERT INTO @inv (name, expected, found) SELECT N'L078.visibility states', N'unread,read,hidden', STRING_AGG(CASE WHEN DeletedAtUtc IS NOT NULL THEN N'hidden' WHEN ReadAtUtc IS NOT NULL THEN N'read' ELSE N'unread' END, N',') WITHIN GROUP (ORDER BY Id) FROM Notifications WHERE CONVERT(char(36), Id) LIKE 'A0000000-%';
-- P29 AddStaffCreateRequestHash: every profile created before it has no request fingerprint (legacy key = unverifiable, 409); the column's check exists.
INSERT INTO @inv (name, expected, found) SELECT N'P29.no fingerprint on earlier profiles', N'4', CONVERT(nvarchar(10), COUNT(*)) FROM StaffProfiles WHERE CreateRequestHash IS NULL;
INSERT INTO @inv (name, expected, found) SELECT N'P29.fingerprint check', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM sys.check_constraints WHERE name = N'CK_StaffProfiles_CreateRequestHash';
-- P24 AddHistoryRecordSequence: earlier history rows get no invented order (RecordedSequence NULL); the sequence and the three guard triggers exist.
INSERT INTO @inv (name, expected, found) SELECT N'P24.legacy follow-up history unnumbered', N'3', CONVERT(nvarchar(10), COUNT(*)) FROM FollowUpTaskEvents WHERE TaskId = 'A0000000-0000-0000-0000-000000000301' AND RecordedSequence IS NULL;
INSERT INTO @inv (name, expected, found) SELECT N'P24.sequence and triggers', N'1/3', CONCAT((SELECT COUNT(*) FROM sys.sequences WHERE name = N'HistoryRecordSequence'), N'/', (SELECT COUNT(*) FROM sys.triggers WHERE name IN (N'TR_DocumentStatusChanges_RecordedSequence', N'TR_ExternalCaseEvents_RecordedSequence', N'TR_FollowUpTaskEvents_RecordedSequence')));
-- P25 RepairMergeGuardDrift: TR_Notifications_Guard carries the merge stand-aside again; each merge-scope trigger lists the columns added later.
INSERT INTO @inv (name, expected, found) SELECT N'P25.notifications stand-aside', N'1', CONVERT(nvarchar(10), CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_Guard')) LIKE N'%/*patient-merge*/%' THEN 1 ELSE 0 END);
INSERT INTO @inv (name, expected, found) SELECT N'P25.merge scope columns', N'7', CONVERT(nvarchar(10),
    (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Appointments_MergeScope')) LIKE N'%UPDATE(\[ReplacesAppointmentId\])%' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Appointments_MergeScope')) LIKE N'%UPDATE(\[ReplaceRequestSha256\])%' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_BillingEntries_MergeScope')) LIKE N'%UPDATE(\[AppointmentId\])%' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedAppointmentId\])%' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedRangeFromDate\])%' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedRangeToDate\])%' ESCAPE N'\' THEN 1 ELSE 0 END)
  + (CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'TR_Notifications_MergeScope')) LIKE N'%UPDATE(\[RelatedAppointmentStartUtc\])%' ESCAPE N'\' THEN 1 ELSE 0 END));
-- L013 AddStaffInactivationFailedNotification: the notification kind is accepted by the kind check.
INSERT INTO @inv (name, expected, found) SELECT N'L013.inactivation kind allowed', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM sys.check_constraints WHERE name = N'CK_Notifications_Kind' AND definition LIKE N'%staff.inactivation_failed%';

SELECT CONCAT(N'INV|', name, N'|', expected, N'|', ISNULL(found, N'(no row)')) FROM @inv ORDER BY n;
