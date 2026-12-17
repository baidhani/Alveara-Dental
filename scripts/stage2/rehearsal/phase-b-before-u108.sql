-- ALV-N028 S2-G phase B, run at 20261211161237_AddLateArrivalAndNoShow: the last migration before the three preflight migrations (P29, P34).
-- A staff member added through the ALV-N035 create flow before U-108 existed: the profile carries the ALV-N035 fields (derived display name, names, private
-- contact fields) and the account a temporary password that must be changed, as StaffMemberService wrote it then. The request fingerprint column does not
-- exist yet, so after AddStaffCreateRequestHash this profile's CreateRequestHash is NULL: a replay of its save key is refused as unverifiable (U-108, 409).
-- Synthetic data only; nothing is disabled. The display name is not shared with anyone (so the ALV-N035 Down guard 51320 has nothing to refuse).
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
INSERT INTO UserAccounts (Id, Username, PasswordHash, SessionTimeoutMinutes, CreatedAtUtc, Role, AccountKind, MustChangePassword, MustEnrollMfa, TemporaryPasswordExpiresAtUtc) VALUES
 ('B0000000-0000-0000-0000-000000000015', N'rehearsal.hygienist', NULL, 30, '2026-12-11T20:00:00+00:00', 1, 0, 1, 0, '2026-12-21T20:00:00+00:00');
INSERT INTO StaffProfiles (Id, UserAccountId, DisplayName, DisplayNameDerived, FirstName, MiddleInitial, LastName, JobTitle, IsActive, CreatedAtUtc, DateOfBirth, Email, Phone,
  EmergencyContactName, EmergencyContactPhone, EmergencyContactRelationship) VALUES
 ('B0000000-0000-0000-0000-000000000025', 'B0000000-0000-0000-0000-000000000015', N'Jordan Q. Specimen', 1, N'Jordan', N'Q', N'Specimen', N'Hygienist', 1, '2026-12-11T20:00:00+00:00',
  '1992-04-05', N'jordan.specimen@example.invalid', N'555-010-0115', N'Pat Specimen', N'555-010-0116', N'Sibling');
COMMIT TRANSACTION;
SELECT 'PHASE B OK';
