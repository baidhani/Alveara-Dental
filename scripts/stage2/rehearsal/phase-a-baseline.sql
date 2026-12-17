-- ALV-N028 S2-G phase A, run at the migration baseline 20261029043602_AddReportBaselines (61 migrations, commit 115821d's schema).
-- Synthetic data only (invented names, no real person), fixed identities so every postcondition can name its rows. Nothing is disabled: every row passes the
-- baseline's own constraints and triggers, as the application of that time would have written it. Each block says which ledger row needs it.
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- The practice (L097: an existing practice upgraded to the setup wizard; L111/L116: the settings defaults the later migrations add).
INSERT INTO PracticeSettings (Id, Name, Phone, AddressLine, UpdatedAtUtc)
VALUES ('A0000000-0000-0000-0000-000000000001', N'Rehearsal Family Dental', N'555-010-0100', N'1 Example Way', '2026-10-01T09:00:00+00:00');
INSERT INTO PracticeLocations (Id, Name, IsActive, CreatedAtUtc) VALUES ('A0000000-0000-0000-0000-000000000002', N'Main office', 1, '2026-10-01T09:00:00+00:00');
INSERT INTO Operatories (Id, LocationId, Name, IsActive, CreatedAtUtc) VALUES ('A0000000-0000-0000-0000-000000000003', 'A0000000-0000-0000-0000-000000000002', N'Op 1', 1, '2026-10-01T09:00:00+00:00');
INSERT INTO AppointmentTypes (Id, Name, DefaultDurationMinutes, IsActive, CreatedAtUtc) VALUES ('A0000000-0000-0000-0000-000000000004', N'Checkup', 30, 1, '2026-10-01T09:00:00+00:00');

-- Accounts (L059: exactly one Administrator without a staff profile becomes the Deployment Administrator; a second Administrator has a profile).
-- Roles: 0 Dentist, 3 FrontDesk, 6 Admin. No password hash: these accounts never sign in during the rehearsal.
INSERT INTO UserAccounts (Id, Username, PasswordHash, SessionTimeoutMinutes, CreatedAtUtc, Role) VALUES
 ('A0000000-0000-0000-0000-000000000011', N'rehearsal.deploy', NULL, 30, '2026-10-01T09:01:00+00:00', 6),
 ('A0000000-0000-0000-0000-000000000012', N'rehearsal.manager', NULL, 30, '2026-10-01T09:02:00+00:00', 6),
 ('A0000000-0000-0000-0000-000000000013', N'rehearsal.desk', NULL, 30, '2026-10-01T09:03:00+00:00', 3),
 ('A0000000-0000-0000-0000-000000000014', N'rehearsal.dentist', NULL, 30, '2026-10-01T09:04:00+00:00', 0);
-- Staff profiles (L101: legacy display names, unique at the baseline, kept unchanged).
INSERT INTO StaffProfiles (Id, UserAccountId, DisplayName, CreatedAtUtc, JobTitle) VALUES
 ('A0000000-0000-0000-0000-000000000022', 'A0000000-0000-0000-0000-000000000012', N'Morgan Example', '2026-10-01T09:02:30+00:00', N'Office manager'),
 ('A0000000-0000-0000-0000-000000000023', 'A0000000-0000-0000-0000-000000000013', N'Riley Sample', '2026-10-01T09:03:30+00:00', NULL),
 ('A0000000-0000-0000-0000-000000000024', 'A0000000-0000-0000-0000-000000000014', N'Dr. Casey Placeholder', '2026-10-01T09:04:30+00:00', N'Dentist');
INSERT INTO ProviderProfiles (Id, StaffProfileId, Specialty, CreatedAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000034', 'A0000000-0000-0000-0000-000000000024', N'General dentistry', '2026-10-01T09:05:00+00:00');

-- Patients (L050: an MRN for every patient, from its creation second; Sex and State normalised where the map knows the value, with a SystemNormalized history
-- row; an unknown value ("M") left as it was). Distinct creation seconds, so each expected MRN is exactly that second count.
INSERT INTO Patients (Id, FirstName, LastName, DateOfBirth, Sex, Phone, AddressLine1, City, State, PostalCode, DuplicateKey, CreatedByUserId, CreatedAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000101', N'Avery', N'Testperson', '1980-02-03', N'female', N'555-010-0101', N'10 Sample St', N'Austin', N'Texas', N'78701', N'testperson|avery|1980-02-03', 'A0000000-0000-0000-0000-000000000013', '2026-10-02T10:00:01+00:00'),
 ('A0000000-0000-0000-0000-000000000102', N'Blake', N'Exampleton', '1975-07-08', N'M', N'555-010-0102', N'11 Sample St', N'Austin', N'tx', N'78702', N'exampleton|blake|1975-07-08', 'A0000000-0000-0000-0000-000000000013', '2026-10-02T10:00:02+00:00'),
 ('A0000000-0000-0000-0000-000000000103', N'Cameron', N'Fixture', '1990-11-12', NULL, N'555-010-0103', N'12 Sample St', N'San Diego', N'CA', N'92101', N'fixture|cameron|1990-11-12', 'A0000000-0000-0000-0000-000000000013', '2026-10-02T10:00:03+00:00');

-- Appointments (L106, L111, L116: existing rows unchanged by the widened checks, the reminder and late/no-show columns). One past and completed visit, one future.
INSERT INTO Appointments (Id, PatientId, ProviderProfileId, OperatoryId, AppointmentTypeId, StartUtc, EndUtc, DurationMinutes, Status, CreatedAtUtc, CreatedByUserId, FlowState, FlowChangedAtUtc, FlowChangedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000201', 'A0000000-0000-0000-0000-000000000101', 'A0000000-0000-0000-0000-000000000034', 'A0000000-0000-0000-0000-000000000003', 'A0000000-0000-0000-0000-000000000004',
  '2026-10-05T15:00:00+00:00', '2026-10-05T15:30:00+00:00', 30, N'Scheduled', '2026-10-02T11:00:00+00:00', 'A0000000-0000-0000-0000-000000000013', N'Completed', '2026-10-05T15:35:00+00:00', 'A0000000-0000-0000-0000-000000000013'),
 ('A0000000-0000-0000-0000-000000000202', 'A0000000-0000-0000-0000-000000000102', 'A0000000-0000-0000-0000-000000000034', 'A0000000-0000-0000-0000-000000000003', 'A0000000-0000-0000-0000-000000000004',
  '2027-03-01T15:00:00+00:00', '2027-03-01T15:30:00+00:00', 30, N'Scheduled', '2026-10-02T11:05:00+00:00', 'A0000000-0000-0000-0000-000000000013', N'Scheduled', NULL, NULL);
INSERT INTO AppointmentEvents (Id, AppointmentId, EventType, ActorUserId, OccurredAtUtc, Detail) VALUES
 ('A0000000-0000-0000-0000-000000000211', 'A0000000-0000-0000-0000-000000000201', N'Created', 'A0000000-0000-0000-0000-000000000013', '2026-10-02T11:00:00+00:00', NULL),
 ('A0000000-0000-0000-0000-000000000212', 'A0000000-0000-0000-0000-000000000202', N'Created', 'A0000000-0000-0000-0000-000000000013', '2026-10-02T11:05:00+00:00', NULL);
-- Blocked time without a calendar label (L027: the label column added later stays empty, so its guarded Down 51286 does not refuse).
INSERT INTO ProviderBlockedTimes (Id, ProviderProfileId, StartUtc, EndUtc, Reason, CreatedAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000221', 'A0000000-0000-0000-0000-000000000034', '2027-03-02T12:00:00+00:00', '2027-03-02T13:00:00+00:00', N'Staff meeting', '2026-10-02T12:00:00+00:00');

-- An open manual follow-up task with history (L042: open legacy follow-up tasks; P24: history rows recorded before the order sequence existed).
INSERT INTO FollowUpTasks (Id, PatientId, AssigneeUserId, Title, Note, DueAtUtc, Status, CreatedByUserId, CreatedAtUtc, Kind, Priority) VALUES
 ('A0000000-0000-0000-0000-000000000301', 'A0000000-0000-0000-0000-000000000101', 'A0000000-0000-0000-0000-000000000013', N'Call about the next cleaning', NULL,
  '2026-10-20T15:00:00+00:00', N'Open', 'A0000000-0000-0000-0000-000000000013', '2026-10-06T09:00:00+00:00', N'Manual', N'Normal');
INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail) VALUES
 ('A0000000-0000-0000-0000-000000000311', 'A0000000-0000-0000-0000-000000000301', N'Created', 'A0000000-0000-0000-0000-000000000013', '2026-10-06T09:00:00+00:00', NULL),
 ('A0000000-0000-0000-0000-000000000312', 'A0000000-0000-0000-0000-000000000301', N'Edited', 'A0000000-0000-0000-0000-000000000013', '2026-10-06T09:05:00+00:00', N'Due date moved'),
 ('A0000000-0000-0000-0000-000000000313', 'A0000000-0000-0000-0000-000000000301', N'Edited', 'A0000000-0000-0000-0000-000000000013', '2026-10-06T09:05:00+00:00', N'Same-second edit');

-- Notifications for the follow-up (L078: unread, read and hidden rows kept exactly; L111/L116: existing notifications unchanged).
INSERT INTO Notifications (Id, RecipientUserId, Kind, Priority, RelatedPatientId, SourceKey, CreatedAtUtc, ReadAtUtc, DeletedAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000401', 'A0000000-0000-0000-0000-000000000013', N'followup.due', N'Normal', 'A0000000-0000-0000-0000-000000000101', N'followup:a0000000000000000000000000000301:1', '2026-10-20T15:00:00+00:00', NULL, NULL),
 ('A0000000-0000-0000-0000-000000000402', 'A0000000-0000-0000-0000-000000000012', N'followup.due', N'Normal', 'A0000000-0000-0000-0000-000000000101', N'followup:a0000000000000000000000000000301:2', '2026-10-20T15:00:00+00:00', '2026-10-20T16:00:00+00:00', NULL),
 ('A0000000-0000-0000-0000-000000000403', 'A0000000-0000-0000-0000-000000000014', N'followup.due', N'Normal', 'A0000000-0000-0000-0000-000000000101', N'followup:a0000000000000000000000000000301:3', '2026-10-20T15:00:00+00:00', '2026-10-20T16:00:00+00:00', '2026-10-21T08:00:00+00:00');

-- Audit rows (L079: EntityType/EventType narrowed to nvarchar(100) keep every stored value).
INSERT INTO AuditLogEntries (Id, EventType, TargetUserAccountId, PerformedByUserAccountId, Details, TimestampUtc, CorrelationId, EntityType, Reason) VALUES
 ('A0000000-0000-0000-0000-000000000501', N'LoginSucceeded', 'A0000000-0000-0000-0000-000000000013', 'A0000000-0000-0000-0000-000000000013', N'Signed in.', '2026-10-02T08:59:00+00:00', NULL, N'UserAccount', NULL),
 ('A0000000-0000-0000-0000-000000000502', N'PatientCreated', 'A0000000-0000-0000-0000-000000000013', 'A0000000-0000-0000-0000-000000000013', N'Patient record created.', '2026-10-02T10:00:01+00:00', 'A0000000-0000-0000-0000-0000000005A2', N'Patient', NULL),
 ('A0000000-0000-0000-0000-000000000503', N'RecallPlanChanged', 'A0000000-0000-0000-0000-000000000014', 'A0000000-0000-0000-0000-000000000014', N'Recall interval set.', '2026-10-05T15:40:00+00:00', NULL, N'PatientRecallPlan', N'Routine six-month recall');

-- A legacy treatment-plan item marked "Scheduled" before ALV-N023, with the closed old-format unscheduled-treatment task (L042, ALV-N023 brief 4.4 path 1:
-- "upgrade writes nothing"; the v2 follow-up is the recall job's work afterwards, proven in S2-B UnscheduledTreatmentJobTests). Rows as the product wrote
-- them then: a draft encounter with an active diagnosis, a local procedure with its first version, a proposed plan, one item, two state rows (Accepted then
-- Scheduled with a planned date) and the system task keyed unscheduled:{item:N}:1, closed by the system when the item was scheduled.
INSERT INTO Encounters (Id, PatientId, AppointmentId, EncounterAtUtc, Status, CreatedAtUtc, CreatedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000501', 'A0000000-0000-0000-0000-000000000101', NULL, '2026-10-05T15:05:00+00:00', N'Draft', '2026-10-05T15:05:00+00:00', 'A0000000-0000-0000-0000-000000000014');
INSERT INTO Diagnoses (Id, PatientId, EncounterId, IdempotencyKey, Label, ToothKey, Status, CreatedAtUtc, CreatedByUserId, Source) VALUES
 ('A0000000-0000-0000-0000-000000000502', 'A0000000-0000-0000-0000-000000000101', 'A0000000-0000-0000-0000-000000000501', N'rehearsal-dx-1', N'Fractured cusp', N'36', N'Active', '2026-10-05T15:10:00+00:00', 'A0000000-0000-0000-0000-000000000014', N'Manual');
INSERT INTO ProcedureDefinitions (Id, CodeSystem, Code, IsActive, CurrentVersionNumber, CreatedAtUtc, CreatedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000503', N'Local', N'RH-CROWN', 1, 1, '2026-10-01T09:00:00+00:00', 'A0000000-0000-0000-0000-000000000012');
INSERT INTO ProcedureVersions (Id, ProcedureId, VersionNumber, Description, Category, Scope, Dentition, Fee, EffectiveFrom, CreatedByUserId, CreatedAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000504', 'A0000000-0000-0000-0000-000000000503', 1, N'Rehearsal crown', N'Other', N'Tooth', N'Permanent', 850.00, '2026-10-01', 'A0000000-0000-0000-0000-000000000012', '2026-10-01T09:00:00+00:00');
INSERT INTO ProcedureEvents (Id, ProcedureId, EventNumber, ChangeType, VersionNumber, ActorUserId, OccurredAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000505', 'A0000000-0000-0000-0000-000000000503', 1, N'Created', 1, 'A0000000-0000-0000-0000-000000000012', '2026-10-01T09:00:00+00:00');
INSERT INTO TreatmentPlans (Id, PatientId, IdempotencyKey, Title, Status, CreatedAtUtc, CreatedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000506', 'A0000000-0000-0000-0000-000000000101', N'rehearsal-plan-1', N'Restore lower left', N'Proposed', '2026-10-05T15:20:00+00:00', 'A0000000-0000-0000-0000-000000000014');
INSERT INTO TreatmentPlanItems (Id, PlanId, PatientId, ItemNumber, IdempotencyKey, DiagnosisId, ProcedureId, ProcedureVersionId, ToothKey, Fee, CreatedAtUtc, CreatedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000507', 'A0000000-0000-0000-0000-000000000506', 'A0000000-0000-0000-0000-000000000101', 1, N'item-1', 'A0000000-0000-0000-0000-000000000502',
  'A0000000-0000-0000-0000-000000000503', 'A0000000-0000-0000-0000-000000000504', N'36', 850.00, '2026-10-05T15:20:00+00:00', 'A0000000-0000-0000-0000-000000000014');
INSERT INTO TreatmentPlanItemStates (Id, PlanId, PatientId, ItemId, Sequence, Acceptance, Scheduling, Completion, PlannedDate, RevisionNumber, RecordedByUserId, RecordedAtUtc) VALUES
 ('A0000000-0000-0000-0000-000000000508', 'A0000000-0000-0000-0000-000000000506', 'A0000000-0000-0000-0000-000000000101', 'A0000000-0000-0000-0000-000000000507', 1, N'Accepted', N'Unscheduled', N'NotStarted', NULL, 1, 'A0000000-0000-0000-0000-000000000013', '2026-10-06T10:00:00+00:00'),
 ('A0000000-0000-0000-0000-000000000509', 'A0000000-0000-0000-0000-000000000506', 'A0000000-0000-0000-0000-000000000101', 'A0000000-0000-0000-0000-000000000507', 2, N'Accepted', N'Scheduled', N'NotStarted', '2026-11-10', 1, 'A0000000-0000-0000-0000-000000000013', '2026-10-08T10:00:00+00:00');
INSERT INTO FollowUpTasks (Id, PatientId, AssigneeUserId, Title, Note, DueAtUtc, Status, CreatedByUserId, CreatedAtUtc, ClosedAtUtc, ClosedByUserId, ClosureNote, ClosedBySystem, Kind, Priority, SourceKey, SourcePlanItemId) VALUES
 ('A0000000-0000-0000-0000-000000000302', 'A0000000-0000-0000-0000-000000000101', NULL, N'Accepted treatment is not scheduled', N'Accepted treatment (state 1) not yet scheduled',
  '2026-10-11T10:00:00+00:00', N'Completed', NULL, '2026-10-06T10:05:00+00:00', '2026-10-08T10:05:00+00:00', NULL, N'The treatment has been scheduled.', 1,
  N'UnscheduledTreatment', N'Normal', N'unscheduled:a0000000000000000000000000000507:1', 'A0000000-0000-0000-0000-000000000507');
INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail) VALUES
 ('A0000000-0000-0000-0000-000000000314', 'A0000000-0000-0000-0000-000000000302', N'SystemCreated', NULL, '2026-10-06T10:05:00+00:00', NULL),
 ('A0000000-0000-0000-0000-000000000315', 'A0000000-0000-0000-0000-000000000302', N'SystemClosed', NULL, '2026-10-08T10:05:00+00:00', N'The treatment has been scheduled.');

-- Billing (L046: two receipts already issued for one payment stay as they are; the later replacement rule applies only to new receipts).
INSERT INTO BillingAccounts (Id, PatientId, CreatedAtUtc, CreatedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000601', 'A0000000-0000-0000-0000-000000000101', '2026-10-05T15:36:00+00:00', 'A0000000-0000-0000-0000-000000000013');
-- A balance carried over from the previous system (an adjustment: a charge needs a treatment-plan item), then a payment of it (51126 refuses a payment
-- that would leave the account negative).
INSERT INTO BillingEntries (Id, AccountId, PatientId, EntryNumber, Kind, Amount, Reason, IdempotencyKey, RecordedAtUtc, RecordedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000610', 'A0000000-0000-0000-0000-000000000601', 'A0000000-0000-0000-0000-000000000101', 1, N'Adjustment', 40.00, N'Balance carried over from the previous system', N'rehearsal-opening-balance', '2026-10-05T15:36:30+00:00', 'A0000000-0000-0000-0000-000000000013');
INSERT INTO BillingEntries (Id, AccountId, PatientId, EntryNumber, Kind, Amount, PaymentMethod, PaymentMethodId, PaidByPatientId, IdempotencyKey, RecordedAtUtc, RecordedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000611', 'A0000000-0000-0000-0000-000000000601', 'A0000000-0000-0000-0000-000000000101', 2, N'Payment', -40.00, N'Card', 'B1100000-0000-0000-0000-000000000003', 'A0000000-0000-0000-0000-000000000101', N'rehearsal-payment-1', '2026-10-05T15:37:00+00:00', 'A0000000-0000-0000-0000-000000000013');
INSERT INTO FinancialDocuments (Id, AccountId, PatientId, DocumentType, DocumentNumber, PaymentEntryId, AsOfEntryNumber, AsOfAllocationNumber, AsOfReleaseNumber, AsOfResponsibilitySequence, AsOfUtc, TemplateVersion, ContentHash, EnvelopeJson, IdempotencyKey, CorrelationId, IssuedAtUtc, IssuedByUserId) VALUES
 ('A0000000-0000-0000-0000-000000000621', 'A0000000-0000-0000-0000-000000000601', 'A0000000-0000-0000-0000-000000000101', N'Receipt', 1, 'A0000000-0000-0000-0000-000000000611', 2, 0, 0, 0, '2026-10-05T15:37:30+00:00', 1,
  '1111111111111111111111111111111111111111111111111111111111111111', N'{"kind":"receipt","rehearsal":1}', N'rehearsal-receipt-1', 'A0000000-0000-0000-0000-0000000006C1', '2026-10-05T15:37:30+00:00', 'A0000000-0000-0000-0000-000000000013'),
 ('A0000000-0000-0000-0000-000000000622', 'A0000000-0000-0000-0000-000000000601', 'A0000000-0000-0000-0000-000000000101', N'Receipt', 2, 'A0000000-0000-0000-0000-000000000611', 2, 0, 0, 0, '2026-10-05T15:38:00+00:00', 1,
  '2222222222222222222222222222222222222222222222222222222222222222', N'{"kind":"receipt","rehearsal":2}', N'rehearsal-receipt-2', 'A0000000-0000-0000-0000-0000000006C2', '2026-10-05T15:38:00+00:00', 'A0000000-0000-0000-0000-000000000013');

COMMIT TRANSACTION;
SELECT 'PHASE A OK';
