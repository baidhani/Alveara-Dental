namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// STORY-001's audit trail: "All account and role changes are audited with user and timestamp."
/// Written in the same database transaction as the account/role change it records, so an audit
/// write can never silently fail separately from the change it documents — either both persist
/// or neither does.
/// </summary>
public class AuditLogEntry
{
    public Guid Id { get; set; }
    public required string EventType { get; set; }
    public Guid TargetUserAccountId { get; set; }

    // The account that performed the action. Null for a self-service action with no distinct
    // actor yet (e.g. a brand-new registration), never omitted for an actual admin-performed
    // change.
    public Guid? PerformedByUserAccountId { get; set; }

    public required string Details { get; set; }
    public DateTimeOffset TimestampUtc { get; set; }

    // ALV-002-C01 additions: this table is the concrete storage behind the shared
    // Architecture/Auditing/AuditService, not just Identity's own audit trail. TargetUserAccountId
    // is kept (not renamed) so STORY-002's existing tests/queries against it are untouched, but
    // EntityType now names what kind of thing it identifies - every write through this story
    // onward sets it explicitly; historical STORY-001/ALV-001-C01 rows predate the column and are
    // simply null, which is honest (they really do predate this metadata) rather than backfilled
    // with a guess.
    public string? EntityType { get; set; }

    /// <summary>Free-text business reason/context for the action, when the caller supplied one -
    /// distinct from <see cref="Details"/>, which is a fixed, code-generated summary.</summary>
    public string? Reason { get; set; }

    /// <summary>Links this entry to other events/requests that resulted from the same logical
    /// operation (e.g. a multi-step workflow, or a retried/idempotent command).</summary>
    public Guid? CorrelationId { get; set; }
}

public static class AuditEventTypes
{
    public const string AccountRegistered = "AccountRegistered";
    public const string LoginSucceeded = "LoginSucceeded";
    public const string LoginFailed = "LoginFailed";
    public const string AccountLockedOut = "AccountLockedOut";
    public const string RoleChanged = "RoleChanged";

    // STORY-017: a patient record merged into another (one entry for each of the two records, sharing the lineage id as the correlation id).
    public const string PatientMerged = "PatientMerged";
    public const string PatientUnmerged = "PatientUnmerged";

    // STORY-018: a patient's record exported to a file, imported from one, and an import file that was rejected or refused. Details carry ids, counts and codes, never names or contact data.
    public const string PatientExported = "PatientExported";
    public const string PatientImported = "PatientImported";
    public const string PatientImportRejected = "PatientImportRejected";

    // ALV-018-C01: an export package for one patient or for all patients, a readable record on its own, and an export that failed. Details carry ids, counts, sizes and codes, never a name, a contact detail or a value from a record.
    public const string PatientDataPackageExported = "PatientDataPackageExported";
    public const string AllPatientDataPackageExported = "AllPatientDataPackageExported";
    public const string PatientReadableRecordExported = "PatientReadableRecordExported";
    public const string DataExportFailed = "DataExportFailed";

    // ALV-018-C02: a bulk import file accepted into a batch, and one refused. Details carry ids, counts, sizes, hashes and codes, never a value from the file.
    public const string ImportBatchCreated = "ImportBatchCreated";
    public const string ImportFileRejected = "ImportFileRejected";
    public const string ImportMappingSaved = "ImportMappingSaved";
    public const string ImportDryRunCompleted = "ImportDryRunCompleted";
    public const string ImportRowDecided = "ImportRowDecided";
    public const string ImportCommitStarted = "ImportCommitStarted";
    public const string ImportCommitCompleted = "ImportCommitCompleted";
    public const string ImportCommitRefused = "ImportCommitRefused";
    public const string ImportCommitRetried = "ImportCommitRetried";
    public const string ImportFilesSwept = "ImportFilesSwept";

    // ALV-N006: a report was run or its supporting records were listed. Details carry the report id, the length of the range and counts, never a patient or a filter value other than ids.
    public const string ReportViewed = "ReportViewed";

    // ALV-N006 slice 7: a report was taken away as a CSV file. Details carry the report id, the length of the range and the number of lines, never a value.
    public const string ReportExported = "ReportExported";

    // ALV-N006 slice 5b: a baseline period was measured and stored. Details carry the period and the number of metrics, never the baseline's name.
    public const string ReportBaselineSet = "ReportBaselineSet";

    // ALV-017-C01: a suggested pair dismissed as not a duplicate, and restored (one entry for each of the two records, sharing the dismissal id as the correlation id).
    public const string PatientDuplicateDismissed = "PatientDuplicateDismissed";
    public const string PatientDuplicateRestored = "PatientDuplicateRestored";

    // ALV-001-C01 additions.
    public const string AccountEnabled = "AccountEnabled";
    public const string AccountDisabled = "AccountDisabled";
    public const string MfaEnabled = "MfaEnabled";
    public const string PasswordResetIssued = "PasswordResetIssued";
    public const string PasswordReset = "PasswordReset";
    public const string SessionsRevoked = "SessionsRevoked";

    // ALV-001-C01 R02 additions (review findings 01/02/04): the MFA lifecycle now has its own
    // distinct, fully-audited events. PasswordVerifiedMfaPending replaces the R01 mistake of
    // recording LoginSucceeded before the second factor was actually verified.
    public const string PasswordVerifiedMfaPending = "PasswordVerifiedMfaPending";
    public const string MfaChallengeSucceeded = "MfaChallengeSucceeded";
    public const string MfaChallengeFailed = "MfaChallengeFailed";
    public const string MfaRecoveryCodeUsed = "MfaRecoveryCodeUsed";
    public const string MfaEnrollmentStarted = "MfaEnrollmentStarted";
    public const string MfaReplacementStarted = "MfaReplacementStarted";
    public const string MfaReplaced = "MfaReplaced";
    public const string SessionTimeoutChanged = "SessionTimeoutChanged";

    // ALV-001-C01 R03 addition (review finding ALV-001-C01-R02-02): the MFA-replacement
    // step-up password check now shares the login lockout boundary; its own failures get a
    // distinct event type so an audit reader can tell a step-up failure from an actual login
    // failure, even though both count toward (and can trigger) the same account lockout.
    public const string MfaStepUpFailed = "MfaStepUpFailed";

    // ALV-001-C01 R04 addition (review finding ALV-001-C01-R03-02): a privacy-safe event for a
    // challenge that could not be consumed because it was already consumed (replayed), expired,
    // or revoked - never logs the token or code, and is indistinguishable across those three
    // causes in its own right, matching the public-facing exception's own refusal to disclose why.
    public const string MfaChallengeReplayRejected = "MfaChallengeReplayRejected";

    // ALV-N004: a wrong current password on a sensitive administrative step-up (backup/recovery).
    public const string SensitiveActionStepUpFailed = "SensitiveActionStepUpFailed";

    // ALV-N015: operational messages and notifications. Every one carries ids, counts and codes only: never a message subject or body, a patient name or a file name.
    public const string MessageSent = "MessageSent";
    public const string MessageRead = "MessageRead";
    public const string NotificationsCleared = "NotificationsCleared";
    // ALV-N027 slice 5 Part B (Addendum 03): one notice hidden from, or shown again in, the person's own list. Ids only.
    public const string NotificationHidden = "NotificationHidden";
    public const string NotificationUnhidden = "NotificationUnhidden";
    public const string MessageBreakGlassAttempted = "MessageBreakGlassAttempted";
    public const string MessageBreakGlassSucceeded = "MessageBreakGlassSucceeded";
    public const string AccountActionRefused = "AccountActionRefused";
    public const string PermissionGranted = "PermissionGranted";
    public const string PermissionRevoked = "PermissionRevoked";
    public const string PermissionReverted = "PermissionReverted";
    public const string DelegationChanged = "DelegationChanged";

    // STORY-009: follow-up tasks. The entry names ids only, never the title or note.
    public const string FollowUpCreated = "FollowUpCreated";
    public const string FollowUpChanged = "FollowUpChanged";
    public const string FollowUpCompleted = "FollowUpCompleted";
    public const string FollowUpCancelled = "FollowUpCancelled";
    public const string FollowUpReminderSent = "FollowUpReminderSent";

    // ALV-009-C01: who owns a follow-up and how urgent it is, and the recall settings. Ids and numbers only.
    public const string FollowUpAssigned = "FollowUpAssigned";
    public const string FollowUpPriorityChanged = "FollowUpPriorityChanged";
    public const string RecallSettingsChanged = "RecallSettingsChanged";
    public const string RecallPlanChanged = "RecallPlanChanged";
    public const string RecallPlanReset = "RecallPlanReset";

    // ALV-009-C02: outside parties, referral and lab cases and their attachments. Ids and status names only, never a reason, title or note.
    public const string ExternalPartyCreated = "ExternalPartyCreated";
    public const string ExternalPartyChanged = "ExternalPartyChanged";
    public const string ReferralCaseCreated = "ReferralCaseCreated";
    public const string ReferralCaseChanged = "ReferralCaseChanged";
    public const string ReferralCaseStatusChanged = "ReferralCaseStatusChanged";
    public const string LabCaseCreated = "LabCaseCreated";
    public const string LabCaseChanged = "LabCaseChanged";
    public const string LabCaseStatusChanged = "LabCaseStatusChanged";
    public const string CaseDocumentLinked = "CaseDocumentLinked";
    public const string CaseDocumentUnlinked = "CaseDocumentUnlinked";
    public const string PermissionPolicyInvalidRowDetected = "PermissionPolicyInvalidRowDetected";
    public const string InvalidPolicyRowRemoved = "InvalidPolicyRowRemoved";
    public const string MessageBreakGlassRefused = "MessageBreakGlassRefused";

    // ALV-N030: first-run setup, staff-member creation, forced password change and the Practice Owner. Never a token, a password or a username tried.
    public const string SetupTokenIssued = "SetupTokenIssued";
    public const string SetupTokenRejected = "SetupTokenRejected";
    public const string RecoveryTokenIssued = "RecoveryTokenIssued";                         // ALV-N030-C01 (brief 18.6): expiry only, never the token
    public const string RecoveryTokenRejected = "RecoveryTokenRejected";                     // the fifth failure voided a recovery token
    public const string DeploymentAdministratorRecovered = "DeploymentAdministratorRecovered";   // ids only; never the token, the username tried or the password
    public const string DeploymentAdministratorCreated = "DeploymentAdministratorCreated";
    public const string DeploymentAdministratorAssigned = "DeploymentAdministratorAssigned";   // written only by the upgrade migration (exactly one profile-less Administrator)
    public const string StaffMemberCreated = "StaffMemberCreated";
    public const string TemporaryPasswordIssued = "TemporaryPasswordIssued";
    public const string TemporaryPasswordExpired = "TemporaryPasswordExpired";     // ALV-N027 (U-047): a correct but expired temporary password was refused
    public const string TemporaryPasswordReissued = "TemporaryPasswordReissued";   // ALV-N027 (Amendment A2): actor, target and time only; never the value
    public const string PasswordChanged = "PasswordChanged";
    public const string PasswordChangeRequiredRefusal = "PasswordChangeRequiredRefusal";
    public const string MfaEnrollmentRequiredRefusal = "MfaEnrollmentRequiredRefusal";   // ALV-N030-C02 (brief 19.5 item 4): one row per session
    public const string PracticeOwnerDesignated = "PracticeOwnerDesignated";
    public const string PracticeOwnerTransferred = "PracticeOwnerTransferred";
    public const string PracticeOwnerInvariantViolation = "PracticeOwnerInvariantViolation";   // ALV-N030-C01 (brief 18.7): written by OwnerInvariantAudit only   // ALV-N030-C01 (brief 18.5); details hold ids only

    // ALV-N033 (brief 4.4, 5.2-5.4): administrator-assisted MFA recovery. Details hold ids, codes from closed lists, counts and times; never a password, an
    // authenticator code, a recovery code or a handoff code.
    public const string MfaResetByAdministrator = "MfaResetByAdministrator";
    public const string MfaRecoveryHandoffReissued = "MfaRecoveryHandoffReissued";
    public const string MfaRecoveryVerified = "MfaRecoveryVerified";
    public const string MfaRecoveryVerifyFailed = "MfaRecoveryVerifyFailed";
    public const string MfaRecoveryHandoffVoided = "MfaRecoveryHandoffVoided";
    public const string MfaRecoveryCompleted = "MfaRecoveryCompleted";
    public const string MfaRecoveryVerificationRequiredRefusal = "MfaRecoveryVerificationRequiredRefusal";   // one row per session, as the other gates

    // ALV-N034 (combined brief rev4, section 3): the guided Practice Setup wizard. Details hold the state and step only; refusals hold the rule and the attempted action word.
    public const string PracticeSetupStarted = "PracticeSetupStarted";
    public const string PracticeSetupResumed = "PracticeSetupResumed";
    public const string PracticeSetupFinished = "PracticeSetupFinished";
    public const string PracticeSetupDismissed = "PracticeSetupDismissed";
    public const string PracticeSetupRefused = "PracticeSetupRefused";

    // ALV-N035 (brief sections 5 and 6): staff profiles. Details hold ids, route names and changed field names only; never a phone, email, date of birth,
    // emergency contact or photo bytes (a photo is named by its SHA-256).
    public const string StaffProfileAccessRefused = "StaffProfileAccessRefused";
    public const string StaffPhotoReplaced = "StaffPhotoReplaced";
    public const string StaffPhotoRemoved = "StaffPhotoRemoved";
}
