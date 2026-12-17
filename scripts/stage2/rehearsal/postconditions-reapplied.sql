-- ALV-N028 S2-G step 6c: after the refused rollback and the reapply to head, the later-use record (head-use.sql) is still there, unchanged, once.
SET NOCOUNT ON;
DECLARE @inv TABLE (n int IDENTITY, name nvarchar(200), expected nvarchar(400), found nvarchar(400));
INSERT INTO @inv (name, expected, found) SELECT N'use.grant kept', N'1/ManageLoginPresentation/A0000000-0000-0000-0000-000000000011',
    CONCAT(COUNT(*), N'/', MAX(Permission), N'/', MAX(CONVERT(char(36), GrantedByUserAccountId))) FROM AccountPermissionGrants WHERE UserAccountId = 'A0000000-0000-0000-0000-000000000012';
INSERT INTO @inv (name, expected, found) SELECT N'use.grant is the only grant', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM AccountPermissionGrants;
INSERT INTO @inv (name, expected, found) SELECT N'use.audit kept', N'1', CONVERT(nvarchar(10), COUNT(*)) FROM AuditLogEntries WHERE Id = 'C0000000-0000-0000-0000-000000000702' AND EventType = N'AccountPermissionGranted' AND EntityType = N'UserAccount';
SELECT CONCAT(N'INV|', name, N'|', expected, N'|', ISNULL(found, N'(no row)')) FROM @inv ORDER BY n;
