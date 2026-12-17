-- ALV-N028 S2-G step 6b: one record of real use after the upgrade, on the restored copy only. The Deployment Administrator gives the practice manager the
-- sign-in presentation permission, written as AccountPermissions.GrantAsync writes it (the grant row and its audit row, AccountPermissionGranted).
-- This is the data AddLoginPresentation's Down protects: with a grant present its guard refuses the rollback with 51276 (expectations G-rehearsal.json).
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
INSERT INTO AccountPermissionGrants (Id, UserAccountId, Permission, GrantedByUserAccountId, GrantedAtUtc)
VALUES ('C0000000-0000-0000-0000-000000000701', 'A0000000-0000-0000-0000-000000000012', N'ManageLoginPresentation', 'A0000000-0000-0000-0000-000000000011', '2026-12-14T09:00:00+00:00');
INSERT INTO AuditLogEntries (Id, EventType, TargetUserAccountId, PerformedByUserAccountId, Details, TimestampUtc, EntityType)
VALUES ('C0000000-0000-0000-0000-000000000702', N'AccountPermissionGranted', 'A0000000-0000-0000-0000-000000000012', 'A0000000-0000-0000-0000-000000000011',
        N'Account permission ManageLoginPresentation granted to ''rehearsal.manager''.', '2026-12-14T09:00:00+00:00', N'UserAccount');
COMMIT TRANSACTION;
SELECT 'HEAD USE OK';
