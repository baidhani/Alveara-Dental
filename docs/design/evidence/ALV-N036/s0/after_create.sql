CREATE TABLE [AppointmentTypes] (
    [Id] uniqueidentifier NOT NULL,
    [Name] nvarchar(120) NOT NULL,
    [DefaultDurationMinutes] int NOT NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_AppointmentTypes] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [AuditLogEntries] (
    [Id] uniqueidentifier NOT NULL,
    [EventType] nvarchar(100) NOT NULL,
    [TargetUserAccountId] uniqueidentifier NOT NULL,
    [PerformedByUserAccountId] uniqueidentifier NULL,
    [Details] nvarchar(max) NOT NULL,
    [TimestampUtc] datetimeoffset NOT NULL,
    [EntityType] nvarchar(100) NULL,
    [Reason] nvarchar(max) NULL,
    [CorrelationId] uniqueidentifier NULL,
    CONSTRAINT [PK_AuditLogEntries] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [AuditSessions] (
    [SessionId] uniqueidentifier NOT NULL,
    [UserId] uniqueidentifier NOT NULL,
    [IssuedAtUtc] datetimeoffset NOT NULL,
    [ExpiresAtUtc] datetimeoffset NOT NULL,
    [EndedAtUtc] datetimeoffset NULL,
    [EndKind] nvarchar(20) NULL,
    [EndAuditWritten] bit NOT NULL,
    CONSTRAINT [PK_AuditSessions] PRIMARY KEY ([SessionId])
);
GO


CREATE TABLE [BackgroundJobEffectReceipts] (
    [JobId] uniqueidentifier NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_BackgroundJobEffectReceipts] PRIMARY KEY ([JobId])
);
GO


CREATE TABLE [BackgroundJobs] (
    [Id] uniqueidentifier NOT NULL,
    [IdempotencyKey] nvarchar(450) NOT NULL,
    [JobType] nvarchar(max) NOT NULL,
    [PayloadJson] nvarchar(max) NULL,
    [Status] int NOT NULL,
    [AttemptCount] int NOT NULL,
    [MaxAttempts] int NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [StartedAtUtc] datetimeoffset NULL,
    [CompletedAtUtc] datetimeoffset NULL,
    [LastError] nvarchar(max) NULL,
    CONSTRAINT [PK_BackgroundJobs] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [BackupNotifications] (
    [Id] uniqueidentifier NOT NULL,
    [BackupRecordId] uniqueidentifier NULL,
    [Kind] nvarchar(60) NOT NULL,
    [Message] nvarchar(1000) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [Delivery] nvarchar(20) NOT NULL,
    [DeliveryFailureCode] nvarchar(60) NULL,
    CONSTRAINT [PK_BackupNotifications] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [BackupRecords] (
    [Id] uniqueidentifier NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Status] nvarchar(20) NOT NULL,
    [IdempotencyKey] nvarchar(200) NOT NULL,
    [StartedAtUtc] datetimeoffset NOT NULL,
    [CompletedAtUtc] datetimeoffset NULL,
    [InitiatedByUserAccountId] uniqueidentifier NULL,
    [DestinationDirectory] nvarchar(500) NULL,
    [FileName] nvarchar(200) NULL,
    [SizeBytes] bigint NULL,
    [Sha256] nvarchar(64) NULL,
    [IncludedAssetClasses] nvarchar(200) NULL,
    [SchemaMigration] nvarchar(200) NULL,
    [AppVersion] nvarchar(100) NULL,
    [RecoveryKeyFingerprint] nvarchar(64) NULL,
    [FailureCode] nvarchar(60) NULL,
    [FailureMessage] nvarchar(500) NULL,
    [VerificationStatus] nvarchar(30) NOT NULL,
    [VerifiedAtUtc] datetimeoffset NULL,
    [VerificationFailureCode] nvarchar(60) NULL,
    [RestoreProvenAtUtc] datetimeoffset NULL,
    [ArchiveDefectCode] nvarchar(max) NULL,
    [ArchiveDefectAtUtc] datetimeoffset NULL,
    CONSTRAINT [PK_BackupRecords] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [BackupSettings] (
    [Id] uniqueidentifier NOT NULL,
    [ScheduleEnabled] bit NOT NULL,
    [ScheduleIntervalHours] int NOT NULL,
    [RetentionCount] int NOT NULL,
    [DestinationDirectory] nvarchar(500) NULL,
    [RecoveryPublicKeyPem] nvarchar(max) NULL,
    [RecoveryKeyFingerprint] nvarchar(64) NULL,
    [RecoveryKeyConfiguredAtUtc] datetimeoffset NULL,
    [RequiredSuccessfulVerifications] int NOT NULL,
    [VerificationCadenceDays] int NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_BackupSettings] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [BillingPaymentMethods] (
    [Id] uniqueidentifier NOT NULL,
    [Name] nvarchar(40) NOT NULL,
    [Kind] nvarchar(10) NOT NULL,
    [IsBuiltIn] bit NOT NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_BillingPaymentMethods] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_BillingPaymentMethods_BuiltInActive] CHECK ([IsBuiltIn] = 0 OR [IsActive] = 1),
    CONSTRAINT [CK_BillingPaymentMethods_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Cash','Check','Card','Other')),
    CONSTRAINT [CK_BillingPaymentMethods_Name] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Name] COLLATE Latin1_General_BIN2) = 0)
);
GO


CREATE TABLE [BootstrapStates] (
    [Id] uniqueidentifier NOT NULL,
    [ConsumedAtUtc] datetimeoffset NOT NULL,
    [ConsumedForUsername] nvarchar(max) NOT NULL,
    CONSTRAINT [PK_BootstrapStates] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [ConditionTypes] (
    [Id] uniqueidentifier NOT NULL,
    [Code] nvarchar(32) COLLATE Latin1_General_CS_AS NOT NULL,
    [Label] nvarchar(80) NOT NULL,
    [Scope] nvarchar(10) NOT NULL,
    [AppliesTo] nvarchar(10) NOT NULL,
    [ToothEffect] nvarchar(12) NOT NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ConditionTypes] PRIMARY KEY ([Id]),
    CONSTRAINT [AK_ConditionTypes_Code] UNIQUE ([Code]),
    CONSTRAINT [CK_ConditionTypes_AppliesTo] CHECK ([AppliesTo] COLLATE Latin1_General_CS_AS IN ('Permanent','Primary','Both')),
    CONSTRAINT [CK_ConditionTypes_CodeShape] CHECK (LEN([Code]) >= 2 AND [Code] COLLATE Latin1_General_BIN NOT LIKE '%[^A-Za-z0-9]%' AND LEFT([Code], 1) COLLATE Latin1_General_BIN LIKE '[A-Z]'),
    CONSTRAINT [CK_ConditionTypes_LabelNotBlank] CHECK (LEN(LTRIM(RTRIM([Label]))) > 0),
    CONSTRAINT [CK_ConditionTypes_Scope] CHECK ([Scope] COLLATE Latin1_General_CS_AS IN ('Surface','WholeTooth')),
    CONSTRAINT [CK_ConditionTypes_ToothEffect] CHECK ([ToothEffect] COLLATE Latin1_General_CS_AS IN ('None','Absent','Replacement'))
);
GO


CREATE TABLE [DeploymentInvariants] (
    [Id] uniqueidentifier NOT NULL,
    [PracticeTimeZoneId] nvarchar(100) NOT NULL,
    [DataProtectionApplicationName] nvarchar(500) NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_DeploymentInvariants] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [DocumentCategories] (
    [Id] uniqueidentifier NOT NULL,
    [Code] nvarchar(40) NOT NULL,
    [Name] nvarchar(80) NOT NULL,
    [SortOrder] int NOT NULL,
    [IsActive] bit NOT NULL,
    [Classification] nvarchar(20) NOT NULL DEFAULT N'Clinical',
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_DocumentCategories] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DocumentCategories_Classification] CHECK ([Classification] IN (N'Clinical', N'NonClinical')),
    CONSTRAINT [CK_DocumentCategories_Code] CHECK ([Code] COLLATE Latin1_General_BIN2 NOT LIKE '%[^a-z0-9_]%' AND LEN([Code]) > 0),
    CONSTRAINT [CK_DocumentCategories_Name] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Name] COLLATE Latin1_General_BIN2) = 0)
);
GO


CREATE TABLE [DocumentEventCounter] (
    [Id] int NOT NULL,
    [LastEventNumber] bigint NOT NULL,
    CONSTRAINT [PK_DocumentEventCounter] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DocumentEventCounter_Last] CHECK ([LastEventNumber] >= 0),
    CONSTRAINT [CK_DocumentEventCounter_OneRow] CHECK ([Id] = 1)
);
GO


CREATE TABLE [FormTemplates] (
    [Id] uniqueidentifier NOT NULL,
    [Key] nvarchar(60) NOT NULL,
    [Category] nvarchar(30) NOT NULL,
    [IsActive] bit NOT NULL,
    [RequiredAtCheckIn] bit NOT NULL DEFAULT CAST(0 AS bit),
    [CurrentVersionId] uniqueidentifier NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_FormTemplates] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [Households] (
    [Id] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_Households] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [IdempotencyReceipts] (
    [Id] uniqueidentifier NOT NULL,
    [CommandType] nvarchar(450) NOT NULL,
    [IdempotencyKey] nvarchar(450) NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_IdempotencyReceipts] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [LoginThemeRotationEpochs] (
    [Id] uniqueidentifier NOT NULL,
    [StartDate] date NOT NULL,
    [Seed] binary(16) NOT NULL,
    [PrecedingKind] nvarchar(10) NULL,
    [PrecedingBundledKey] nvarchar(40) NULL,
    [PrecedingAddedImageId] uniqueidentifier NULL,
    [PrecedingDisplayMode] nvarchar(10) NULL,
    CONSTRAINT [PK_LoginThemeRotationEpochs] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_LoginThemeRotationEpochs_Preceding] CHECK (([PrecedingKind] IS NULL AND [PrecedingBundledKey] IS NULL AND [PrecedingAddedImageId] IS NULL AND [PrecedingDisplayMode] IS NULL) OR ([PrecedingDisplayMode] COLLATE Latin1_General_CS_AS IN ('Tile','Stretch','Fill') AND (([PrecedingKind] = 'Bundled' AND [PrecedingBundledKey] IS NOT NULL AND [PrecedingAddedImageId] IS NULL) OR ([PrecedingKind] = 'Added' AND [PrecedingAddedImageId] IS NOT NULL AND [PrecedingBundledKey] IS NULL)))),
    CONSTRAINT [CK_LoginThemeRotationEpochs_Seed] CHECK (DATALENGTH([Seed]) = 16)
);
GO


CREATE TABLE [MeasurementEvents] (
    [Id] uniqueidentifier NOT NULL,
    [EventName] nvarchar(max) NOT NULL,
    [SchemaVersion] int NOT NULL,
    [PropertiesJson] nvarchar(max) NOT NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_MeasurementEvents] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [MfaChallenges] (
    [Id] uniqueidentifier NOT NULL,
    [UserAccountId] uniqueidentifier NOT NULL,
    [SecurityStamp] uniqueidentifier NOT NULL,
    [ExpiresAtUtc] datetimeoffset NOT NULL,
    [ConsumedAtUtc] datetimeoffset NULL,
    CONSTRAINT [PK_MfaChallenges] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [MfaRecoveryCodes] (
    [Id] uniqueidentifier NOT NULL,
    [UserAccountId] uniqueidentifier NOT NULL,
    [CodeHash] nvarchar(max) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [UsedAtUtc] datetimeoffset NULL,
    [IsPending] bit NOT NULL,
    CONSTRAINT [PK_MfaRecoveryCodes] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [NoteTemplates] (
    [Id] uniqueidentifier NOT NULL,
    [Name] nvarchar(120) NOT NULL,
    [Description] nvarchar(500) NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_NoteTemplates] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_NoteTemplates_NameNotBlank] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0)
);
GO


CREATE TABLE [NotificationCursors] (
    [Source] nvarchar(40) NOT NULL,
    [LastEventNumber] bigint NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_NotificationCursors] PRIMARY KEY ([Source]),
    CONSTRAINT [CK_NotificationCursors_Last] CHECK ([LastEventNumber] >= 0),
    CONSTRAINT [CK_NotificationCursors_Source] CHECK ([Source] COLLATE Latin1_General_CS_AS IN ('DocumentEvents'))
);
GO


CREATE TABLE [PasswordResetTokens] (
    [Id] uniqueidentifier NOT NULL,
    [UserAccountId] uniqueidentifier NOT NULL,
    [TokenHash] nvarchar(max) NOT NULL,
    [ExpiresAtUtc] datetimeoffset NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [UsedAtUtc] datetimeoffset NULL,
    CONSTRAINT [PK_PasswordResetTokens] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [PatientRecordOpens] (
    [SessionId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [UserId] uniqueidentifier NOT NULL,
    [FirstOpenedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_PatientRecordOpens] PRIMARY KEY ([SessionId], [PatientId])
);
GO


CREATE TABLE [PatientRegistrationSettings] (
    [Id] uniqueidentifier NOT NULL,
    [Singleton] bit NOT NULL,
    [RequireEmail] bit NOT NULL,
    [RequireSex] bit NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PatientRegistrationSettings] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [PermissionPolicyState] (
    [Id] int NOT NULL,
    [Version] bigint NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_PermissionPolicyState] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PermissionPolicyState_OneRow] CHECK ([Id] = 1),
    CONSTRAINT [CK_PermissionPolicyState_Version] CHECK ([Version] >= 0)
);
GO


CREATE TABLE [PracticeLocations] (
    [Id] uniqueidentifier NOT NULL,
    [Name] nvarchar(120) NOT NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PracticeLocations] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [PracticeSettings] (
    [Id] uniqueidentifier NOT NULL,
    [Name] nvarchar(120) NOT NULL,
    [Phone] nvarchar(40) NULL,
    [AddressLine] nvarchar(200) NULL,
    [DefaultCountry] char(2) NULL,
    [ConfirmationRequired] bit NOT NULL DEFAULT CAST(1 AS bit),
    [MarkReadyRequired] bit NOT NULL DEFAULT CAST(1 AS bit),
    [DateFormat] nvarchar(8) NOT NULL DEFAULT N'MDY',
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PracticeSettings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PracticeSettings_DateFormat] CHECK ([DateFormat] COLLATE Latin1_General_BIN2 IN (N'MDY', N'YMD', N'DMY') AND DATALENGTH([DateFormat]) = 6)
);
GO


CREATE TABLE [PracticeSetupProgress] (
    [Id] uniqueidentifier NOT NULL,
    [State] nvarchar(16) NOT NULL,
    [LastStep] int NULL,
    [StartedAtUtc] datetimeoffset NULL,
    [CompletedAtUtc] datetimeoffset NULL,
    [DismissedAtUtc] datetimeoffset NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [UpdatedByUserAccountId] uniqueidentifier NULL,
    CONSTRAINT [PK_PracticeSetupProgress] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PracticeSetupProgress_LastStep] CHECK ([LastStep] IS NULL OR ([LastStep] >= 1 AND [LastStep] <= 7)),
    CONSTRAINT [CK_PracticeSetupProgress_Singleton] CHECK ([Id] = '00000000-0000-0000-0000-00000000a534'),
    CONSTRAINT [CK_PracticeSetupProgress_State] CHECK ([State] IN (N'NotStarted', N'InProgress', N'Completed', N'Dismissed'))
);
GO


CREATE TABLE [ProcedureDefinitions] (
    [Id] uniqueidentifier NOT NULL,
    [CodeSystem] nvarchar(10) COLLATE Latin1_General_CS_AS NOT NULL,
    [Code] nvarchar(20) COLLATE Latin1_General_CS_AS NOT NULL,
    [IsActive] bit NOT NULL,
    [CurrentVersionNumber] int NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ProcedureDefinitions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ProcedureDefinitions_CdtShape] CHECK ([CodeSystem] COLLATE Latin1_General_CS_AS <> 'CDT' OR [Code] COLLATE Latin1_General_BIN2 LIKE 'D[0-9][0-9][0-9][0-9]'),
    CONSTRAINT [CK_ProcedureDefinitions_CodeShape] CHECK (LEN([Code]) >= 1 AND [Code] COLLATE Latin1_General_BIN2 NOT LIKE '%[^-A-Z0-9.]%' AND LEFT([Code], 1) COLLATE Latin1_General_BIN2 LIKE '[A-Z0-9]'),
    CONSTRAINT [CK_ProcedureDefinitions_CodeSystem] CHECK ([CodeSystem] COLLATE Latin1_General_CS_AS IN ('Local','CDT','External')),
    CONSTRAINT [CK_ProcedureDefinitions_CurrentVersion] CHECK ([CurrentVersionNumber] >= 1),
    CONSTRAINT [CK_ProcedureDefinitions_LocalNotCdt] CHECK ([CodeSystem] COLLATE Latin1_General_CS_AS <> 'Local' OR ([Code] COLLATE Latin1_General_BIN2 NOT LIKE 'D[0-9][0-9][0-9][0-9]' AND LEN([Code]) >= 2 AND LEN([Code]) <= 20 AND [Code] COLLATE Latin1_General_BIN2 NOT LIKE '%.%'))
);
GO


CREATE TABLE [SetupTokens] (
    [Id] uniqueidentifier NOT NULL,
    [TokenHash] varchar(64) NOT NULL,
    [IssuedAtUtc] datetimeoffset NOT NULL,
    [ExpiresAtUtc] datetimeoffset NOT NULL,
    [ConsumedAtUtc] datetimeoffset NULL,
    [VoidedAtUtc] datetimeoffset NULL,
    [FailedAttempts] int NOT NULL,
    [Purpose] int NOT NULL,
    CONSTRAINT [PK_SetupTokens] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [UserAccounts] (
    [Id] uniqueidentifier NOT NULL,
    [Username] nvarchar(450) NOT NULL,
    [PasswordHash] nvarchar(max) NULL,
    [Role] int NOT NULL,
    [FailedLoginAttempts] int NOT NULL,
    [LockedOutUntilUtc] datetimeoffset NULL,
    [SessionTimeoutMinutes] int NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [IsDisabled] bit NOT NULL,
    [SecurityStamp] uniqueidentifier NOT NULL,
    [MfaEnabled] bit NOT NULL,
    [MfaSecretProtected] nvarchar(max) NULL,
    [PendingMfaSecretProtected] nvarchar(max) NULL,
    [AccountKind] tinyint NOT NULL DEFAULT CAST(0 AS tinyint),
    [MustChangePassword] bit NOT NULL DEFAULT CAST(0 AS bit),
    [TemporaryPasswordExpiresAtUtc] datetimeoffset NULL,
    [MustEnrollMfa] bit NOT NULL DEFAULT CAST(0 AS bit),
    [MfaRecoveryRequired] bit NOT NULL DEFAULT CAST(0 AS bit),
    CONSTRAINT [PK_UserAccounts] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [RestoreDrills] (
    [Id] uniqueidentifier NOT NULL,
    [BackupRecordId] uniqueidentifier NULL,
    [SourceKind] nvarchar(20) NOT NULL DEFAULT N'History',
    [ArchiveFileName] nvarchar(200) NULL,
    [ArchiveSha256] nvarchar(64) NULL,
    [StartedAtUtc] datetimeoffset NOT NULL,
    [CompletedAtUtc] datetimeoffset NULL,
    [InitiatedByUserAccountId] uniqueidentifier NULL,
    [Outcome] nvarchar(20) NOT NULL,
    [FailureCode] nvarchar(60) NULL,
    [FailureMessage] nvarchar(500) NULL,
    [TargetDatabase] nvarchar(100) NULL,
    [TargetDirectory] nvarchar(500) NULL,
    [ValidationJson] nvarchar(max) NULL,
    [TargetRemoved] bit NOT NULL,
    CONSTRAINT [PK_RestoreDrills] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_RestoreDrills_BackupRecords_BackupRecordId] FOREIGN KEY ([BackupRecordId]) REFERENCES [BackupRecords] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ConditionTypeEvents] (
    [Id] uniqueidentifier NOT NULL,
    [ConditionTypeId] uniqueidentifier NOT NULL,
    [Code] nvarchar(32) NOT NULL,
    [EventNumber] int NOT NULL,
    [ChangeType] nvarchar(12) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ConditionTypeEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ConditionTypeEvents_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Created','Retired','Reactivated')),
    CONSTRAINT [FK_ConditionTypeEvents_ConditionTypes_ConditionTypeId] FOREIGN KEY ([ConditionTypeId]) REFERENCES [ConditionTypes] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [FormTemplateVersions] (
    [Id] uniqueidentifier NOT NULL,
    [TemplateId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [Title] nvarchar(200) NOT NULL,
    [Body] nvarchar(max) NOT NULL,
    [FieldsJson] nvarchar(max) NOT NULL,
    [ContentHash] nvarchar(64) NOT NULL,
    [ChangeNote] nvarchar(400) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_FormTemplateVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_FormTemplateVersions_FormTemplates_TemplateId] FOREIGN KEY ([TemplateId]) REFERENCES [FormTemplates] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Patients] (
    [Id] uniqueidentifier NOT NULL,
    [Mrn] bigint NOT NULL,
    [FirstName] nvarchar(80) NOT NULL,
    [MiddleName] nvarchar(80) NULL,
    [LastName] nvarchar(80) NOT NULL,
    [DateOfBirth] date NOT NULL,
    [Sex] nvarchar(30) NULL,
    [Phone] nvarchar(40) NOT NULL,
    [Email] nvarchar(200) NULL,
    [AddressLine1] nvarchar(200) NOT NULL,
    [AddressLine2] nvarchar(200) NULL,
    [City] nvarchar(100) NOT NULL,
    [State] nvarchar(50) NOT NULL,
    [PostalCode] nvarchar(20) NOT NULL,
    [Country] char(2) NOT NULL DEFAULT 'US',
    [DuplicateKey] nvarchar(260) NOT NULL,
    [RegistrationKey] nvarchar(100) NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [MergedAtUtc] datetimeoffset NULL,
    [HouseholdId] uniqueidentifier NULL,
    [HouseholdRelationship] nvarchar(30) NULL,
    [GuarantorPatientId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Patients] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Patients_Merged] CHECK ([MergedAtUtc] IS NULL OR ([IsActive] = 0 AND [MergedAtUtc] >= '2000-01-01' AND [MergedAtUtc] < '2200-01-01')),
    CONSTRAINT [FK_Patients_Households_HouseholdId] FOREIGN KEY ([HouseholdId]) REFERENCES [Households] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Patients_Patients_GuarantorPatientId] FOREIGN KEY ([GuarantorPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [NoteTemplateSections] (
    [Id] uniqueidentifier NOT NULL,
    [TemplateId] uniqueidentifier NOT NULL,
    [Section] nvarchar(20) NOT NULL,
    [SortOrder] int NOT NULL,
    [Required] bit NOT NULL,
    [StarterText] nvarchar(2000) NULL,
    CONSTRAINT [PK_NoteTemplateSections] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_NoteTemplateSections_Section] CHECK ([Section] COLLATE Latin1_General_CS_AS IN ('Subjective','Objective','Assessment','Plan','Progress','Treatment')),
    CONSTRAINT [FK_NoteTemplateSections_NoteTemplates_TemplateId] FOREIGN KEY ([TemplateId]) REFERENCES [NoteTemplates] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Operatories] (
    [Id] uniqueidentifier NOT NULL,
    [LocationId] uniqueidentifier NOT NULL,
    [Name] nvarchar(120) NOT NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Operatories] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Operatories_PracticeLocations_LocationId] FOREIGN KEY ([LocationId]) REFERENCES [PracticeLocations] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ProcedureEvents] (
    [Id] uniqueidentifier NOT NULL,
    [ProcedureId] uniqueidentifier NOT NULL,
    [EventNumber] int NOT NULL,
    [ChangeType] nvarchar(12) NOT NULL,
    [VersionNumber] int NULL,
    [Reason] nvarchar(500) NULL,
    [ActorUserId] uniqueidentifier NOT NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ProcedureEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ProcedureEvents_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Created','Revised','Inactivated','Reactivated')),
    CONSTRAINT [CK_ProcedureEvents_Reason] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS NOT IN ('Revised','Inactivated') OR ([Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0)),
    CONSTRAINT [CK_ProcedureEvents_Version] CHECK (([ChangeType] COLLATE Latin1_General_CS_AS IN ('Created','Revised') AND [VersionNumber] IS NOT NULL) OR ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Inactivated','Reactivated') AND [VersionNumber] IS NULL)),
    CONSTRAINT [FK_ProcedureEvents_ProcedureDefinitions_ProcedureId] FOREIGN KEY ([ProcedureId]) REFERENCES [ProcedureDefinitions] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ProcedureVersions] (
    [Id] uniqueidentifier NOT NULL,
    [ProcedureId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [Description] nvarchar(200) NOT NULL,
    [Category] nvarchar(16) NOT NULL,
    [Scope] nvarchar(12) NOT NULL,
    [Dentition] nvarchar(9) NOT NULL,
    [Fee] decimal(18,2) NOT NULL,
    [SourceName] nvarchar(80) NULL,
    [SourceVersion] nvarchar(40) NULL,
    [EffectiveFrom] date NOT NULL,
    [ValidThrough] date NULL,
    [Reason] nvarchar(500) NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ProcedureVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ProcedureVersions_Category] CHECK ([Category] COLLATE Latin1_General_CS_AS IN ('Diagnostic','Preventive','Restorative','Endodontic','Periodontic','Prosthodontic','OralSurgery','Orthodontic','Adjunctive','Other')),
    CONSTRAINT [CK_ProcedureVersions_Dates] CHECK ([EffectiveFrom] >= '2000-01-01' AND ([ValidThrough] IS NULL OR [ValidThrough] >= [EffectiveFrom])),
    CONSTRAINT [CK_ProcedureVersions_Dentition] CHECK ([Dentition] COLLATE Latin1_General_CS_AS IN ('Permanent','Primary','Both')),
    CONSTRAINT [CK_ProcedureVersions_DentitionMatchesScope] CHECK ([Scope] COLLATE Latin1_General_CS_AS IN ('Tooth','ToothSurface') OR [Dentition] COLLATE Latin1_General_CS_AS = 'Both'),
    CONSTRAINT [CK_ProcedureVersions_Description] CHECK (LEN(LTRIM(RTRIM([Description]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Description] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_ProcedureVersions_Fee] CHECK ([Fee] >= 0 AND [Fee] <= 1000000.00 AND [Fee] = ROUND([Fee], 2)),
    CONSTRAINT [CK_ProcedureVersions_Scope] CHECK ([Scope] COLLATE Latin1_General_CS_AS IN ('WholeMouth','Arch','Quadrant','Tooth','ToothSurface')),
    CONSTRAINT [CK_ProcedureVersions_SourceText] CHECK (([SourceName] IS NULL OR LEN(LTRIM(RTRIM([SourceName]))) > 0) AND ([SourceVersion] IS NULL OR LEN(LTRIM(RTRIM([SourceVersion]))) > 0)),
    CONSTRAINT [CK_ProcedureVersions_VersionNumber] CHECK ([VersionNumber] >= 1),
    CONSTRAINT [FK_ProcedureVersions_ProcedureDefinitions_ProcedureId] FOREIGN KEY ([ProcedureId]) REFERENCES [ProcedureDefinitions] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [AccountPermissionGrants] (
    [Id] uniqueidentifier NOT NULL,
    [UserAccountId] uniqueidentifier NOT NULL,
    [Permission] nvarchar(64) NOT NULL,
    [GrantedByUserAccountId] uniqueidentifier NULL,
    [GrantedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_AccountPermissionGrants] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_AccountPermissionGrants_Permission] CHECK ([Permission] COLLATE Latin1_General_CS_AS IN ('ManageLoginPresentation')),
    CONSTRAINT [CK_AccountPermissionGrants_Time] CHECK ([GrantedAtUtc] >= '2000-01-01' AND [GrantedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_AccountPermissionGrants_UserAccounts_GrantedByUserAccountId] FOREIGN KEY ([GrantedByUserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_AccountPermissionGrants_UserAccounts_UserAccountId] FOREIGN KEY ([UserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BackupAlertAcknowledgements] (
    [Id] uniqueidentifier NOT NULL,
    [BackupNotificationRecordId] uniqueidentifier NOT NULL,
    [AcknowledgedByUserId] uniqueidentifier NOT NULL,
    [AcknowledgedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_BackupAlertAcknowledgements] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_BackupAlertAcknowledgements_BackupNotifications_BackupNotificationRecordId] FOREIGN KEY ([BackupNotificationRecordId]) REFERENCES [BackupNotifications] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BackupAlertAcknowledgements_UserAccounts_AcknowledgedByUserId] FOREIGN KEY ([AcknowledgedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BlockedFileExtensions] (
    [Extension] nvarchar(16) NOT NULL,
    [IsBuiltIn] bit NOT NULL,
    [AddedByUserId] uniqueidentifier NULL,
    [AddedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_BlockedFileExtensions] PRIMARY KEY ([Extension]),
    CONSTRAINT [CK_BlockedFileExtensions_Extension] CHECK ([Extension] COLLATE Latin1_General_BIN2 NOT LIKE '%[^a-z0-9]%' AND LEN([Extension]) > 0),
    CONSTRAINT [CK_BlockedFileExtensions_Owner] CHECK ([IsBuiltIn] = 1 OR [AddedByUserId] IS NOT NULL),
    CONSTRAINT [FK_BlockedFileExtensions_UserAccounts_AddedByUserId] FOREIGN KEY ([AddedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DataExportHistory] (
    [Id] uniqueidentifier NOT NULL,
    [ExportId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Scope] nvarchar(20) NOT NULL,
    [SubjectRecordId] uniqueidentifier NULL,
    [IncludesDocumentFiles] bit NOT NULL,
    [RequestedByUserId] uniqueidentifier NOT NULL,
    [RequestedAtUtc] datetimeoffset NOT NULL,
    [Result] nvarchar(20) NOT NULL,
    [FinishedAtUtc] datetimeoffset NULL,
    [PatientCount] int NOT NULL,
    [FileCount] int NOT NULL,
    [SizeBytes] bigint NOT NULL,
    [Sha256] nchar(64) NULL,
    [ProblemCount] int NOT NULL,
    CONSTRAINT [PK_DataExportHistory] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DataExportHistory_Finished] CHECK (([Result] = 'Started' AND [FinishedAtUtc] IS NULL) OR ([Result] <> 'Started' AND [FinishedAtUtc] IS NOT NULL)),
    CONSTRAINT [CK_DataExportHistory_Hash] CHECK ([Sha256] IS NULL OR (LEN([Sha256]) = 64 AND [Sha256] NOT LIKE '%[^0-9a-f]%' COLLATE Latin1_General_BIN2)),
    CONSTRAINT [CK_DataExportHistory_Kind] CHECK ([Kind] IN ('Package', 'ReadableRecord')),
    CONSTRAINT [CK_DataExportHistory_ReadableRecord] CHECK ([Kind] <> 'ReadableRecord' OR ([Scope] = 'OnePatient' AND [IncludesDocumentFiles] = 0)),
    CONSTRAINT [CK_DataExportHistory_Result] CHECK ([Result] IN ('Started', 'Complete', 'Partial', 'Failed')),
    CONSTRAINT [CK_DataExportHistory_Scope] CHECK ([Scope] IN ('OnePatient', 'AllPatients')),
    CONSTRAINT [CK_DataExportHistory_Subject] CHECK (([Scope] = 'OnePatient' AND [SubjectRecordId] IS NOT NULL) OR ([Scope] = 'AllPatients' AND [SubjectRecordId] IS NULL)),
    CONSTRAINT [CK_DataExportHistory_Times] CHECK ([RequestedAtUtc] >= '2000-01-01' AND [RequestedAtUtc] < '2200-01-01' AND ([FinishedAtUtc] IS NULL OR ([FinishedAtUtc] >= [RequestedAtUtc] AND [FinishedAtUtc] < '2200-01-01'))),
    CONSTRAINT [CK_DataExportHistory_Totals] CHECK ([PatientCount] >= 0 AND [FileCount] >= 0 AND [SizeBytes] >= 0 AND [ProblemCount] >= 0),
    CONSTRAINT [FK_DataExportHistory_UserAccounts_RequestedByUserId] FOREIGN KEY ([RequestedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DocumentSettings] (
    [Id] int NOT NULL,
    [MaxUploadBytes] bigint NOT NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_DocumentSettings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DocumentSettings_Max] CHECK ([MaxUploadBytes] >= 1048576 AND [MaxUploadBytes] <= 1073741824),
    CONSTRAINT [CK_DocumentSettings_OneRow] CHECK ([Id] = 1),
    CONSTRAINT [FK_DocumentSettings_UserAccounts_UpdatedByUserId] FOREIGN KEY ([UpdatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ExternalParties] (
    [Id] uniqueidentifier NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Name] nvarchar(200) NOT NULL,
    [ContactDetails] nvarchar(200) NULL,
    [IsActive] bit NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ExternalParties] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ExternalParties_Contact] CHECK ([ContactDetails] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([ContactDetails], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [ContactDetails] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [ContactDetails] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_ExternalParties_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('ReferralProvider','LabVendor')),
    CONSTRAINT [CK_ExternalParties_Name] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Name], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Name] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Name] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_ExternalParties_Times] CHECK ([CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND [UpdatedAtUtc] >= [CreatedAtUtc]),
    CONSTRAINT [FK_ExternalParties_UserAccounts_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ImportBatches] (
    [Id] uniqueidentifier NOT NULL,
    [SourceKind] nvarchar(20) NOT NULL,
    [SourceLabel] nvarchar(100) NOT NULL,
    [Status] nvarchar(20) NOT NULL,
    [Policy] nvarchar(20) NOT NULL,
    [FileBlobId] uniqueidentifier NOT NULL,
    [FileSha256] nchar(64) NOT NULL,
    [FileSizeBytes] bigint NOT NULL,
    [RowCount] int NOT NULL,
    [ColumnCount] int NOT NULL,
    [ColumnNamesJson] nvarchar(max) NOT NULL,
    [AttemptedRows] int NOT NULL,
    [AcceptedRows] int NOT NULL,
    [RejectedRows] int NOT NULL,
    [SkippedRows] int NOT NULL,
    [UnresolvedRows] int NOT NULL,
    [ValidAmount] decimal(18,2) NOT NULL,
    [AcceptedAmount] decimal(18,2) NOT NULL,
    [MappingJson] nvarchar(max) NULL,
    [DryRunAtUtc] datetimeoffset NULL,
    [CommitRound] int NOT NULL,
    [CommitStartedAtUtc] datetimeoffset NULL,
    [CommittedAtUtc] datetimeoffset NULL,
    [CommitConfirmedByUserId] uniqueidentifier NULL,
    [CommitOutcome] nvarchar(24) NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ImportBatches] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ImportBatches_Amounts] CHECK ([ValidAmount] >= 0 AND [AcceptedAmount] >= 0),
    CONSTRAINT [CK_ImportBatches_CommitOutcome] CHECK ([CommitOutcome] IS NULL OR [CommitOutcome] IN ('Completed', 'CompletedWithExceptions', 'Refused', 'Interrupted')),
    CONSTRAINT [CK_ImportBatches_CommitRound] CHECK ([CommitRound] >= 0),
    CONSTRAINT [CK_ImportBatches_Counters] CHECK ([AttemptedRows] >= 0 AND [AcceptedRows] >= 0 AND [RejectedRows] >= 0 AND [SkippedRows] >= 0 AND [UnresolvedRows] >= 0 AND [AcceptedRows] + [RejectedRows] + [SkippedRows] + [UnresolvedRows] <= [AttemptedRows] AND [AttemptedRows] <= [RowCount]),
    CONSTRAINT [CK_ImportBatches_Hash] CHECK (LEN([FileSha256]) = 64 AND [FileSha256] NOT LIKE '%[^0-9a-f]%' COLLATE Latin1_General_BIN2),
    CONSTRAINT [CK_ImportBatches_Kind] CHECK ([SourceKind] IN ('Patients', 'Appointments', 'OpeningBalances')),
    CONSTRAINT [CK_ImportBatches_Label] CHECK (LEN(LTRIM(RTRIM([SourceLabel]))) > 0),
    CONSTRAINT [CK_ImportBatches_Policy] CHECK ([Policy] IN ('AllOrNothing', 'CommitValidRows')),
    CONSTRAINT [CK_ImportBatches_Sizes] CHECK ([FileSizeBytes] > 0 AND [RowCount] > 0 AND [ColumnCount] > 0),
    CONSTRAINT [CK_ImportBatches_Status] CHECK ([Status] IN ('Uploaded', 'DryRunComplete', 'Committing', 'Committed', 'Failed', 'Cancelled')),
    CONSTRAINT [CK_ImportBatches_Times] CHECK ([CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND ([UpdatedAtUtc] IS NULL OR ([UpdatedAtUtc] >= [CreatedAtUtc] AND [UpdatedAtUtc] < '2200-01-01'))),
    CONSTRAINT [FK_ImportBatches_UserAccounts_CommitConfirmedByUserId] FOREIGN KEY ([CommitConfirmedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ImportBatches_UserAccounts_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [LoginBackgroundImages] (
    [Id] uniqueidentifier NOT NULL,
    [DisplayName] nvarchar(60) NOT NULL,
    [Sha256] nchar(64) NOT NULL,
    [ContentType] nvarchar(20) NOT NULL,
    [Extension] nvarchar(4) NOT NULL,
    [Width] int NOT NULL,
    [Height] int NOT NULL,
    [SizeBytes] bigint NOT NULL,
    [StorageName] nvarchar(64) NOT NULL,
    [SuggestedDisplayMode] nvarchar(10) NOT NULL,
    [IsActive] bit NOT NULL,
    [AddedByUserAccountId] uniqueidentifier NOT NULL,
    [AddedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_LoginBackgroundImages] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_LoginBackgroundImages_Hash] CHECK ([Sha256] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%'),
    CONSTRAINT [CK_LoginBackgroundImages_Mode] CHECK ([SuggestedDisplayMode] COLLATE Latin1_General_CS_AS IN ('Tile','Stretch','Fill')),
    CONSTRAINT [CK_LoginBackgroundImages_Name] CHECK (LEN(LTRIM(RTRIM([DisplayName]))) > 0),
    CONSTRAINT [CK_LoginBackgroundImages_Size] CHECK ([Width] BETWEEN 1 AND 2560 AND [Height] BETWEEN 1 AND 2560 AND [SizeBytes] > 0),
    CONSTRAINT [CK_LoginBackgroundImages_Time] CHECK ([AddedAtUtc] >= '2000-01-01' AND [AddedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_LoginBackgroundImages_Type] CHECK (([ContentType] = 'image/png' AND [Extension] = 'png') OR ([ContentType] = 'image/jpeg' AND [Extension] = 'jpg')),
    CONSTRAINT [FK_LoginBackgroundImages_UserAccounts_AddedByUserAccountId] FOREIGN KEY ([AddedByUserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [MfaRecoveryHandoffs] (
    [Id] uniqueidentifier NOT NULL,
    [UserAccountId] uniqueidentifier NOT NULL,
    [CodeHash] varchar(64) NOT NULL,
    [IssuedAtUtc] datetimeoffset NOT NULL,
    [ExpiresAtUtc] datetimeoffset NOT NULL,
    [IssuedByUserAccountId] uniqueidentifier NOT NULL,
    [ReasonCode] nvarchar(40) NOT NULL,
    [VerificationMethod] nvarchar(40) NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [FailedAttempts] int NOT NULL,
    [VerifiedAtUtc] datetimeoffset NULL,
    [BoundSessionId] uniqueidentifier NULL,
    [BindingExpiresAtUtc] datetimeoffset NULL,
    [CompletedAtUtc] datetimeoffset NULL,
    [VoidedAtUtc] datetimeoffset NULL,
    [VoidReason] nvarchar(20) NULL,
    CONSTRAINT [PK_MfaRecoveryHandoffs] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_MfaRecoveryHandoffs_UserAccounts_IssuedByUserAccountId] FOREIGN KEY ([IssuedByUserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_MfaRecoveryHandoffs_UserAccounts_UserAccountId] FOREIGN KEY ([UserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PermissionDelegations] (
    [Id] uniqueidentifier NOT NULL,
    [DelegateRole] nvarchar(32) NOT NULL,
    [Permission] nvarchar(64) NOT NULL,
    [TargetRole] nvarchar(32) NOT NULL,
    [ChangedByUserId] uniqueidentifier NULL,
    [ChangedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NULL,
    CONSTRAINT [PK_PermissionDelegations] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PermissionDelegations_Time] CHECK ([ChangedAtUtc] >= '2000-01-01' AND [ChangedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_PermissionDelegations_UserAccounts_ChangedByUserId] FOREIGN KEY ([ChangedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [RecallSettings] (
    [Id] int NOT NULL,
    [Enabled] bit NOT NULL,
    [DefaultIntervalDays] int NOT NULL,
    [LeadDays] int NOT NULL,
    [MaxVisitAgeMonths] int NOT NULL,
    [DueSoonDays] int NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_RecallSettings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_RecallSettings_DueSoon] CHECK ([DueSoonDays] >= 1 AND [DueSoonDays] <= 30),
    CONSTRAINT [CK_RecallSettings_Interval] CHECK ([DefaultIntervalDays] >= 1 AND [DefaultIntervalDays] <= 3650),
    CONSTRAINT [CK_RecallSettings_Lead] CHECK ([LeadDays] >= 0 AND [LeadDays] <= 365),
    CONSTRAINT [CK_RecallSettings_OneRow] CHECK ([Id] = 1),
    CONSTRAINT [CK_RecallSettings_VisitAge] CHECK ([MaxVisitAgeMonths] >= 1 AND [MaxVisitAgeMonths] <= 120),
    CONSTRAINT [FK_RecallSettings_UserAccounts_UpdatedByUserId] FOREIGN KEY ([UpdatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ReportBaselines] (
    [Id] uniqueidentifier NOT NULL,
    [Name] nvarchar(100) NOT NULL,
    [NameKey] AS UPPER(LTRIM(RTRIM([Name]))) PERSISTED,
    [PeriodFrom] date NOT NULL,
    [PeriodTo] date NOT NULL,
    [PeriodStartUtc] datetimeoffset NOT NULL,
    [PeriodEndUtc] datetimeoffset NOT NULL,
    [TimeZoneId] nvarchar(64) NOT NULL,
    [AsOfUtc] datetimeoffset NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [SetByUserId] uniqueidentifier NOT NULL,
    [SetAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ReportBaselines] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ReportBaselines_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0),
    CONSTRAINT [CK_ReportBaselines_Name] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0),
    CONSTRAINT [CK_ReportBaselines_Period] CHECK ([PeriodFrom] <= [PeriodTo] AND [PeriodStartUtc] < [PeriodEndUtc] AND [PeriodEndUtc] <= [AsOfUtc]),
    CONSTRAINT [CK_ReportBaselines_Times] CHECK ([SetAtUtc] >= '2000-01-01' AND [SetAtUtc] < '2200-01-01' AND [AsOfUtc] >= '2000-01-01' AND [AsOfUtc] < '2200-01-01'),
    CONSTRAINT [FK_ReportBaselines_UserAccounts_SetByUserId] FOREIGN KEY ([SetByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [RolePermissionHistories] (
    [Id] uniqueidentifier NOT NULL,
    [PolicyVersion] bigint NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Role] nvarchar(32) NOT NULL,
    [Permission] nvarchar(64) NOT NULL,
    [TargetRole] nvarchar(32) NULL,
    [OldEffective] bit NOT NULL,
    [NewEffective] bit NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [ChangedByUserId] uniqueidentifier NOT NULL,
    [ViaDelegation] bit NOT NULL,
    [ChangedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_RolePermissionHistories] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_RolePermissionHistories_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Granted','Revoked','Reverted','DelegationAdded','DelegationRemoved','InvalidRowRemoved')),
    CONSTRAINT [CK_RolePermissionHistories_Reason] CHECK (LEN(LTRIM(RTRIM([Reason]))) > 0),
    CONSTRAINT [CK_RolePermissionHistories_Time] CHECK ([ChangedAtUtc] >= '2000-01-01' AND [ChangedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_RolePermissionHistories_Version] CHECK ([PolicyVersion] > 0),
    CONSTRAINT [FK_RolePermissionHistories_UserAccounts_ChangedByUserId] FOREIGN KEY ([ChangedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [RolePermissionOverrides] (
    [Id] uniqueidentifier NOT NULL,
    [Role] nvarchar(32) NOT NULL,
    [Permission] nvarchar(64) NOT NULL,
    [Effect] nvarchar(8) NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [ChangedByUserId] uniqueidentifier NOT NULL,
    [ChangedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NULL,
    CONSTRAINT [PK_RolePermissionOverrides] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_RolePermissionOverrides_Effect] CHECK ([Effect] COLLATE Latin1_General_CS_AS IN ('Grant','Revoke')),
    CONSTRAINT [CK_RolePermissionOverrides_Reason] CHECK (LEN(LTRIM(RTRIM([Reason]))) > 0),
    CONSTRAINT [CK_RolePermissionOverrides_Time] CHECK ([ChangedAtUtc] >= '2000-01-01' AND [ChangedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_RolePermissionOverrides_UserAccounts_ChangedByUserId] FOREIGN KEY ([ChangedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [StaffProfiles] (
    [Id] uniqueidentifier NOT NULL,
    [UserAccountId] uniqueidentifier NULL,
    [DisplayName] nvarchar(120) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [JobTitle] nvarchar(80) NULL,
    [CredentialLabel] nvarchar(40) NULL,
    [LicenseNumber] nvarchar(40) NULL,
    [LicenseJurisdiction] nvarchar(40) NULL,
    [Npi] nvarchar(10) NULL,
    [FirstName] nvarchar(60) NULL,
    [MiddleInitial] nchar(1) NULL,
    [LastName] nvarchar(60) NULL,
    [Phone] nvarchar(40) NULL,
    [Email] nvarchar(200) NULL,
    [DateOfBirth] date NULL,
    [EmergencyContactName] nvarchar(120) NULL,
    [EmergencyContactRelationship] nvarchar(60) NULL,
    [EmergencyContactPhone] nvarchar(40) NULL,
    [DisplayNameDerived] bit NULL,
    [PhotoBlobId] uniqueidentifier NULL,
    [PhotoContentType] nvarchar(20) NULL,
    [PhotoSha256] char(64) NULL,
    [PhotoWidth] int NULL,
    [PhotoHeight] int NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_StaffProfiles] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_StaffProfiles_Npi] CHECK ([Npi] IS NULL OR ([Npi] NOT LIKE '%[^0-9]%' AND LEN([Npi]) = 10)),
    CONSTRAINT [FK_StaffProfiles_UserAccounts_UserAccountId] FOREIGN KEY ([UserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE SET NULL
);
GO


CREATE TABLE [UserPreferences] (
    [UserAccountId] uniqueidentifier NOT NULL,
    [WorkspaceTabLayout] nvarchar(32) NOT NULL DEFAULT N'Grouped',
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_UserPreferences] PRIMARY KEY ([UserAccountId]),
    CONSTRAINT [CK_UserPreferences_WorkspaceTabLayout] CHECK ([WorkspaceTabLayout] IN (N'Grouped', N'AllTabs')),
    CONSTRAINT [FK_UserPreferences_UserAccounts_UserAccountId] FOREIGN KEY ([UserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [BillingAccounts] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_BillingAccounts] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_BillingAccounts_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ClinicalRecordCopyIssues] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [GeneratedAsOfUtc] datetimeoffset NOT NULL,
    [IssuedByUserId] uniqueidentifier NOT NULL,
    [TemplateVersion] nvarchar(8) NOT NULL,
    [RenderBundleId] nvarchar(200) NULL,
    [ContentHash] nvarchar(64) NULL,
    [IdempotencyKey] nvarchar(100) NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_ClinicalRecordCopyIssues] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ClinicalRecordCopyIssues_Template] CHECK ([TemplateVersion] = 'v1' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v2' AND DATALENGTH([TemplateVersion]) = 4)),
    CONSTRAINT [FK_ClinicalRecordCopyIssues_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ClinicalRecordCopyIssues_UserAccounts_IssuedByUserId] FOREIGN KEY ([IssuedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ClinicalRecordItems] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Name] nvarchar(200) NOT NULL,
    [Detail] nvarchar(1000) NULL,
    [Reaction] nvarchar(200) NULL,
    [Severity] nvarchar(10) NULL,
    [Dose] nvarchar(100) NULL,
    [Frequency] nvarchar(100) NULL,
    [Status] nvarchar(12) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RemovedAtUtc] datetimeoffset NULL,
    [RemovedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ClinicalRecordItems] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ClinicalRecordItems_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('MedicalHistory','DentalHistory','Allergy','Medication')),
    CONSTRAINT [CK_ClinicalRecordItems_NameNotBlank] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0),
    CONSTRAINT [CK_ClinicalRecordItems_Severity] CHECK ([Severity] IS NULL OR [Severity] COLLATE Latin1_General_CS_AS IN ('Mild','Moderate','Severe')),
    CONSTRAINT [CK_ClinicalRecordItems_Status] CHECK (([Kind] COLLATE Latin1_General_CS_AS = 'Medication' AND [Status] COLLATE Latin1_General_CS_AS IN ('Active','Inactive','Discontinued')) OR ([Kind] COLLATE Latin1_General_CS_AS <> 'Medication' AND [Status] COLLATE Latin1_General_CS_AS IN ('Active','Inactive','Resolved'))),
    CONSTRAINT [FK_ClinicalRecordItems_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ClinicalSectionReviews] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Section] nvarchar(20) NOT NULL,
    [State] nvarchar(12) NOT NULL,
    [ReviewedAtUtc] datetimeoffset NOT NULL,
    [ReviewedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_ClinicalSectionReviews] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ClinicalSectionReviews_Section] CHECK ([Section] COLLATE Latin1_General_CS_AS IN ('MedicalHistory','DentalHistory','Allergy','Medication')),
    CONSTRAINT [CK_ClinicalSectionReviews_State] CHECK ([State] COLLATE Latin1_General_CS_AS IN ('Reviewed','NoneKnown','Unknown')),
    CONSTRAINT [FK_ClinicalSectionReviews_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Messages] (
    [Id] uniqueidentifier NOT NULL,
    [SenderUserId] uniqueidentifier NOT NULL,
    [Subject] nvarchar(120) NULL,
    [Body] nvarchar(2000) NOT NULL,
    [Priority] nvarchar(10) NOT NULL,
    [RelatedPatientId] uniqueidentifier NULL,
    [InReplyToMessageId] uniqueidentifier NULL,
    [ThreadId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RequestHash] char(64) NOT NULL,
    CONSTRAINT [PK_Messages] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Messages_Body] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Body], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Body] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [Body] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Messages_Key] CHECK (LEN([IdempotencyKey]) > 0 AND [RequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([RequestHash]) = 64),
    CONSTRAINT [CK_Messages_Priority] CHECK ([Priority] COLLATE Latin1_General_CS_AS IN ('Normal','Important','Urgent')),
    CONSTRAINT [CK_Messages_Subject] CHECK ([Subject] IS NULL OR (LEN(LTRIM(RTRIM([Subject]))) > 0 AND CHARINDEX(NCHAR(0), [Subject] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Subject] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_Messages_Thread] CHECK (([InReplyToMessageId] IS NULL AND [ThreadId] = [Id]) OR ([InReplyToMessageId] IS NOT NULL AND [InReplyToMessageId] <> [Id] AND [ThreadId] <> [Id])),
    CONSTRAINT [CK_Messages_Time] CHECK ([CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_Messages_Messages_InReplyToMessageId] FOREIGN KEY ([InReplyToMessageId]) REFERENCES [Messages] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Messages_Patients_RelatedPatientId] FOREIGN KEY ([RelatedPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Messages_UserAccounts_SenderUserId] FOREIGN KEY ([SenderUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientDuplicateDismissals] (
    [Id] uniqueidentifier NOT NULL,
    [FirstPatientId] uniqueidentifier NOT NULL,
    [SecondPatientId] uniqueidentifier NOT NULL,
    [PairKey] AS CASE WHEN [FirstPatientId] < [SecondPatientId] THEN CONVERT(char(36), [FirstPatientId]) + '|' + CONVERT(char(36), [SecondPatientId]) ELSE CONVERT(char(36), [SecondPatientId]) + '|' + CONVERT(char(36), [FirstPatientId]) END PERSISTED,
    [Reason] nvarchar(500) NOT NULL,
    [DismissedByUserId] uniqueidentifier NOT NULL,
    [DismissedAtUtc] datetimeoffset NOT NULL,
    [RestoredByUserId] uniqueidentifier NULL,
    [RestoredAtUtc] datetimeoffset NULL,
    CONSTRAINT [PK_PatientDuplicateDismissals] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PatientDuplicateDismissals_Distinct] CHECK ([FirstPatientId] <> [SecondPatientId]),
    CONSTRAINT [CK_PatientDuplicateDismissals_Reason] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Reason], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Reason] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PatientDuplicateDismissals_Restored] CHECK (([RestoredAtUtc] IS NULL AND [RestoredByUserId] IS NULL) OR ([RestoredAtUtc] IS NOT NULL AND [RestoredByUserId] IS NOT NULL AND [RestoredAtUtc] >= [DismissedAtUtc])),
    CONSTRAINT [CK_PatientDuplicateDismissals_Times] CHECK ([DismissedAtUtc] >= '2000-01-01' AND [DismissedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_PatientDuplicateDismissals_Patients_FirstPatientId] FOREIGN KEY ([FirstPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientDuplicateDismissals_Patients_SecondPatientId] FOREIGN KEY ([SecondPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientDuplicateDismissals_UserAccounts_DismissedByUserId] FOREIGN KEY ([DismissedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientDuplicateDismissals_UserAccounts_RestoredByUserId] FOREIGN KEY ([RestoredByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientForms] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [TemplateId] uniqueidentifier NOT NULL,
    [TemplateVersionId] uniqueidentifier NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [ResponsesJson] nvarchar(max) NOT NULL,
    [StartedAtUtc] datetimeoffset NOT NULL,
    [StartedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [VoidedAtUtc] datetimeoffset NULL,
    [VoidedByUserId] uniqueidentifier NULL,
    [VoidReason] nvarchar(400) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PatientForms] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_PatientForms_FormTemplateVersions_TemplateVersionId] FOREIGN KEY ([TemplateVersionId]) REFERENCES [FormTemplateVersions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientForms_FormTemplates_TemplateId] FOREIGN KEY ([TemplateId]) REFERENCES [FormTemplates] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientForms_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientHistory] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ChangedAtUtc] datetimeoffset NOT NULL,
    [ChangedByUserId] uniqueidentifier NULL,
    [ChangeType] nvarchar(40) NOT NULL,
    [FieldName] nvarchar(40) NOT NULL,
    [OldValue] nvarchar(400) NULL,
    [NewValue] nvarchar(400) NULL,
    CONSTRAINT [PK_PatientHistory] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_PatientHistory_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientMerges] (
    [Id] uniqueidentifier NOT NULL,
    [MergeKey] nvarchar(100) NOT NULL,
    [SourcePatientId] uniqueidentifier NOT NULL,
    [SurvivorPatientId] uniqueidentifier NOT NULL,
    [MergedByUserId] uniqueidentifier NOT NULL,
    [MergedAtUtc] datetimeoffset NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [HasLedger] bit NOT NULL DEFAULT CAST(0 AS bit),
    CONSTRAINT [PK_PatientMerges] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PatientMerges_Distinct] CHECK ([SourcePatientId] <> [SurvivorPatientId]),
    CONSTRAINT [CK_PatientMerges_Key] CHECK (LEN(LTRIM(RTRIM([MergeKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [MergeKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PatientMerges_Reason] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Reason], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Reason] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PatientMerges_Time] CHECK ([MergedAtUtc] >= '2000-01-01' AND [MergedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_PatientMerges_Patients_SourcePatientId] FOREIGN KEY ([SourcePatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientMerges_Patients_SurvivorPatientId] FOREIGN KEY ([SurvivorPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientMerges_UserAccounts_MergedByUserId] FOREIGN KEY ([MergedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientRecallPlans] (
    [PatientId] uniqueidentifier NOT NULL,
    [IntervalDays] int NULL,
    [OptedOut] bit NOT NULL,
    [Reason] nvarchar(200) NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [UpdatedByUserId] uniqueidentifier NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PatientRecallPlans] PRIMARY KEY ([PatientId]),
    CONSTRAINT [CK_PatientRecallPlans_Interval] CHECK ([IntervalDays] IS NULL OR ([IntervalDays] >= 1 AND [IntervalDays] <= 3650)),
    CONSTRAINT [CK_PatientRecallPlans_Means] CHECK ([OptedOut] = 1 OR [IntervalDays] IS NOT NULL),
    CONSTRAINT [CK_PatientRecallPlans_Reason] CHECK ([Reason] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Reason], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Reason] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_PatientRecallPlans_Time] CHECK ([UpdatedAtUtc] >= '2000-01-01' AND [UpdatedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_PatientRecallPlans_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientRecallPlans_UserAccounts_UpdatedByUserId] FOREIGN KEY ([UpdatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioExams] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    [RecordedByUserId] uniqueidentifier NOT NULL,
    [ReadingCount] int NOT NULL,
    CONSTRAINT [PK_PerioExams] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioExams_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0),
    CONSTRAINT [CK_PerioExams_ReadingCount] CHECK ([ReadingCount] BETWEEN 1 AND 192),
    CONSTRAINT [FK_PerioExams_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Prescriptions] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Medication] nvarchar(200) NOT NULL,
    [DoseValue] decimal(9,3) NOT NULL,
    [DoseUnit] nvarchar(10) NOT NULL,
    [Frequency] nvarchar(20) NOT NULL,
    [AllergyOutcome] nvarchar(24) NOT NULL,
    [AllergyListState] nvarchar(16) NOT NULL,
    [AllergyMatches] nvarchar(1000) NULL,
    [ReviewNote] nvarchar(500) NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RequestHash] char(64) NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    [PrescriberUserId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_Prescriptions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Prescriptions_Allergy] CHECK ([AllergyOutcome] COLLATE Latin1_General_CS_AS IN ('RecordedAllergyMatch','NoRecordedMatch','NotEstablished') AND [AllergyListState] COLLATE Latin1_General_CS_AS IN ('Established','Unconfirmed','NotEstablished') AND (([AllergyOutcome] = 'RecordedAllergyMatch' AND [AllergyMatches] IS NOT NULL AND LEN(LTRIM(RTRIM([AllergyMatches]))) > 0) OR ([AllergyOutcome] = 'NoRecordedMatch' AND [AllergyListState] = 'Established' AND [AllergyMatches] IS NULL) OR ([AllergyOutcome] = 'NotEstablished' AND [AllergyListState] <> 'Established' AND [AllergyMatches] IS NULL))),
    CONSTRAINT [CK_Prescriptions_Created] CHECK ([CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_Prescriptions_Dose] CHECK ([DoseValue] > 0 AND (([DoseUnit] COLLATE Latin1_General_CS_AS = 'mg' AND [DoseValue] <= 5000) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'mcg' AND [DoseValue] <= 5000) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'g' AND [DoseValue] <= 10) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'mL' AND [DoseValue] <= 100) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'tablet' AND [DoseValue] <= 10) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'capsule' AND [DoseValue] <= 10) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'drop' AND [DoseValue] <= 20) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'puff' AND [DoseValue] <= 20) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'unit' AND [DoseValue] <= 1000))),
    CONSTRAINT [CK_Prescriptions_Frequency] CHECK ([Frequency] COLLATE Latin1_General_CS_AS IN ('Once','Once daily','Twice daily','Three times daily','Four times daily','Every 4 hours','Every 6 hours','Every 8 hours','Every 12 hours','At bedtime','As needed')),
    CONSTRAINT [CK_Prescriptions_Hash] CHECK ([RequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([RequestHash]) = 64),
    CONSTRAINT [CK_Prescriptions_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Prescriptions_Medication] CHECK (LEN(LTRIM(RTRIM([Medication]))) >= 2 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Medication] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Prescriptions_Review] CHECK ([ReviewNote] IS NULL OR LEN(LTRIM(RTRIM([ReviewNote]))) > 0),
    CONSTRAINT [CK_Prescriptions_ReviewRequired] CHECK ([AllergyOutcome] = 'NoRecordedMatch' OR [ReviewNote] IS NOT NULL),
    CONSTRAINT [CK_Prescriptions_Unit] CHECK ([DoseUnit] COLLATE Latin1_General_CS_AS IN ('mg','mcg','g','mL','tablet','capsule','drop','puff','unit')),
    CONSTRAINT [FK_Prescriptions_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Prescriptions_UserAccounts_PrescriberUserId] FOREIGN KEY ([PrescriberUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ToothFindings] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NOT NULL,
    [Surface] nchar(1) NULL,
    [Condition] nvarchar(32) COLLATE Latin1_General_CS_AS NOT NULL,
    [ConditionScope] nvarchar(10) NOT NULL,
    [State] nvarchar(10) NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [WithdrawnAtUtc] datetimeoffset NULL,
    [WithdrawnByUserId] uniqueidentifier NULL,
    [WithdrawnReason] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ToothFindings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ToothFindings_ConditionScope] CHECK ([ConditionScope] COLLATE Latin1_General_CS_AS IN ('Surface','WholeTooth')),
    CONSTRAINT [CK_ToothFindings_State] CHECK ([State] COLLATE Latin1_General_CS_AS IN ('Existing','Diagnosed','Planned','Completed')),
    CONSTRAINT [CK_ToothFindings_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Active','Withdrawn')),
    CONSTRAINT [CK_ToothFindings_Surface] CHECK ([Surface] IS NULL OR [Surface] COLLATE Latin1_General_CS_AS IN ('M','O','I','D','B','F','L')),
    CONSTRAINT [CK_ToothFindings_SurfaceExistsOnTooth] CHECK ([Surface] IS NULL OR [Surface] COLLATE Latin1_General_CS_AS IN ('M','D','L') OR ([Surface] COLLATE Latin1_General_CS_AS IN ('I','F') AND CAST(SUBSTRING([ToothKey], 2, 1) AS int) <= 3) OR ([Surface] COLLATE Latin1_General_CS_AS IN ('O','B') AND CAST(SUBSTRING([ToothKey], 2, 1) AS int) >= 4)),
    CONSTRAINT [CK_ToothFindings_SurfaceMatchesScope] CHECK (([ConditionScope] = 'Surface' AND [Surface] IS NOT NULL) OR ([ConditionScope] = 'WholeTooth' AND [Surface] IS NULL)),
    CONSTRAINT [CK_ToothFindings_ToothKey] CHECK ([ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48','51','52','53','54','55','61','62','63','64','65','71','72','73','74','75','81','82','83','84','85')),
    CONSTRAINT [CK_ToothFindings_WithdrawnStamp] CHECK (([Status] = 'Withdrawn' AND [WithdrawnAtUtc] IS NOT NULL AND [WithdrawnByUserId] IS NOT NULL AND [WithdrawnReason] IS NOT NULL AND LEN(LTRIM(RTRIM([WithdrawnReason]))) > 0) OR ([Status] = 'Active' AND [WithdrawnAtUtc] IS NULL AND [WithdrawnByUserId] IS NULL AND [WithdrawnReason] IS NULL)),
    CONSTRAINT [FK_ToothFindings_ConditionTypes_Condition] FOREIGN KEY ([Condition]) REFERENCES [ConditionTypes] ([Code]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ToothFindings_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlans] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [Title] nvarchar(120) NOT NULL,
    [CurrentRevision] int NOT NULL DEFAULT 1,
    [ReferenceCode] nvarchar(100) NULL,
    [Status] nvarchar(10) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [WithdrawnAtUtc] datetimeoffset NULL,
    [WithdrawnByUserId] uniqueidentifier NULL,
    [WithdrawnReason] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_TreatmentPlans] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlans_CurrentRevision] CHECK ([CurrentRevision] >= 1),
    CONSTRAINT [CK_TreatmentPlans_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0),
    CONSTRAINT [CK_TreatmentPlans_ReferenceCode] CHECK ([ReferenceCode] IS NULL OR (LEN(LTRIM(RTRIM([ReferenceCode]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [ReferenceCode] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_TreatmentPlans_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Proposed','Withdrawn')),
    CONSTRAINT [CK_TreatmentPlans_Title] CHECK (LEN(LTRIM(RTRIM([Title]))) > 0),
    CONSTRAINT [CK_TreatmentPlans_TitleLine] CHECK (PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Title] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_TreatmentPlans_WithdrawnStamp] CHECK (([Status] = 'Withdrawn' AND [WithdrawnAtUtc] IS NOT NULL AND [WithdrawnByUserId] IS NOT NULL AND [WithdrawnReason] IS NOT NULL AND LEN(LTRIM(RTRIM([WithdrawnReason]))) > 0) OR ([Status] = 'Proposed' AND [WithdrawnAtUtc] IS NULL AND [WithdrawnByUserId] IS NULL AND [WithdrawnReason] IS NULL)),
    CONSTRAINT [FK_TreatmentPlans_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ImportBatchRows] (
    [Id] uniqueidentifier NOT NULL,
    [BatchId] uniqueidentifier NOT NULL,
    [RowNumber] int NOT NULL,
    [Status] nvarchar(20) NOT NULL,
    [Reason] nvarchar(40) NULL,
    [ErrorsJson] nvarchar(4000) NULL,
    [MatchedPatientIdsJson] nvarchar(600) NULL,
    [DuplicateOfRow] int NULL,
    [ResultRecordId] uniqueidentifier NULL,
    [DecisionByUserId] uniqueidentifier NULL,
    [DecidedAtUtc] datetimeoffset NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ImportBatchRows] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ImportBatchRows_Accepted] CHECK ([Status] <> 'Accepted' OR [ResultRecordId] IS NOT NULL),
    CONSTRAINT [CK_ImportBatchRows_Decision] CHECK (([DecisionByUserId] IS NULL AND [DecidedAtUtc] IS NULL) OR ([DecisionByUserId] IS NOT NULL AND [DecidedAtUtc] IS NOT NULL)),
    CONSTRAINT [CK_ImportBatchRows_Number] CHECK ([RowNumber] >= 2),
    CONSTRAINT [CK_ImportBatchRows_Repeat] CHECK ([DuplicateOfRow] IS NULL OR ([DuplicateOfRow] >= 2 AND [DuplicateOfRow] < [RowNumber])),
    CONSTRAINT [CK_ImportBatchRows_Status] CHECK ([Status] IN ('Valid', 'Rejected', 'Unresolved', 'Skipped', 'Accepted')),
    CONSTRAINT [FK_ImportBatchRows_ImportBatches_BatchId] FOREIGN KEY ([BatchId]) REFERENCES [ImportBatches] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ImportBatchRows_UserAccounts_DecisionByUserId] FOREIGN KEY ([DecisionByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [LoginPresentationSettings] (
    [Id] uniqueidentifier NOT NULL,
    [BackgroundKind] nvarchar(10) NOT NULL,
    [BundledKey] nvarchar(40) NULL,
    [AddedImageId] uniqueidentifier NULL,
    [DisplayMode] nvarchar(10) NOT NULL,
    [FooterNoticeText] nvarchar(1000) NULL,
    [ShowFooterNotice] bit NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [UpdatedByUserAccountId] uniqueidentifier NULL,
    [ThemeMode] nvarchar(10) NOT NULL DEFAULT N'Manual',
    [RotationPeriod] nvarchar(10) NULL,
    [RotationOrder] nvarchar(10) NULL,
    [RotationWeekStartDay] nvarchar(10) NULL,
    [RotationStartDate] date NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_LoginPresentationSettings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_LoginPresentationSettings_BundledKey] CHECK ([BundledKey] IS NULL OR [BundledKey] COLLATE Latin1_General_BIN2 NOT LIKE '%[^a-z0-9-]%'),
    CONSTRAINT [CK_LoginPresentationSettings_Kind] CHECK ([BackgroundKind] COLLATE Latin1_General_CS_AS IN ('Bundled','Added')),
    CONSTRAINT [CK_LoginPresentationSettings_Mode] CHECK ([DisplayMode] COLLATE Latin1_General_CS_AS IN ('Tile','Stretch','Fill')),
    CONSTRAINT [CK_LoginPresentationSettings_Notice] CHECK ([FooterNoticeText] IS NULL OR LEN(LTRIM(RTRIM([FooterNoticeText]))) > 0),
    CONSTRAINT [CK_LoginPresentationSettings_RotationOrder] CHECK ([RotationOrder] IS NULL OR [RotationOrder] COLLATE Latin1_General_CS_AS IN ('Sequential','Random')),
    CONSTRAINT [CK_LoginPresentationSettings_RotationPeriod] CHECK ([RotationPeriod] IS NULL OR [RotationPeriod] COLLATE Latin1_General_CS_AS IN ('Daily','Weekly')),
    CONSTRAINT [CK_LoginPresentationSettings_Scheduled] CHECK ([ThemeMode] = 'Manual' OR ([RotationPeriod] IS NOT NULL AND [RotationOrder] IS NOT NULL AND [RotationStartDate] IS NOT NULL)),
    CONSTRAINT [CK_LoginPresentationSettings_Shape] CHECK (([BackgroundKind] = 'Bundled' AND [BundledKey] IS NOT NULL AND [AddedImageId] IS NULL) OR ([BackgroundKind] = 'Added' AND [AddedImageId] IS NOT NULL AND [BundledKey] IS NULL)),
    CONSTRAINT [CK_LoginPresentationSettings_Singleton] CHECK ([Id] = '00000000-0000-0000-0000-00000000c01a'),
    CONSTRAINT [CK_LoginPresentationSettings_ThemeMode] CHECK ([ThemeMode] COLLATE Latin1_General_CS_AS IN ('Manual','Scheduled')),
    CONSTRAINT [CK_LoginPresentationSettings_Time] CHECK ([UpdatedAtUtc] >= '2000-01-01' AND [UpdatedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_LoginPresentationSettings_WeekStart] CHECK (([RotationWeekStartDay] IS NULL AND ([RotationPeriod] IS NULL OR [RotationPeriod] = 'Daily')) OR ([RotationPeriod] = 'Weekly' AND [RotationWeekStartDay] COLLATE Latin1_General_CS_AS IN ('Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'))),
    CONSTRAINT [FK_LoginPresentationSettings_LoginBackgroundImages_AddedImageId] FOREIGN KEY ([AddedImageId]) REFERENCES [LoginBackgroundImages] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_LoginPresentationSettings_UserAccounts_UpdatedByUserAccountId] FOREIGN KEY ([UpdatedByUserAccountId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [LoginThemeRotationEntries] (
    [Id] uniqueidentifier NOT NULL,
    [Position] int NOT NULL,
    [Kind] nvarchar(10) NOT NULL,
    [BundledKey] nvarchar(40) NULL,
    [AddedImageId] uniqueidentifier NULL,
    [DisplayMode] nvarchar(10) NOT NULL,
    CONSTRAINT [PK_LoginThemeRotationEntries] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_LoginThemeRotationEntries_BundledKey] CHECK ([BundledKey] IS NULL OR [BundledKey] COLLATE Latin1_General_BIN2 NOT LIKE '%[^a-z0-9-]%'),
    CONSTRAINT [CK_LoginThemeRotationEntries_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Bundled','Added')),
    CONSTRAINT [CK_LoginThemeRotationEntries_Mode] CHECK ([DisplayMode] COLLATE Latin1_General_CS_AS IN ('Tile','Stretch','Fill')),
    CONSTRAINT [CK_LoginThemeRotationEntries_Position] CHECK ([Position] BETWEEN 0 AND 11),
    CONSTRAINT [CK_LoginThemeRotationEntries_Shape] CHECK (([Kind] = 'Bundled' AND [BundledKey] IS NOT NULL AND [AddedImageId] IS NULL) OR ([Kind] = 'Added' AND [AddedImageId] IS NOT NULL AND [BundledKey] IS NULL)),
    CONSTRAINT [FK_LoginThemeRotationEntries_LoginBackgroundImages_AddedImageId] FOREIGN KEY ([AddedImageId]) REFERENCES [LoginBackgroundImages] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ReportBaselineMetrics] (
    [Id] uniqueidentifier NOT NULL,
    [BaselineId] uniqueidentifier NOT NULL,
    [MetricKey] nvarchar(40) NOT NULL,
    [DefinitionVersion] int NOT NULL,
    [NumeratorCount] int NOT NULL,
    [DenominatorCount] int NOT NULL,
    [Rate] decimal(9,4) NULL,
    CONSTRAINT [PK_ReportBaselineMetrics] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ReportBaselineMetrics_Counts] CHECK ([NumeratorCount] >= 0 AND [DenominatorCount] >= 0 AND [DefinitionVersion] >= 1),
    CONSTRAINT [CK_ReportBaselineMetrics_Key] CHECK (LEN(LTRIM(RTRIM([MetricKey]))) > 0),
    CONSTRAINT [CK_ReportBaselineMetrics_Rate] CHECK (([DenominatorCount] = 0 AND [Rate] IS NULL) OR ([DenominatorCount] > 0 AND [Rate] IS NOT NULL AND [Rate] >= 0)),
    CONSTRAINT [FK_ReportBaselineMetrics_ReportBaselines_BaselineId] FOREIGN KEY ([BaselineId]) REFERENCES [ReportBaselines] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PracticeOwnerDesignations] (
    [Id] uniqueidentifier NOT NULL,
    [StaffProfileId] uniqueidentifier NOT NULL,
    [DesignatedAtUtc] datetimeoffset NOT NULL,
    [DesignatedByAccountId] uniqueidentifier NOT NULL,
    [Method] nvarchar(40) NOT NULL,
    [EndedAtUtc] datetimeoffset NULL,
    [Slot] tinyint NOT NULL DEFAULT CAST(1 AS tinyint),
    CONSTRAINT [PK_PracticeOwnerDesignations] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_PracticeOwnerDesignations_StaffProfiles_StaffProfileId] FOREIGN KEY ([StaffProfileId]) REFERENCES [StaffProfiles] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ProviderProfiles] (
    [Id] uniqueidentifier NOT NULL,
    [StaffProfileId] uniqueidentifier NOT NULL,
    [SpecialtyCode] nvarchar(16) NOT NULL,
    [SpecialtyCustomText] nvarchar(100) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [IsActive] bit NOT NULL DEFAULT CAST(1 AS bit),
    [RowVersion] rowversion NOT NULL,
    [AvailabilityRevision] int NOT NULL DEFAULT 0,
    CONSTRAINT [PK_ProviderProfiles] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ProviderProfiles_SpecialtyCode] CHECK ([SpecialtyCode] COLLATE Latin1_General_BIN2 IN (N'GEN', N'HYG', N'ANES', N'DPH', N'ENDO', N'OMFP', N'OMFR', N'OMFS', N'OMED', N'OFP', N'ORTH', N'PED', N'PERIO', N'PROS', N'CUSTOM') AND DATALENGTH([SpecialtyCode]) = DATALENGTH(RTRIM([SpecialtyCode]))),
    CONSTRAINT [CK_ProviderProfiles_SpecialtyCustom] CHECK (([SpecialtyCode] = N'CUSTOM' AND [SpecialtyCustomText] IS NOT NULL AND DATALENGTH([SpecialtyCustomText]) >= 2 AND DATALENGTH([SpecialtyCustomText]) = DATALENGTH(TRIM(CONCAT(NCHAR(9), NCHAR(10), NCHAR(11), NCHAR(12), NCHAR(13), NCHAR(32), NCHAR(133), NCHAR(160), NCHAR(5760), NCHAR(8192), NCHAR(8193), NCHAR(8194), NCHAR(8195), NCHAR(8196), NCHAR(8197), NCHAR(8198), NCHAR(8199), NCHAR(8200), NCHAR(8201), NCHAR(8202), NCHAR(8232), NCHAR(8233), NCHAR(8239), NCHAR(8287), NCHAR(12288)) FROM [SpecialtyCustomText] COLLATE Latin1_General_BIN2))) OR ([SpecialtyCode] <> N'CUSTOM' AND [SpecialtyCustomText] IS NULL)),
    CONSTRAINT [FK_ProviderProfiles_StaffProfiles_StaffProfileId] FOREIGN KEY ([StaffProfileId]) REFERENCES [StaffProfiles] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BillingResponsibilities] (
    [Id] uniqueidentifier NOT NULL,
    [AccountId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Sequence] int NOT NULL,
    [ResponsiblePatientId] uniqueidentifier NOT NULL,
    [EffectiveFrom] date NOT NULL,
    [Reason] nvarchar(500) NULL,
    [SetAtUtc] datetimeoffset NOT NULL,
    [SetByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_BillingResponsibilities] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_BillingResponsibilities_Reason] CHECK ([Reason] IS NULL OR (LEN(LTRIM(RTRIM([Reason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_BillingResponsibilities_Sequence] CHECK ([Sequence] >= 1),
    CONSTRAINT [FK_BillingResponsibilities_BillingAccounts_AccountId] FOREIGN KEY ([AccountId]) REFERENCES [BillingAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingResponsibilities_Patients_ResponsiblePatientId] FOREIGN KEY ([ResponsiblePatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [SafetyAlerts] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Category] nvarchar(20) NOT NULL,
    [Title] nvarchar(200) NOT NULL,
    [Detail] nvarchar(1000) NULL,
    [Severity] nvarchar(10) NOT NULL,
    [SourceNote] nvarchar(300) NOT NULL,
    [SourceItemId] uniqueidentifier NULL,
    [Status] nvarchar(10) NOT NULL,
    [Revision] int NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [ResolvedAtUtc] datetimeoffset NULL,
    [ResolvedByUserId] uniqueidentifier NULL,
    [ResolutionReason] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_SafetyAlerts] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_SafetyAlerts_Category] CHECK ([Category] COLLATE Latin1_General_CS_AS IN ('Condition','Pregnancy','Anticoagulant','AdverseReaction','Custom')),
    CONSTRAINT [CK_SafetyAlerts_ResolvedStamp] CHECK (([Status] = 'Resolved' AND [ResolvedAtUtc] IS NOT NULL AND [ResolvedByUserId] IS NOT NULL AND [ResolutionReason] IS NOT NULL AND LEN(LTRIM(RTRIM([ResolutionReason]))) > 0) OR ([Status] = 'Active' AND [ResolvedAtUtc] IS NULL AND [ResolvedByUserId] IS NULL AND [ResolutionReason] IS NULL)),
    CONSTRAINT [CK_SafetyAlerts_Severity] CHECK ([Severity] COLLATE Latin1_General_CS_AS IN ('Critical','High','Moderate','Low')),
    CONSTRAINT [CK_SafetyAlerts_SourceNotBlank] CHECK (LEN(LTRIM(RTRIM([SourceNote]))) > 0),
    CONSTRAINT [CK_SafetyAlerts_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Active','Resolved')),
    CONSTRAINT [CK_SafetyAlerts_TitleNotBlank] CHECK (LEN(LTRIM(RTRIM([Title]))) > 0),
    CONSTRAINT [FK_SafetyAlerts_ClinicalRecordItems_SourceItemId] FOREIGN KEY ([SourceItemId]) REFERENCES [ClinicalRecordItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_SafetyAlerts_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [MessageRecipients] (
    [MessageId] uniqueidentifier NOT NULL,
    [RecipientUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_MessageRecipients] PRIMARY KEY ([MessageId], [RecipientUserId]),
    CONSTRAINT [FK_MessageRecipients_Messages_MessageId] FOREIGN KEY ([MessageId]) REFERENCES [Messages] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_MessageRecipients_UserAccounts_RecipientUserId] FOREIGN KEY ([RecipientUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientFormEvents] (
    [Id] uniqueidentifier NOT NULL,
    [PatientFormId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [EventType] nvarchar(20) NOT NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [TemplateVersionNumber] int NOT NULL,
    [Detail] nvarchar(400) NULL,
    CONSTRAINT [PK_PatientFormEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_PatientFormEvents_PatientForms_PatientFormId] FOREIGN KEY ([PatientFormId]) REFERENCES [PatientForms] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [SignedFormSnapshots] (
    [Id] uniqueidentifier NOT NULL,
    [PatientFormId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [TemplateId] uniqueidentifier NOT NULL,
    [TemplateKey] nvarchar(60) NOT NULL,
    [Category] nvarchar(30) NOT NULL,
    [TemplateVersionId] uniqueidentifier NOT NULL,
    [TemplateVersionNumber] int NOT NULL,
    [Title] nvarchar(200) NOT NULL,
    [Body] nvarchar(max) NOT NULL,
    [FieldsJson] nvarchar(max) NOT NULL,
    [ResponsesJson] nvarchar(max) NOT NULL,
    [SignerName] nvarchar(200) NOT NULL,
    [SignerRelationship] nvarchar(30) NOT NULL,
    [SignerRelationshipNote] nvarchar(200) NULL,
    [SignatureMethod] nvarchar(30) NOT NULL,
    [SignatureText] nvarchar(200) NOT NULL,
    [Attestation] nvarchar(1000) NOT NULL,
    [SignedAtUtc] datetimeoffset NOT NULL,
    [CapturedByUserId] uniqueidentifier NULL,
    [SnapshotSchemaVersion] int NOT NULL,
    [SnapshotHash] nvarchar(64) NOT NULL,
    CONSTRAINT [PK_SignedFormSnapshots] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_SignedFormSnapshots_PatientForms_PatientFormId] FOREIGN KEY ([PatientFormId]) REFERENCES [PatientForms] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_SignedFormSnapshots_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientMergeMovedRows] (
    [MergeId] uniqueidentifier NOT NULL,
    [TableName] nvarchar(64) NOT NULL,
    [ColumnName] nvarchar(64) NOT NULL,
    [RowKey] nvarchar(100) NOT NULL,
    CONSTRAINT [PK_PatientMergeMovedRows] PRIMARY KEY ([MergeId], [TableName], [ColumnName], [RowKey]),
    CONSTRAINT [CK_PatientMergeMovedRows_Names] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([TableName], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND LEN(REPLACE(REPLACE(REPLACE(REPLACE([ColumnName], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND LEN(REPLACE(REPLACE(REPLACE(REPLACE([RowKey], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0),
    CONSTRAINT [FK_PatientMergeMovedRows_PatientMerges_MergeId] FOREIGN KEY ([MergeId]) REFERENCES [PatientMerges] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientMergeMoves] (
    [MergeId] uniqueidentifier NOT NULL,
    [TableName] nvarchar(100) NOT NULL,
    [ColumnName] nvarchar(100) NOT NULL,
    [RowsMoved] int NOT NULL,
    CONSTRAINT [PK_PatientMergeMoves] PRIMARY KEY ([MergeId], [TableName], [ColumnName]),
    CONSTRAINT [CK_PatientMergeMoves_Names] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([TableName], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND LEN(REPLACE(REPLACE(REPLACE(REPLACE([ColumnName], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0),
    CONSTRAINT [CK_PatientMergeMoves_Rows] CHECK ([RowsMoved] >= 0),
    CONSTRAINT [FK_PatientMergeMoves_PatientMerges_MergeId] FOREIGN KEY ([MergeId]) REFERENCES [PatientMerges] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientMergeResolutions] (
    [Id] uniqueidentifier NOT NULL,
    [MergeId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(10) NOT NULL,
    [Subject] nvarchar(200) NOT NULL,
    [Choice] nvarchar(20) NOT NULL,
    [ReplacedValue] nvarchar(500) NULL,
    CONSTRAINT [PK_PatientMergeResolutions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PatientMergeResolutions_Choice] CHECK ([Choice] COLLATE Latin1_General_CS_AS IN ('KeptSurvivor','TookSource','LeftWithSource')),
    CONSTRAINT [CK_PatientMergeResolutions_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Field','Record')),
    CONSTRAINT [CK_PatientMergeResolutions_Replaced] CHECK ([ReplacedValue] IS NULL OR CHARINDEX(NCHAR(0), [ReplacedValue] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PatientMergeResolutions_Shape] CHECK (([Kind] = 'Field' AND [Choice] IN ('KeptSurvivor','TookSource') AND ([Choice] = 'TookSource' OR [ReplacedValue] IS NULL)) OR ([Kind] = 'Record' AND [Choice] = 'LeftWithSource' AND [ReplacedValue] IS NULL)),
    CONSTRAINT [CK_PatientMergeResolutions_Subject] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Subject], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Subject] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Subject] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [FK_PatientMergeResolutions_PatientMerges_MergeId] FOREIGN KEY ([MergeId]) REFERENCES [PatientMerges] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PatientUnmerges] (
    [Id] uniqueidentifier NOT NULL,
    [MergeId] uniqueidentifier NOT NULL,
    [UnmergeKey] nvarchar(100) NOT NULL,
    [UnmergedByUserId] uniqueidentifier NOT NULL,
    [UnmergedAtUtc] datetimeoffset NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [RowsMovedBack] int NOT NULL,
    CONSTRAINT [PK_PatientUnmerges] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PatientUnmerges_Key] CHECK (LEN(LTRIM(RTRIM([UnmergeKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [UnmergeKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PatientUnmerges_Reason] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Reason], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Reason] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PatientUnmerges_Rows] CHECK ([RowsMovedBack] >= 0),
    CONSTRAINT [CK_PatientUnmerges_Time] CHECK ([UnmergedAtUtc] >= '2000-01-01' AND [UnmergedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_PatientUnmerges_PatientMerges_MergeId] FOREIGN KEY ([MergeId]) REFERENCES [PatientMerges] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PatientUnmerges_UserAccounts_UnmergedByUserId] FOREIGN KEY ([UnmergedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioReadings] (
    [Id] uniqueidentifier NOT NULL,
    [ExamId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NOT NULL,
    [Site] nvarchar(2) NOT NULL,
    [ProbingDepthMm] tinyint NOT NULL,
    [RecessionMm] tinyint NOT NULL,
    [Bleeding] bit NOT NULL,
    [Suppuration] bit NULL,
    [Plaque] bit NULL,
    CONSTRAINT [PK_PerioReadings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioReadings_ProbingDepth] CHECK ([ProbingDepthMm] BETWEEN 0 AND 15),
    CONSTRAINT [CK_PerioReadings_Recession] CHECK ([RecessionMm] BETWEEN 0 AND 15),
    CONSTRAINT [CK_PerioReadings_Site] CHECK ([Site] COLLATE Latin1_General_CS_AS IN ('DB','B','MB','DL','L','ML')),
    CONSTRAINT [CK_PerioReadings_ToothKey] CHECK ([ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48')),
    CONSTRAINT [FK_PerioReadings_PerioExams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [PerioExams] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioSessions] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [StartedAtUtc] datetimeoffset NOT NULL,
    [StartedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [ClosedAtUtc] datetimeoffset NULL,
    [ClosedByUserId] uniqueidentifier NULL,
    [ExamId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PerioSessions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioSessions_ClosingStamp] CHECK (([Status] = 'Draft' AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL) OR ([Status] <> 'Draft' AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL)),
    CONSTRAINT [CK_PerioSessions_ExamMatchesStatus] CHECK (([Status] = 'Finalized' AND [ExamId] IS NOT NULL) OR ([Status] <> 'Finalized' AND [ExamId] IS NULL)),
    CONSTRAINT [CK_PerioSessions_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Draft','Finalized','Abandoned')),
    CONSTRAINT [FK_PerioSessions_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PerioSessions_PerioExams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [PerioExams] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioToothRecords] (
    [Id] uniqueidentifier NOT NULL,
    [ExamId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NOT NULL,
    [Mobility] tinyint NULL,
    [Furcation] tinyint NULL,
    [Excluded] bit NOT NULL,
    CONSTRAINT [PK_PerioToothRecords] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioToothRecords_ExcludedHasNoGrades] CHECK ([Excluded] = 0 OR ([Mobility] IS NULL AND [Furcation] IS NULL)),
    CONSTRAINT [CK_PerioToothRecords_Furcation] CHECK ([Furcation] BETWEEN 0 AND 3),
    CONSTRAINT [CK_PerioToothRecords_FurcationTooth] CHECK ([Furcation] IS NULL OR [ToothKey] COLLATE Latin1_General_CS_AS IN ('14','16','17','18','24','26','27','28','36','37','38','46','47','48')),
    CONSTRAINT [CK_PerioToothRecords_Mobility] CHECK ([Mobility] BETWEEN 0 AND 3),
    CONSTRAINT [CK_PerioToothRecords_ToothKey] CHECK ([ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48')),
    CONSTRAINT [FK_PerioToothRecords_PerioExams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [PerioExams] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PrescriptionDrafts] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Medication] nvarchar(200) NOT NULL,
    [DoseValue] decimal(9,3) NOT NULL,
    [DoseUnit] nvarchar(10) NOT NULL,
    [Frequency] nvarchar(20) NOT NULL,
    [Instructions] nvarchar(500) NULL,
    [QuantityValue] decimal(9,2) NULL,
    [QuantityUnit] nvarchar(10) NULL,
    [Refills] int NULL,
    [ReviewNote] nvarchar(500) NULL,
    [SupersedesPrescriptionId] uniqueidentifier NULL,
    [SafetyFingerprint] char(64) NOT NULL,
    [SafetySnapshot] nvarchar(max) NOT NULL,
    [Status] nvarchar(12) NOT NULL,
    [FinalizedPrescriptionId] uniqueidentifier NULL,
    [DiscardedReason] nvarchar(500) NULL,
    [CreateKey] nvarchar(64) NOT NULL,
    [CreateHash] char(64) NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [UpdatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_PrescriptionDrafts] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PrescriptionDrafts_Dose] CHECK ([DoseValue] > 0 AND (([DoseUnit] COLLATE Latin1_General_CS_AS = 'mg' AND [DoseValue] <= 5000) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'mcg' AND [DoseValue] <= 5000) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'g' AND [DoseValue] <= 10) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'mL' AND [DoseValue] <= 100) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'tablet' AND [DoseValue] <= 10) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'capsule' AND [DoseValue] <= 10) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'drop' AND [DoseValue] <= 20) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'puff' AND [DoseValue] <= 20) OR ([DoseUnit] COLLATE Latin1_General_CS_AS = 'unit' AND [DoseValue] <= 1000))),
    CONSTRAINT [CK_PrescriptionDrafts_Fingerprint] CHECK ([SafetyFingerprint] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([SafetyFingerprint]) = 64),
    CONSTRAINT [CK_PrescriptionDrafts_Frequency] CHECK ([Frequency] COLLATE Latin1_General_CS_AS IN ('Once','Once daily','Twice daily','Three times daily','Four times daily','Every 4 hours','Every 6 hours','Every 8 hours','Every 12 hours','At bedtime','As needed')),
    CONSTRAINT [CK_PrescriptionDrafts_Hash] CHECK ([CreateHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([CreateHash]) = 64),
    CONSTRAINT [CK_PrescriptionDrafts_Instructions] CHECK ([Instructions] IS NULL OR LEN(LTRIM(RTRIM([Instructions]))) > 0),
    CONSTRAINT [CK_PrescriptionDrafts_Key] CHECK (LEN(LTRIM(RTRIM([CreateKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [CreateKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PrescriptionDrafts_Medication] CHECK (LEN(LTRIM(RTRIM([Medication]))) >= 2 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Medication] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_PrescriptionDrafts_Outcome] CHECK ((([Status] = 'Finalized' AND [FinalizedPrescriptionId] IS NOT NULL) OR ([Status] <> 'Finalized' AND [FinalizedPrescriptionId] IS NULL)) AND ([DiscardedReason] IS NULL OR ([Status] = 'Discarded' AND LEN(LTRIM(RTRIM([DiscardedReason]))) > 0))),
    CONSTRAINT [CK_PrescriptionDrafts_Quantity] CHECK (([QuantityValue] IS NULL AND [QuantityUnit] IS NULL) OR ([QuantityValue] IS NOT NULL AND [QuantityUnit] IS NOT NULL AND [QuantityValue] > 0 AND [QuantityValue] <= 1000 AND [QuantityUnit] COLLATE Latin1_General_CS_AS IN ('tablet','capsule','mL','g','tube','bottle','inhaler','unit'))),
    CONSTRAINT [CK_PrescriptionDrafts_Refills] CHECK ([Refills] IS NULL OR ([Refills] >= 0 AND [Refills] <= 12)),
    CONSTRAINT [CK_PrescriptionDrafts_Review] CHECK ([ReviewNote] IS NULL OR LEN(LTRIM(RTRIM([ReviewNote]))) > 0),
    CONSTRAINT [CK_PrescriptionDrafts_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Draft','Finalized','Discarded')),
    CONSTRAINT [CK_PrescriptionDrafts_Times] CHECK ([CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND [UpdatedAtUtc] >= [CreatedAtUtc]),
    CONSTRAINT [CK_PrescriptionDrafts_Unit] CHECK ([DoseUnit] COLLATE Latin1_General_CS_AS IN ('mg','mcg','g','mL','tablet','capsule','drop','puff','unit')),
    CONSTRAINT [FK_PrescriptionDrafts_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDrafts_Prescriptions_FinalizedPrescriptionId] FOREIGN KEY ([FinalizedPrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDrafts_Prescriptions_SupersedesPrescriptionId] FOREIGN KEY ([SupersedesPrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDrafts_UserAccounts_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDrafts_UserAccounts_UpdatedByUserId] FOREIGN KEY ([UpdatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PrescriptionEvents] (
    [Id] uniqueidentifier NOT NULL,
    [PrescriptionId] uniqueidentifier NOT NULL,
    [EventType] nvarchar(14) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [SupersededByPrescriptionId] uniqueidentifier NULL,
    [ActorUserId] uniqueidentifier NOT NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_PrescriptionEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PrescriptionEvents_Reason] CHECK ((([EventType] IN ('Cancelled','Discontinued') AND [Reason] IS NOT NULL) OR ([EventType] NOT IN ('Cancelled','Discontinued') AND [Reason] IS NULL)) AND ([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0)),
    CONSTRAINT [CK_PrescriptionEvents_Superseded] CHECK ((([EventType] = 'Superseded' AND [SupersededByPrescriptionId] IS NOT NULL) OR ([EventType] <> 'Superseded' AND [SupersededByPrescriptionId] IS NULL)) AND ([SupersededByPrescriptionId] IS NULL OR [SupersededByPrescriptionId] <> [PrescriptionId])),
    CONSTRAINT [CK_PrescriptionEvents_Time] CHECK ([OccurredAtUtc] >= '2000-01-01' AND [OccurredAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_PrescriptionEvents_Type] CHECK ([EventType] COLLATE Latin1_General_CS_AS IN ('Finalized','Cancelled','Discontinued','Superseded')),
    CONSTRAINT [FK_PrescriptionEvents_Prescriptions_PrescriptionId] FOREIGN KEY ([PrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionEvents_Prescriptions_SupersededByPrescriptionId] FOREIGN KEY ([SupersededByPrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionEvents_UserAccounts_ActorUserId] FOREIGN KEY ([ActorUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ToothFindingLinks] (
    [Id] uniqueidentifier NOT NULL,
    [FindingId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [LinkType] nvarchar(16) NOT NULL,
    [Reference] nvarchar(100) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_ToothFindingLinks] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ToothFindingLinks_LinkType] CHECK ([LinkType] COLLATE Latin1_General_CS_AS IN ('Diagnosis','TreatmentPlan','Procedure')),
    CONSTRAINT [CK_ToothFindingLinks_ReferenceNotBlank] CHECK (LEN(LTRIM(RTRIM([Reference]))) > 0),
    CONSTRAINT [FK_ToothFindingLinks_ToothFindings_FindingId] FOREIGN KEY ([FindingId]) REFERENCES [ToothFindings] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ToothFindingVersions] (
    [Id] uniqueidentifier NOT NULL,
    [FindingId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [ChangeType] nvarchar(12) NOT NULL,
    [ToothKey] nchar(2) NOT NULL,
    [Surface] nchar(1) NULL,
    [Condition] nvarchar(32) NOT NULL,
    [State] nvarchar(10) NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ToothFindingVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ToothFindingVersions_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Recorded','StateChanged','Withdrawn','Linked')),
    CONSTRAINT [FK_ToothFindingVersions_ToothFindings_FindingId] FOREIGN KEY ([FindingId]) REFERENCES [ToothFindings] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [CompletionSets] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RequestHash] char(64) NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    [PlanRevisionNumber] int NOT NULL,
    [ItemCount] int NOT NULL,
    [AdoptionReason] nvarchar(500) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_CompletionSets] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_CompletionSets_AdoptionReason] CHECK ([AdoptionReason] IS NULL OR (LEN(LTRIM(RTRIM([AdoptionReason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [AdoptionReason] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_CompletionSets_Counts] CHECK ([ItemCount] >= 1 AND [PlanRevisionNumber] >= 1),
    CONSTRAINT [CK_CompletionSets_Hash] CHECK (LEN([RequestHash]) = 64 AND [RequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%'),
    CONSTRAINT [CK_CompletionSets_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [FK_CompletionSets_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletionSets_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanCopyIssues] (
    [Id] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [RevisionNumber] int NOT NULL,
    [ItemStateCutoffJson] nvarchar(max) NOT NULL,
    [ReferenceCodeAtIssue] nvarchar(100) NULL,
    [IssuedAtUtc] datetimeoffset NOT NULL,
    [IssuedByUserId] uniqueidentifier NOT NULL,
    [TemplateVersion] nvarchar(8) NOT NULL,
    [EnvelopeJson] nvarchar(max) NOT NULL,
    [RenderBundleId] nvarchar(200) NULL,
    [ContentHash] nvarchar(64) NULL,
    [IdempotencyKey] nvarchar(100) NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_TreatmentPlanCopyIssues] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlanCopyIssues_Revision] CHECK ([RevisionNumber] >= 1),
    CONSTRAINT [CK_TreatmentPlanCopyIssues_Template] CHECK ([TemplateVersion] = 'v2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v3' AND DATALENGTH([TemplateVersion]) = 4)),
    CONSTRAINT [FK_TreatmentPlanCopyIssues_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanCopyIssues_UserAccounts_IssuedByUserId] FOREIGN KEY ([IssuedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanEvents] (
    [Id] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [EventNumber] int NOT NULL,
    [ChangeType] nvarchar(20) NOT NULL,
    [ItemId] uniqueidentifier NULL,
    [Title] nvarchar(120) NULL,
    [Reason] nvarchar(500) NULL,
    [RevisionNumber] int NULL,
    [ActorUserId] uniqueidentifier NOT NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_TreatmentPlanEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlanEvents_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Created','ItemAdded','ItemWithdrawn','Renamed','Withdrawn','Revised','ReferenceCodeSet','ItemAccepted','ItemDeclined','PlanAccepted','PlanDeclined','ItemScheduled','ItemUnscheduled','ItemCompleted','AppointmentLinked','AppointmentUnlinked','TargetDateSet','TargetDateCleared')),
    CONSTRAINT [CK_TreatmentPlanEvents_Item] CHECK (([ChangeType] IN ('ItemAdded','ItemWithdrawn','ItemAccepted','ItemDeclined','ItemScheduled','ItemUnscheduled','ItemCompleted','AppointmentLinked','AppointmentUnlinked','TargetDateSet','TargetDateCleared') AND [ItemId] IS NOT NULL) OR ([ChangeType] NOT IN ('ItemAdded','ItemWithdrawn','ItemAccepted','ItemDeclined','ItemScheduled','ItemUnscheduled','ItemCompleted','AppointmentLinked','AppointmentUnlinked','TargetDateSet','TargetDateCleared') AND [ItemId] IS NULL)),
    CONSTRAINT [CK_TreatmentPlanEvents_Number] CHECK ([EventNumber] >= 1),
    CONSTRAINT [CK_TreatmentPlanEvents_Reason] CHECK ([ChangeType] NOT IN ('ItemWithdrawn','Withdrawn','ItemDeclined','PlanDeclined','Revised','AppointmentUnlinked') OR ([Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0)),
    CONSTRAINT [CK_TreatmentPlanEvents_RevisionNumber] CHECK ([RevisionNumber] IS NULL OR [RevisionNumber] >= 1),
    CONSTRAINT [CK_TreatmentPlanEvents_Title] CHECK (([ChangeType] IN ('Created','Renamed') AND [Title] IS NOT NULL AND LEN(LTRIM(RTRIM([Title]))) > 0) OR ([ChangeType] NOT IN ('Created','Renamed') AND [Title] IS NULL)),
    CONSTRAINT [FK_TreatmentPlanEvents_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanRevisions] (
    [Id] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [RevisionNumber] int NOT NULL,
    [ChangeType] nvarchar(20) NOT NULL,
    [EventNumber] int NOT NULL,
    [Title] nvarchar(120) NOT NULL,
    [ClinicalRationale] nvarchar(2000) NULL,
    [PatientExplanation] nvarchar(2000) NULL,
    [Reason] nvarchar(500) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_TreatmentPlanRevisions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlanRevisions_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Created','ItemAdded','ItemWithdrawn','Renamed','Revised')),
    CONSTRAINT [CK_TreatmentPlanRevisions_Number] CHECK ([RevisionNumber] >= 1 AND [EventNumber] >= 1),
    CONSTRAINT [CK_TreatmentPlanRevisions_Text] CHECK (([ClinicalRationale] IS NULL OR LEN(LTRIM(RTRIM([ClinicalRationale]))) > 0) AND ([PatientExplanation] IS NULL OR LEN(LTRIM(RTRIM([PatientExplanation]))) > 0) AND ([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0)),
    CONSTRAINT [CK_TreatmentPlanRevisions_Title] CHECK (LEN(LTRIM(RTRIM([Title]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Title] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [FK_TreatmentPlanRevisions_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Appointments] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ProviderProfileId] uniqueidentifier NOT NULL,
    [OperatoryId] uniqueidentifier NOT NULL,
    [AppointmentTypeId] uniqueidentifier NOT NULL,
    [StartUtc] datetimeoffset NOT NULL,
    [EndUtc] datetimeoffset NOT NULL,
    [DurationMinutes] int NOT NULL,
    [Status] nvarchar(20) NOT NULL,
    [ScheduleKey] nvarchar(100) NULL,
    [Notes] nvarchar(1000) NULL,
    [CancelReason] nvarchar(400) NULL,
    [CancelCategory] nvarchar(20) NULL,
    [StatusChangedAtUtc] datetimeoffset NULL,
    [StatusChangedByUserId] uniqueidentifier NULL,
    [FlowState] nvarchar(20) NOT NULL DEFAULT N'Scheduled',
    [FlowChangedAtUtc] datetimeoffset NULL,
    [FlowChangedByUserId] uniqueidentifier NULL,
    [VisitProviderProfileId] uniqueidentifier NULL,
    [VisitOperatoryId] uniqueidentifier NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Appointments] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Appointments_CancelCategory] CHECK ([CancelCategory] IS NULL OR ([Status] = 'Cancelled' AND [CancelCategory] COLLATE Latin1_General_CS_AS IN ('patient','office','provider','weather','other'))),
    CONSTRAINT [CK_Appointments_FlowNeedsScheduled] CHECK ([FlowState] = 'Scheduled' OR [Status] = 'Scheduled'),
    CONSTRAINT [CK_Appointments_FlowState] CHECK ([FlowState] COLLATE Latin1_General_CS_AS IN ('Scheduled','Confirmed','CheckedIn','Ready','Seated','InTreatment','CheckedOut','Completed')),
    CONSTRAINT [CK_Appointments_Period] CHECK ([EndUtc] > [StartUtc]),
    CONSTRAINT [FK_Appointments_AppointmentTypes_AppointmentTypeId] FOREIGN KEY ([AppointmentTypeId]) REFERENCES [AppointmentTypes] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Appointments_Operatories_OperatoryId] FOREIGN KEY ([OperatoryId]) REFERENCES [Operatories] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Appointments_Operatories_VisitOperatoryId] FOREIGN KEY ([VisitOperatoryId]) REFERENCES [Operatories] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Appointments_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Appointments_ProviderProfiles_ProviderProfileId] FOREIGN KEY ([ProviderProfileId]) REFERENCES [ProviderProfiles] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Appointments_ProviderProfiles_VisitProviderProfileId] FOREIGN KEY ([VisitProviderProfileId]) REFERENCES [ProviderProfiles] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ProviderBlockedTimes] (
    [Id] uniqueidentifier NOT NULL,
    [ProviderProfileId] uniqueidentifier NOT NULL,
    [StartUtc] datetimeoffset NOT NULL,
    [EndUtc] datetimeoffset NOT NULL,
    [Reason] nvarchar(200) NULL,
    [CalendarLabel] nvarchar(20) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ProviderBlockedTimes] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ProviderBlockedTimes_CalendarLabel] CHECK ([CalendarLabel] IS NULL OR [CalendarLabel] COLLATE Latin1_General_CS_AS IN ('lunch','meeting','training','unavailable','other')),
    CONSTRAINT [FK_ProviderBlockedTimes_ProviderProfiles_ProviderProfileId] FOREIGN KEY ([ProviderProfileId]) REFERENCES [ProviderProfiles] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ProviderWeeklyAvailabilities] (
    [Id] uniqueidentifier NOT NULL,
    [ProviderProfileId] uniqueidentifier NOT NULL,
    [DayOfWeek] int NOT NULL,
    [StartLocal] time NOT NULL,
    [EndLocal] time NOT NULL,
    CONSTRAINT [PK_ProviderWeeklyAvailabilities] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ProviderWeeklyAvailabilities_ProviderProfiles_ProviderProfileId] FOREIGN KEY ([ProviderProfileId]) REFERENCES [ProviderProfiles] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [SafetyAlertAcknowledgements] (
    [Id] uniqueidentifier NOT NULL,
    [AlertId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [UserId] uniqueidentifier NOT NULL,
    [Revision] int NOT NULL,
    [AcknowledgedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_SafetyAlertAcknowledgements] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_SafetyAlertAcknowledgements_SafetyAlerts_AlertId] FOREIGN KEY ([AlertId]) REFERENCES [SafetyAlerts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [SafetyAlertVersions] (
    [Id] uniqueidentifier NOT NULL,
    [AlertId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [ChangeType] nvarchar(10) NOT NULL,
    [Category] nvarchar(20) NOT NULL,
    [Title] nvarchar(200) NOT NULL,
    [Detail] nvarchar(1000) NULL,
    [Severity] nvarchar(10) NOT NULL,
    [SourceNote] nvarchar(300) NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_SafetyAlertVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_SafetyAlertVersions_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Created','Changed','Resolved','Reopened')),
    CONSTRAINT [FK_SafetyAlertVersions_SafetyAlerts_AlertId] FOREIGN KEY ([AlertId]) REFERENCES [SafetyAlerts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioSessionReadings] (
    [Id] uniqueidentifier NOT NULL,
    [SessionId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NOT NULL,
    [Site] nvarchar(2) NOT NULL,
    [ProbingDepthMm] tinyint NOT NULL,
    [RecessionMm] tinyint NOT NULL,
    [Bleeding] bit NOT NULL,
    [Suppuration] bit NULL,
    [Plaque] bit NULL,
    CONSTRAINT [PK_PerioSessionReadings] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioSessionReadings_ProbingDepth] CHECK ([ProbingDepthMm] BETWEEN 0 AND 15),
    CONSTRAINT [CK_PerioSessionReadings_Recession] CHECK ([RecessionMm] BETWEEN 0 AND 15),
    CONSTRAINT [CK_PerioSessionReadings_Site] CHECK ([Site] COLLATE Latin1_General_CS_AS IN ('DB','B','MB','DL','L','ML')),
    CONSTRAINT [CK_PerioSessionReadings_ToothKey] CHECK ([ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48')),
    CONSTRAINT [FK_PerioSessionReadings_PerioSessions_SessionId] FOREIGN KEY ([SessionId]) REFERENCES [PerioSessions] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioSessionTeeth] (
    [Id] uniqueidentifier NOT NULL,
    [SessionId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NOT NULL,
    [Mobility] tinyint NULL,
    [Furcation] tinyint NULL,
    [Excluded] bit NOT NULL,
    CONSTRAINT [PK_PerioSessionTeeth] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioSessionTeeth_ExcludedHasNoGrades] CHECK ([Excluded] = 0 OR ([Mobility] IS NULL AND [Furcation] IS NULL)),
    CONSTRAINT [CK_PerioSessionTeeth_Furcation] CHECK ([Furcation] BETWEEN 0 AND 3),
    CONSTRAINT [CK_PerioSessionTeeth_FurcationTooth] CHECK ([Furcation] IS NULL OR [ToothKey] COLLATE Latin1_General_CS_AS IN ('14','16','17','18','24','26','27','28','36','37','38','46','47','48')),
    CONSTRAINT [CK_PerioSessionTeeth_Mobility] CHECK ([Mobility] BETWEEN 0 AND 3),
    CONSTRAINT [CK_PerioSessionTeeth_ToothKey] CHECK ([ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48')),
    CONSTRAINT [FK_PerioSessionTeeth_PerioSessions_SessionId] FOREIGN KEY ([SessionId]) REFERENCES [PerioSessions] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PrescriptionDetails] (
    [PrescriptionId] uniqueidentifier NOT NULL,
    [DraftId] uniqueidentifier NULL,
    [SupersedesPrescriptionId] uniqueidentifier NULL,
    [Instructions] nvarchar(500) NOT NULL,
    [QuantityValue] decimal(9,2) NOT NULL,
    [QuantityUnit] nvarchar(10) NOT NULL,
    [Refills] int NOT NULL,
    [SafetyFingerprint] char(64) NOT NULL,
    [SafetySnapshot] nvarchar(max) NOT NULL,
    [FinalizedByUserId] uniqueidentifier NOT NULL,
    [FinalizedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_PrescriptionDetails] PRIMARY KEY ([PrescriptionId]),
    CONSTRAINT [CK_PrescriptionDetails_Finalized] CHECK ([FinalizedAtUtc] >= '2000-01-01' AND [FinalizedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_PrescriptionDetails_Fingerprint] CHECK ([SafetyFingerprint] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([SafetyFingerprint]) = 64),
    CONSTRAINT [CK_PrescriptionDetails_Instructions] CHECK (LEN(LTRIM(RTRIM([Instructions]))) > 0),
    CONSTRAINT [CK_PrescriptionDetails_Quantity] CHECK ([QuantityValue] > 0 AND [QuantityValue] <= 1000 AND [QuantityUnit] COLLATE Latin1_General_CS_AS IN ('tablet','capsule','mL','g','tube','bottle','inhaler','unit')),
    CONSTRAINT [CK_PrescriptionDetails_Refills] CHECK ([Refills] >= 0 AND [Refills] <= 12),
    CONSTRAINT [CK_PrescriptionDetails_Supersedes] CHECK ([SupersedesPrescriptionId] IS NULL OR [SupersedesPrescriptionId] <> [PrescriptionId]),
    CONSTRAINT [FK_PrescriptionDetails_PrescriptionDrafts_DraftId] FOREIGN KEY ([DraftId]) REFERENCES [PrescriptionDrafts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDetails_Prescriptions_PrescriptionId] FOREIGN KEY ([PrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDetails_Prescriptions_SupersedesPrescriptionId] FOREIGN KEY ([SupersedesPrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionDetails_UserAccounts_FinalizedByUserId] FOREIGN KEY ([FinalizedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PrescriptionIssues] (
    [Id] uniqueidentifier NOT NULL,
    [PrescriptionId] uniqueidentifier NOT NULL,
    [IssueKind] nvarchar(10) NOT NULL,
    [IssuedAtUtc] datetimeoffset NOT NULL,
    [IssuedByUserId] uniqueidentifier NOT NULL,
    [TemplateVersion] nvarchar(8) NOT NULL,
    [StatusAtIssue] nvarchar(14) NOT NULL,
    [EventCutoffId] uniqueidentifier NULL,
    [EnvelopeJson] nvarchar(max) NOT NULL,
    [RenderBundleId] nvarchar(200) NULL,
    [ContentHash] nvarchar(64) NULL,
    [IdempotencyKey] nvarchar(100) NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_PrescriptionIssues] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PrescriptionIssues_Kind] CHECK ([IssueKind] COLLATE Latin1_General_CS_AS IN ('Print','RecordCopy')),
    CONSTRAINT [CK_PrescriptionIssues_Print] CHECK ([IssueKind] <> 'Print' OR [StatusAtIssue] = 'Active'),
    CONSTRAINT [CK_PrescriptionIssues_Template] CHECK ([TemplateVersion] = 'p2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'p3' AND DATALENGTH([TemplateVersion]) = 4)),
    CONSTRAINT [FK_PrescriptionIssues_PrescriptionEvents_EventCutoffId] FOREIGN KEY ([EventCutoffId]) REFERENCES [PrescriptionEvents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionIssues_Prescriptions_PrescriptionId] FOREIGN KEY ([PrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PrescriptionIssues_UserAccounts_IssuedByUserId] FOREIGN KEY ([IssuedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanRevisionPhases] (
    [Id] uniqueidentifier NOT NULL,
    [RevisionId] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [PhaseNumber] int NOT NULL,
    [Name] nvarchar(80) NOT NULL,
    [PlannedVisit] nvarchar(120) NULL,
    [TargetDate] date NULL,
    CONSTRAINT [PK_TreatmentPlanRevisionPhases] PRIMARY KEY ([Id]),
    CONSTRAINT [AK_TreatmentPlanRevisionPhases_RevisionId_PhaseNumber] UNIQUE ([RevisionId], [PhaseNumber]),
    CONSTRAINT [CK_TreatmentPlanRevisionPhases_Name] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Name] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_TreatmentPlanRevisionPhases_Number] CHECK ([PhaseNumber] >= 1 AND [PhaseNumber] <= 12),
    CONSTRAINT [CK_TreatmentPlanRevisionPhases_Visit] CHECK ([PlannedVisit] IS NULL OR (LEN(LTRIM(RTRIM([PlannedVisit]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [PlannedVisit] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [FK_TreatmentPlanRevisionPhases_TreatmentPlanRevisions_RevisionId] FOREIGN KEY ([RevisionId]) REFERENCES [TreatmentPlanRevisions] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [AppointmentEvents] (
    [Id] uniqueidentifier NOT NULL,
    [AppointmentId] uniqueidentifier NOT NULL,
    [EventType] nvarchar(20) NOT NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [PreviousStartUtc] datetimeoffset NULL,
    [PreviousProviderProfileId] uniqueidentifier NULL,
    [PreviousOperatoryId] uniqueidentifier NULL,
    [Detail] nvarchar(400) NULL,
    [Reason] nvarchar(500) NULL,
    [Category] nvarchar(20) NULL,
    [NewStartUtc] datetimeoffset NULL,
    [NewProviderProfileId] uniqueidentifier NULL,
    [NewProviderName] nvarchar(120) NULL,
    [NewOperatoryId] uniqueidentifier NULL,
    [NewOperatoryName] nvarchar(120) NULL,
    CONSTRAINT [PK_AppointmentEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_AppointmentEvents_Destination] CHECK (([NewStartUtc] IS NULL AND [NewProviderProfileId] IS NULL AND [NewOperatoryId] IS NULL) OR [EventType] IN ('Rescheduled','ProviderReassigned','RoomChanged')),
    CONSTRAINT [CK_AppointmentEvents_NewOperatory] CHECK (([NewOperatoryId] IS NULL AND [NewOperatoryName] IS NULL) OR ([NewOperatoryId] IS NOT NULL AND [NewOperatoryName] IS NOT NULL AND LEN(LTRIM(RTRIM([NewOperatoryName]))) > 0)),
    CONSTRAINT [CK_AppointmentEvents_NewProvider] CHECK (([NewProviderProfileId] IS NULL AND [NewProviderName] IS NULL) OR ([NewProviderProfileId] IS NOT NULL AND [NewProviderName] IS NOT NULL AND LEN(LTRIM(RTRIM([NewProviderName]))) > 0)),
    CONSTRAINT [CK_AppointmentEvents_Reason] CHECK ([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0),
    CONSTRAINT [FK_AppointmentEvents_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Encounters] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [AppointmentId] uniqueidentifier NULL,
    [EncounterAtUtc] datetimeoffset NOT NULL,
    [StartKey] nvarchar(100) NULL,
    [Status] nvarchar(10) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [FinalizedAtUtc] datetimeoffset NULL,
    [FinalizedByUserId] uniqueidentifier NULL,
    [SignedAtUtc] datetimeoffset NULL,
    [SignedByUserId] uniqueidentifier NULL,
    [TemplateId] uniqueidentifier NULL,
    [TemplateName] nvarchar(120) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Encounters] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Encounters_FinalizedStamp] CHECK (([Status] = 'Finalized' AND [FinalizedAtUtc] IS NOT NULL AND [FinalizedByUserId] IS NOT NULL) OR ([Status] = 'Draft' AND [FinalizedAtUtc] IS NULL AND [FinalizedByUserId] IS NULL)),
    CONSTRAINT [CK_Encounters_SignedStamp] CHECK (([SignedAtUtc] IS NULL AND [SignedByUserId] IS NULL) OR ([SignedAtUtc] IS NOT NULL AND [SignedByUserId] IS NOT NULL)),
    CONSTRAINT [CK_Encounters_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Draft','Finalized')),
    CONSTRAINT [FK_Encounters_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Encounters_NoteTemplates_TemplateId] FOREIGN KEY ([TemplateId]) REFERENCES [NoteTemplates] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Encounters_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [VisitCheckoutOutcomes] (
    [Id] uniqueidentifier NOT NULL,
    [AppointmentId] uniqueidentifier NOT NULL,
    [ItemCode] nvarchar(20) NOT NULL,
    [OutcomeCode] nvarchar(30) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [LinkedLedgerEntryNumber] int NULL,
    [LinkedAppointmentId] uniqueidentifier NULL,
    [ActorUserId] uniqueidentifier NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    [SupersedesId] uniqueidentifier NULL,
    [IdempotencyKey] nvarchar(100) NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_VisitCheckoutOutcomes] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_VisitCheckoutOutcomes_Key] CHECK (LEN([IdempotencyKey]) > 0),
    CONSTRAINT [CK_VisitCheckoutOutcomes_Ledger] CHECK (([OutcomeCode] IN ('payment_recorded','waived') AND [LinkedLedgerEntryNumber] IS NOT NULL AND [LinkedLedgerEntryNumber] > 0) OR ([OutcomeCode] NOT IN ('payment_recorded','waived') AND [LinkedLedgerEntryNumber] IS NULL)),
    CONSTRAINT [CK_VisitCheckoutOutcomes_LinkedAppointment] CHECK ([LinkedAppointmentId] IS NULL OR ([ItemCode] = 'follow_up' AND [LinkedAppointmentId] <> [AppointmentId])),
    CONSTRAINT [CK_VisitCheckoutOutcomes_Pair] CHECK ([ItemCode] COLLATE Latin1_General_CS_AS IN ('departure','follow_up','financial') AND (([ItemCode] = 'departure' AND [OutcomeCode] COLLATE Latin1_General_CS_AS IN ('patient_left')) OR ([ItemCode] = 'follow_up' AND [OutcomeCode] COLLATE Latin1_General_CS_AS IN ('not_clinically_required','patient_declined','deferred')) OR ([ItemCode] = 'financial' AND [OutcomeCode] COLLATE Latin1_General_CS_AS IN ('payment_recorded','waived','payment_plan','insurance_to_bill','send_statement','waiver_requested')))),
    CONSTRAINT [CK_VisitCheckoutOutcomes_Reason] CHECK (([Reason] IS NULL OR LEN(REPLACE(REPLACE(REPLACE(REPLACE([Reason], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0) AND ([OutcomeCode] NOT IN ('deferred','waiver_requested') OR [Reason] IS NOT NULL)),
    CONSTRAINT [CK_VisitCheckoutOutcomes_Supersedes] CHECK ([SupersedesId] IS NULL OR [SupersedesId] <> [Id]),
    CONSTRAINT [CK_VisitCheckoutOutcomes_Time] CHECK ([RecordedAtUtc] >= '2000-01-01' AND [RecordedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_VisitCheckoutOutcomes_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_VisitCheckoutOutcomes_Appointments_LinkedAppointmentId] FOREIGN KEY ([LinkedAppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_VisitCheckoutOutcomes_UserAccounts_ActorUserId] FOREIGN KEY ([ActorUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_VisitCheckoutOutcomes_VisitCheckoutOutcomes_SupersedesId] FOREIGN KEY ([SupersedesId]) REFERENCES [VisitCheckoutOutcomes] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ClinicalRecordEvents] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Section] nvarchar(20) NOT NULL,
    [EventType] nvarchar(24) NOT NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [EncounterId] uniqueidentifier NULL,
    [Detail] nvarchar(400) NULL,
    CONSTRAINT [PK_ClinicalRecordEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ClinicalRecordEvents_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ClinicalRecordEvents_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ClinicalRecordItemVersions] (
    [Id] uniqueidentifier NOT NULL,
    [ItemId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [ChangeType] nvarchar(16) NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Name] nvarchar(200) NOT NULL,
    [Detail] nvarchar(1000) NULL,
    [Reaction] nvarchar(200) NULL,
    [Severity] nvarchar(10) NULL,
    [Dose] nvarchar(100) NULL,
    [Frequency] nvarchar(100) NULL,
    [Status] nvarchar(12) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [EncounterId] uniqueidentifier NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ClinicalRecordItemVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ClinicalRecordItemVersions_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Added','Changed','StatusChanged','RemovedInError')),
    CONSTRAINT [FK_ClinicalRecordItemVersions_ClinicalRecordItems_ItemId] FOREIGN KEY ([ItemId]) REFERENCES [ClinicalRecordItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ClinicalRecordItemVersions_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Diagnoses] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [Label] nvarchar(200) NOT NULL,
    [ToothKey] nchar(2) NULL,
    [Notes] nvarchar(1000) NULL,
    [TreatmentPlanReference] nvarchar(100) NULL,
    [CodingSystem] nvarchar(10) NULL,
    [Code] nvarchar(30) NULL,
    [Source] nvarchar(10) NOT NULL DEFAULT N'Manual',
    [SourceNote] nvarchar(200) NULL,
    [RegionKey] nvarchar(12) NULL,
    [Status] nvarchar(10) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [WithdrawnAtUtc] datetimeoffset NULL,
    [WithdrawnByUserId] uniqueidentifier NULL,
    [WithdrawnReason] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Diagnoses] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Diagnoses_CodeChars] CHECK ([Code] IS NULL OR REPLACE([Code], N'-', N'') COLLATE Latin1_General_BIN2 NOT LIKE N'%[^A-Za-z0-9._]%'),
    CONSTRAINT [CK_Diagnoses_CodingPair] CHECK (([CodingSystem] IS NULL AND [Code] IS NULL) OR ([CodingSystem] IS NOT NULL AND [Code] IS NOT NULL AND LEN(LTRIM(RTRIM([Code]))) > 0)),
    CONSTRAINT [CK_Diagnoses_CodingSystem] CHECK ([CodingSystem] IS NULL OR [CodingSystem] COLLATE Latin1_General_CS_AS IN ('ICD-10-CM','SNODENT','Local')),
    CONSTRAINT [CK_Diagnoses_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0),
    CONSTRAINT [CK_Diagnoses_Label] CHECK (LEN(LTRIM(RTRIM([Label]))) > 0),
    CONSTRAINT [CK_Diagnoses_LabelLine] CHECK (PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Label] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Diagnoses_PlanReference] CHECK ([TreatmentPlanReference] IS NULL OR LEN(LTRIM(RTRIM([TreatmentPlanReference]))) > 0),
    CONSTRAINT [CK_Diagnoses_PlanReferenceLine] CHECK ([TreatmentPlanReference] IS NULL OR PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [TreatmentPlanReference] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Diagnoses_Region] CHECK ([RegionKey] IS NULL OR ([RegionKey] COLLATE Latin1_General_CS_AS IN ('FullMouth','UpperArch','LowerArch','UpperRight','UpperLeft','LowerRight','LowerLeft','SoftTissue','Tmj') AND [ToothKey] IS NULL)),
    CONSTRAINT [CK_Diagnoses_Source] CHECK ([Source] COLLATE Latin1_General_CS_AS IN ('Manual','Imported','Mapped')),
    CONSTRAINT [CK_Diagnoses_SourceNote] CHECK ([SourceNote] IS NULL OR ([Source] <> 'Manual' AND LEN(LTRIM(RTRIM([SourceNote]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [SourceNote] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_Diagnoses_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Active','Resolved','Withdrawn')),
    CONSTRAINT [CK_Diagnoses_ToothKey] CHECK ([ToothKey] IS NULL OR [ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48','51','52','53','54','55','61','62','63','64','65','71','72','73','74','75','81','82','83','84','85')),
    CONSTRAINT [CK_Diagnoses_WithdrawnStamp] CHECK (([Status] = 'Withdrawn' AND [WithdrawnAtUtc] IS NOT NULL AND [WithdrawnByUserId] IS NOT NULL AND [WithdrawnReason] IS NOT NULL AND LEN(LTRIM(RTRIM([WithdrawnReason]))) > 0) OR ([Status] IN ('Active','Resolved') AND [WithdrawnAtUtc] IS NULL AND [WithdrawnByUserId] IS NULL AND [WithdrawnReason] IS NULL)),
    CONSTRAINT [FK_Diagnoses_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Diagnoses_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Documents] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [CategoryId] uniqueidentifier NOT NULL,
    [DocumentDate] date NOT NULL,
    [Description] nvarchar(500) NULL,
    [DuplicateOfDocumentId] uniqueidentifier NULL,
    [OriginalFileName] nvarchar(255) NOT NULL,
    [DetectedType] nvarchar(10) NOT NULL,
    [ContentType] nvarchar(100) NOT NULL,
    [SizeBytes] bigint NOT NULL,
    [Sha256] char(64) NOT NULL,
    [BlobId] uniqueidentifier NOT NULL,
    [ImportedByUserId] uniqueidentifier NOT NULL,
    [ImportedAtUtc] datetimeoffset NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RequestHash] char(64) NOT NULL,
    [EncounterId] uniqueidentifier NULL,
    [ToothKey] nchar(2) NULL,
    [RegionKey] nvarchar(20) NULL,
    [Status] nvarchar(10) NOT NULL DEFAULT N'Active',
    [InactiveReason] nvarchar(500) NULL,
    [InactivatedByUserId] uniqueidentifier NULL,
    [InactivatedAtUtc] datetimeoffset NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Documents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Documents_ContentType] CHECK (LEN(LTRIM(RTRIM([ContentType]))) > 0),
    CONSTRAINT [CK_Documents_Date] CHECK ([DocumentDate] >= '1900-01-01' AND [DocumentDate] < '2200-01-01'),
    CONSTRAINT [CK_Documents_Description] CHECK ([Description] IS NULL OR (LEN(LTRIM(RTRIM([Description]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Description] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_Documents_Hash] CHECK ([Sha256] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([Sha256]) = 64),
    CONSTRAINT [CK_Documents_Imported] CHECK ([ImportedAtUtc] >= '2000-01-01' AND [ImportedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_Documents_Inactive] CHECK (([Status] = 'Active' AND [InactiveReason] IS NULL AND [InactivatedByUserId] IS NULL AND [InactivatedAtUtc] IS NULL) OR ([Status] = 'Inactive' AND [InactiveReason] IS NOT NULL AND LEN(LTRIM(RTRIM([InactiveReason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [InactiveReason] COLLATE Latin1_General_BIN2) = 0 AND [InactivatedByUserId] IS NOT NULL AND [InactivatedAtUtc] IS NOT NULL)),
    CONSTRAINT [CK_Documents_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Documents_Name] CHECK (LEN(LTRIM(RTRIM([OriginalFileName]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [OriginalFileName] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_Documents_NotOwnDuplicate] CHECK ([DuplicateOfDocumentId] IS NULL OR [DuplicateOfDocumentId] <> [Id]),
    CONSTRAINT [CK_Documents_Region] CHECK ([RegionKey] IS NULL OR ([RegionKey] COLLATE Latin1_General_CS_AS IN ('FullMouth','UpperArch','LowerArch','UpperRight','UpperLeft','LowerRight','LowerLeft','SoftTissue','Tmj') AND [ToothKey] IS NULL)),
    CONSTRAINT [CK_Documents_RequestHash] CHECK ([RequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%' AND LEN([RequestHash]) = 64),
    CONSTRAINT [CK_Documents_Size] CHECK ([SizeBytes] > 0 AND [SizeBytes] <= 1073741824),
    CONSTRAINT [CK_Documents_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Active','Inactive')),
    CONSTRAINT [CK_Documents_ToothKey] CHECK ([ToothKey] IS NULL OR [ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48','51','52','53','54','55','61','62','63','64','65','71','72','73','74','75','81','82','83','84','85')),
    CONSTRAINT [CK_Documents_Type] CHECK ([DetectedType] COLLATE Latin1_General_CS_AS IN ('pdf','png','jpeg','tiff','other')),
    CONSTRAINT [FK_Documents_DocumentCategories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [DocumentCategories] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Documents_Documents_DuplicateOfDocumentId] FOREIGN KEY ([DuplicateOfDocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Documents_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Documents_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Documents_UserAccounts_ImportedByUserId] FOREIGN KEY ([ImportedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Documents_UserAccounts_InactivatedByUserId] FOREIGN KEY ([InactivatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [EncounterAddenda] (
    [Id] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [Text] nvarchar(4000) NOT NULL,
    [ClientKey] nvarchar(100) NOT NULL,
    [Section] nvarchar(30) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_EncounterAddenda] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_EncounterAddenda_TextNotBlank] CHECK (LEN(LTRIM(RTRIM([Text]))) > 0),
    CONSTRAINT [FK_EncounterAddenda_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [EncounterEntries] (
    [Id] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [Name] nvarchar(200) NOT NULL,
    [Detail] nvarchar(1000) NULL,
    [Reaction] nvarchar(200) NULL,
    [Severity] nvarchar(10) NULL,
    [Dose] nvarchar(100) NULL,
    [Frequency] nvarchar(100) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RemovedAtUtc] datetimeoffset NULL,
    [RemovedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_EncounterEntries] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_EncounterEntries_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('MedicalHistory','DentalHistory','Allergy','Medication')),
    CONSTRAINT [CK_EncounterEntries_NameNotBlank] CHECK (LEN(LTRIM(RTRIM([Name]))) > 0),
    CONSTRAINT [CK_EncounterEntries_Severity] CHECK ([Severity] IS NULL OR [Severity] COLLATE Latin1_General_CS_AS IN ('Mild','Moderate','Severe')),
    CONSTRAINT [FK_EncounterEntries_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [EncounterEvents] (
    [Id] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [EventType] nvarchar(20) NOT NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [Detail] nvarchar(400) NULL,
    CONSTRAINT [PK_EncounterEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_EncounterEvents_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_EncounterEvents_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [EncounterNotes] (
    [Id] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [Section] nvarchar(20) NOT NULL,
    [Body] nvarchar(max) NOT NULL,
    [Required] bit NOT NULL,
    [StarterText] nvarchar(2000) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_EncounterNotes] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_EncounterNotes_Section] CHECK ([Section] COLLATE Latin1_General_CS_AS IN ('Subjective','Objective','Assessment','Plan','Progress','Treatment')),
    CONSTRAINT [FK_EncounterNotes_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [EncounterSectionMarks] (
    [Id] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [Section] nvarchar(20) NOT NULL,
    [State] nvarchar(20) NOT NULL,
    [MarkedAtUtc] datetimeoffset NOT NULL,
    [MarkedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_EncounterSectionMarks] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_EncounterSectionMarks_Section] CHECK ([Section] COLLATE Latin1_General_CS_AS IN ('MedicalHistory','DentalHistory','Allergy','Medication')),
    CONSTRAINT [CK_EncounterSectionMarks_State] CHECK ([State] COLLATE Latin1_General_CS_AS IN ('NoneReported')),
    CONSTRAINT [FK_EncounterSectionMarks_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [EncounterVitals] (
    [Id] uniqueidentifier NOT NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [MeasuredAtUtc] datetimeoffset NOT NULL,
    [SystolicMmHg] int NULL,
    [DiastolicMmHg] int NULL,
    [PulseBpm] int NULL,
    [RespirationsPerMinute] int NULL,
    [TemperatureC] decimal(4,1) NULL,
    [OxygenSaturationPercent] int NULL,
    [WeightKg] decimal(5,1) NULL,
    [HeightCm] decimal(4,1) NULL,
    [Note] nvarchar(200) NULL,
    [ClientKey] nvarchar(100) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    [VoidedAtUtc] datetimeoffset NULL,
    [VoidedByUserId] uniqueidentifier NULL,
    [VoidReason] nvarchar(500) NULL,
    CONSTRAINT [PK_EncounterVitals] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_EncounterVitals_AtLeastOneValue] CHECK ([SystolicMmHg] IS NOT NULL OR [DiastolicMmHg] IS NOT NULL OR [PulseBpm] IS NOT NULL OR [RespirationsPerMinute] IS NOT NULL OR [TemperatureC] IS NOT NULL OR [OxygenSaturationPercent] IS NOT NULL OR [WeightKg] IS NOT NULL OR [HeightCm] IS NOT NULL),
    CONSTRAINT [CK_EncounterVitals_BloodPressurePair] CHECK (([SystolicMmHg] IS NULL AND [DiastolicMmHg] IS NULL) OR ([SystolicMmHg] IS NOT NULL AND [DiastolicMmHg] IS NOT NULL AND [DiastolicMmHg] < [SystolicMmHg])),
    CONSTRAINT [CK_EncounterVitals_VoidStamp] CHECK (([VoidedAtUtc] IS NULL AND [VoidedByUserId] IS NULL AND [VoidReason] IS NULL) OR ([VoidedAtUtc] IS NOT NULL AND [VoidedByUserId] IS NOT NULL AND [VoidReason] IS NOT NULL)),
    CONSTRAINT [FK_EncounterVitals_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_EncounterVitals_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ReferralCases] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [PartyId] uniqueidentifier NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [Status] nvarchar(12) NOT NULL,
    [SentOn] date NULL,
    [ReceivedOn] date NULL,
    [DueOn] date NULL,
    [EncounterId] uniqueidentifier NULL,
    [Notes] nvarchar(1000) NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [ClosedAtUtc] datetimeoffset NULL,
    [ClosedByUserId] uniqueidentifier NULL,
    [ClosureNote] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_ReferralCases] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ReferralCases_ClosureNote] CHECK ([ClosureNote] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([ClosureNote], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [ClosureNote] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [ClosureNote] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_ReferralCases_Dates] CHECK (([SentOn] IS NULL OR ([SentOn] >= '2000-01-01' AND [SentOn] < '2200-01-01')) AND ([ReceivedOn] IS NULL OR ([ReceivedOn] >= '2000-01-01' AND [ReceivedOn] < '2200-01-01')) AND ([DueOn] IS NULL OR ([DueOn] >= '2000-01-01' AND [DueOn] < '2200-01-01')) AND ([ReceivedOn] IS NULL OR [SentOn] IS NOT NULL) AND ([ReceivedOn] IS NULL OR [ReceivedOn] >= [SentOn]) AND [CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND [UpdatedAtUtc] >= [CreatedAtUtc] AND ([ClosedAtUtc] IS NULL OR [ClosedAtUtc] >= [CreatedAtUtc])),
    CONSTRAINT [CK_ReferralCases_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_ReferralCases_Notes] CHECK ([Notes] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Notes], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Notes] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [Notes] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_ReferralCases_Reason] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Reason], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Reason] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_ReferralCases_Shape] CHECK ((([Status] = 'Draft' AND [SentOn] IS NULL AND [ReceivedOn] IS NULL AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL) OR ([Status] IN ('Sent','InProgress') AND [SentOn] IS NOT NULL AND [ReceivedOn] IS NULL AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL) OR ([Status] = 'Received' AND [SentOn] IS NOT NULL AND [ReceivedOn] IS NOT NULL AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL) OR ([Status] = 'Completed' AND [SentOn] IS NOT NULL AND [ReceivedOn] IS NOT NULL AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL) OR ([Status] = 'Cancelled' AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL AND [ClosureNote] IS NOT NULL))),
    CONSTRAINT [CK_ReferralCases_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Draft','Sent','Received','Completed','Cancelled')),
    CONSTRAINT [FK_ReferralCases_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ReferralCases_ExternalParties_PartyId] FOREIGN KEY ([PartyId]) REFERENCES [ExternalParties] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ReferralCases_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ReferralCases_UserAccounts_ClosedByUserId] FOREIGN KEY ([ClosedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ReferralCases_UserAccounts_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DiagnosisLinks] (
    [Id] uniqueidentifier NOT NULL,
    [DiagnosisId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [LinkType] nvarchar(10) NOT NULL,
    [TargetId] uniqueidentifier NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_DiagnosisLinks] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DiagnosisLinks_LinkType] CHECK ([LinkType] COLLATE Latin1_General_CS_AS IN ('Finding','PerioExam')),
    CONSTRAINT [FK_DiagnosisLinks_Diagnoses_DiagnosisId] FOREIGN KEY ([DiagnosisId]) REFERENCES [Diagnoses] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DiagnosisPlanResolutions] (
    [Id] uniqueidentifier NOT NULL,
    [DiagnosisId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [ReferenceText] nvarchar(100) NOT NULL,
    [Method] nvarchar(20) NOT NULL,
    [ResolvedAtUtc] datetimeoffset NOT NULL,
    [ResolvedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_DiagnosisPlanResolutions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DiagnosisPlanResolutions_Method] CHECK ([Method] COLLATE Latin1_General_CS_AS IN ('ReferenceCode','PlanId','Chosen')),
    CONSTRAINT [CK_DiagnosisPlanResolutions_Text] CHECK (LEN(LTRIM(RTRIM([ReferenceText]))) > 0),
    CONSTRAINT [FK_DiagnosisPlanResolutions_Diagnoses_DiagnosisId] FOREIGN KEY ([DiagnosisId]) REFERENCES [Diagnoses] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DiagnosisPlanResolutions_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DiagnosisVersions] (
    [Id] uniqueidentifier NOT NULL,
    [DiagnosisId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [ChangeType] nvarchar(12) NOT NULL,
    [Label] nvarchar(200) NOT NULL,
    [ToothKey] nchar(2) NULL,
    [Notes] nvarchar(1000) NULL,
    [TreatmentPlanReference] nvarchar(100) NULL,
    [CodingSystem] nvarchar(10) NULL,
    [Code] nvarchar(30) NULL,
    [Source] nvarchar(10) NOT NULL DEFAULT N'Manual',
    [SourceNote] nvarchar(200) NULL,
    [RegionKey] nvarchar(12) NULL,
    [Status] nvarchar(10) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_DiagnosisVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DiagnosisVersions_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Recorded','Corrected','Withdrawn','Amended','Resolved','Reactivated')),
    CONSTRAINT [CK_DiagnosisVersions_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Active','Resolved','Withdrawn')),
    CONSTRAINT [FK_DiagnosisVersions_Diagnoses_DiagnosisId] FOREIGN KEY ([DiagnosisId]) REFERENCES [Diagnoses] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [PerioExamLinks] (
    [Id] uniqueidentifier NOT NULL,
    [ExamId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [LinkType] nvarchar(16) NOT NULL,
    [Reference] nvarchar(100) NOT NULL,
    [DiagnosisId] uniqueidentifier NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_PerioExamLinks] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_PerioExamLinks_DiagnosisIdType] CHECK ([DiagnosisId] IS NULL OR [LinkType] = 'Diagnosis'),
    CONSTRAINT [CK_PerioExamLinks_LinkType] CHECK ([LinkType] COLLATE Latin1_General_CS_AS IN ('Diagnosis','TreatmentPlan','Encounter','HistoryEntry')),
    CONSTRAINT [CK_PerioExamLinks_ReferenceNotBlank] CHECK (LEN(LTRIM(RTRIM([Reference]))) > 0),
    CONSTRAINT [FK_PerioExamLinks_Diagnoses_DiagnosisId] FOREIGN KEY ([DiagnosisId]) REFERENCES [Diagnoses] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_PerioExamLinks_PerioExams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [PerioExams] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanItems] (
    [Id] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ItemNumber] int NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [DiagnosisId] uniqueidentifier NOT NULL,
    [ProcedureId] uniqueidentifier NOT NULL,
    [ProcedureVersionId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NULL,
    [Surface] nchar(1) NULL,
    [Fee] decimal(18,2) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [WithdrawnAtUtc] datetimeoffset NULL,
    [WithdrawnByUserId] uniqueidentifier NULL,
    [WithdrawnReason] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_TreatmentPlanItems] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlanItems_Fee] CHECK ([Fee] >= 0 AND [Fee] <= 1000000.00 AND [Fee] = ROUND([Fee], 2)),
    CONSTRAINT [CK_TreatmentPlanItems_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0),
    CONSTRAINT [CK_TreatmentPlanItems_Number] CHECK ([ItemNumber] >= 1),
    CONSTRAINT [CK_TreatmentPlanItems_Surface] CHECK ([Surface] IS NULL OR ([ToothKey] IS NOT NULL AND [Surface] COLLATE Latin1_General_CS_AS IN ('M','O','I','D','B','F','L'))),
    CONSTRAINT [CK_TreatmentPlanItems_ToothKey] CHECK ([ToothKey] IS NULL OR [ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48','51','52','53','54','55','61','62','63','64','65','71','72','73','74','75','81','82','83','84','85')),
    CONSTRAINT [CK_TreatmentPlanItems_WithdrawnStamp] CHECK (([WithdrawnAtUtc] IS NULL AND [WithdrawnByUserId] IS NULL AND [WithdrawnReason] IS NULL) OR ([WithdrawnAtUtc] IS NOT NULL AND [WithdrawnByUserId] IS NOT NULL AND [WithdrawnReason] IS NOT NULL AND LEN(LTRIM(RTRIM([WithdrawnReason]))) > 0)),
    CONSTRAINT [FK_TreatmentPlanItems_Diagnoses_DiagnosisId] FOREIGN KEY ([DiagnosisId]) REFERENCES [Diagnoses] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanItems_ProcedureDefinitions_ProcedureId] FOREIGN KEY ([ProcedureId]) REFERENCES [ProcedureDefinitions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanItems_ProcedureVersions_ProcedureVersionId] FOREIGN KEY ([ProcedureVersionId]) REFERENCES [ProcedureVersions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanItems_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Clearances] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(10) NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [ReasonKey] nvarchar(64) NOT NULL,
    [RequestedFrom] nvarchar(200) NULL,
    [Status] nvarchar(10) NOT NULL,
    [DocumentReference] nvarchar(300) NULL,
    [DocumentId] uniqueidentifier NULL,
    [RequestedAtUtc] datetimeoffset NOT NULL,
    [RequestedByUserId] uniqueidentifier NULL,
    [ReceivedAtUtc] datetimeoffset NULL,
    [ReceivedByUserId] uniqueidentifier NULL,
    [ReceivedNote] nvarchar(500) NULL,
    [ClosedAtUtc] datetimeoffset NULL,
    [ClosedByUserId] uniqueidentifier NULL,
    [ClosingReason] nvarchar(500) NULL,
    [UpdatedAtUtc] datetimeoffset NULL,
    [UpdatedByUserId] uniqueidentifier NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Clearances] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Clearances_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Medical','Dental')),
    CONSTRAINT [CK_Clearances_ReasonNotBlank] CHECK (LEN(LTRIM(RTRIM([Reason]))) > 0),
    CONSTRAINT [CK_Clearances_Stamps] CHECK (([Status] = 'Requested' AND [ReceivedAtUtc] IS NULL AND [ClosedAtUtc] IS NULL) OR ([Status] = 'Received' AND [ReceivedAtUtc] IS NOT NULL AND [ReceivedByUserId] IS NOT NULL AND [ClosedAtUtc] IS NULL) OR ([Status] = 'Resolved' AND [ReceivedAtUtc] IS NOT NULL AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL AND [ClosingReason] IS NOT NULL AND LEN(LTRIM(RTRIM([ClosingReason]))) > 0) OR ([Status] = 'Cancelled' AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL AND [ClosingReason] IS NOT NULL AND LEN(LTRIM(RTRIM([ClosingReason]))) > 0)),
    CONSTRAINT [CK_Clearances_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Requested','Received','Resolved','Cancelled')),
    CONSTRAINT [FK_Clearances_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Clearances_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DocumentEvents] (
    [EventNumber] bigint NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [DocumentId] uniqueidentifier NOT NULL,
    [RelatedDocumentId] uniqueidentifier NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [FromCategoryId] uniqueidentifier NULL,
    [ToCategoryId] uniqueidentifier NULL,
    [ByUserId] uniqueidentifier NOT NULL,
    [AtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_DocumentEvents] PRIMARY KEY ([EventNumber]),
    CONSTRAINT [CK_DocumentEvents_Categories] CHECK ((([Kind] = 'Categorized' AND [FromCategoryId] IS NOT NULL AND [ToCategoryId] IS NOT NULL AND [FromCategoryId] <> [ToCategoryId]) OR ([Kind] <> 'Categorized' AND [FromCategoryId] IS NULL AND [ToCategoryId] IS NULL))),
    CONSTRAINT [CK_DocumentEvents_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Imported','ImportedAsDuplicate','Categorized','MetadataEdited','Opened','Inactivated','Reactivated')),
    CONSTRAINT [CK_DocumentEvents_Number] CHECK ([EventNumber] > 0),
    CONSTRAINT [CK_DocumentEvents_Related] CHECK ((([Kind] = 'ImportedAsDuplicate' AND [RelatedDocumentId] IS NOT NULL) OR ([Kind] <> 'ImportedAsDuplicate' AND [RelatedDocumentId] IS NULL)) AND ([RelatedDocumentId] IS NULL OR [RelatedDocumentId] <> [DocumentId])),
    CONSTRAINT [CK_DocumentEvents_Time] CHECK ([AtUtc] >= '2000-01-01' AND [AtUtc] < '2200-01-01'),
    CONSTRAINT [FK_DocumentEvents_DocumentCategories_FromCategoryId] FOREIGN KEY ([FromCategoryId]) REFERENCES [DocumentCategories] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentEvents_DocumentCategories_ToCategoryId] FOREIGN KEY ([ToCategoryId]) REFERENCES [DocumentCategories] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentEvents_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentEvents_Documents_RelatedDocumentId] FOREIGN KEY ([RelatedDocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentEvents_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentEvents_UserAccounts_ByUserId] FOREIGN KEY ([ByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DocumentIntegrity] (
    [DocumentId] uniqueidentifier NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [CheckedAtUtc] datetimeoffset NOT NULL,
    [CheckedByUserId] uniqueidentifier NULL,
    CONSTRAINT [PK_DocumentIntegrity] PRIMARY KEY ([DocumentId]),
    CONSTRAINT [CK_DocumentIntegrity_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Ok','Missing','Corrupt')),
    CONSTRAINT [CK_DocumentIntegrity_Time] CHECK ([CheckedAtUtc] >= '2000-01-01' AND [CheckedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_DocumentIntegrity_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentIntegrity_UserAccounts_CheckedByUserId] FOREIGN KEY ([CheckedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [DocumentStatusChanges] (
    [Id] uniqueidentifier NOT NULL,
    [DocumentId] uniqueidentifier NOT NULL,
    [ToStatus] nvarchar(10) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [ByUserId] uniqueidentifier NOT NULL,
    [AtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_DocumentStatusChanges] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_DocumentStatusChanges_Reason] CHECK (([ToStatus] = 'Inactive' AND [Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0) OR ([ToStatus] = 'Active' AND [Reason] IS NULL)),
    CONSTRAINT [CK_DocumentStatusChanges_Status] CHECK ([ToStatus] COLLATE Latin1_General_CS_AS IN ('Active','Inactive')),
    CONSTRAINT [CK_DocumentStatusChanges_Time] CHECK ([AtUtc] >= '2000-01-01' AND [AtUtc] < '2200-01-01'),
    CONSTRAINT [FK_DocumentStatusChanges_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_DocumentStatusChanges_UserAccounts_ByUserId] FOREIGN KEY ([ByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Notifications] (
    [Id] uniqueidentifier NOT NULL,
    [RecipientUserId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(40) NOT NULL,
    [Priority] nvarchar(10) NOT NULL,
    [MessageId] uniqueidentifier NULL,
    [RelatedPatientId] uniqueidentifier NULL,
    [RelatedDocumentId] uniqueidentifier NULL,
    [RelatedOtherDocumentId] uniqueidentifier NULL,
    [SourceKey] nvarchar(100) NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [ReadAtUtc] datetimeoffset NULL,
    [DeletedAtUtc] datetimeoffset NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Notifications_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('document.duplicate_added','message.received','followup.due','staff.inactivation_failed','appointment.provider_reassigned','backup.alert')),
    CONSTRAINT [CK_Notifications_Priority] CHECK ([Priority] COLLATE Latin1_General_CS_AS IN ('Normal','Important','Urgent')),
    CONSTRAINT [CK_Notifications_Shape] CHECK (([Kind] = 'message.received' AND [MessageId] IS NOT NULL AND [SourceKey] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'document.duplicate_added' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NOT NULL AND [RelatedOtherDocumentId] IS NOT NULL AND [RelatedDocumentId] <> [RelatedOtherDocumentId]) OR ([Kind] = 'followup.due' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'staff.inactivation_failed' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.provider_reassigned' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'backup.alert' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL)),
    CONSTRAINT [CK_Notifications_SourceKey] CHECK ([SourceKey] IS NULL OR (LEN([SourceKey]) > 0 AND [SourceKey] COLLATE Latin1_General_BIN2 NOT LIKE '%[^A-Za-z0-9:._-]%')),
    CONSTRAINT [CK_Notifications_Times] CHECK ([CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND ([ReadAtUtc] IS NULL OR [ReadAtUtc] >= [CreatedAtUtc]) AND ([DeletedAtUtc] IS NULL OR ([ReadAtUtc] IS NOT NULL AND [DeletedAtUtc] >= [ReadAtUtc]))),
    CONSTRAINT [FK_Notifications_Documents_RelatedDocumentId] FOREIGN KEY ([RelatedDocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Notifications_Documents_RelatedOtherDocumentId] FOREIGN KEY ([RelatedOtherDocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Notifications_Messages_MessageId] FOREIGN KEY ([MessageId]) REFERENCES [Messages] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Notifications_Patients_RelatedPatientId] FOREIGN KEY ([RelatedPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Notifications_UserAccounts_RecipientUserId] FOREIGN KEY ([RecipientUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BillingEntries] (
    [Id] uniqueidentifier NOT NULL,
    [AccountId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [EntryNumber] int NOT NULL,
    [Kind] nvarchar(10) NOT NULL,
    [Amount] decimal(18,2) NOT NULL,
    [PlanItemId] uniqueidentifier NULL,
    [ProcedureCode] nvarchar(20) NULL,
    [ProcedureDescription] nvarchar(200) NULL,
    [PaymentMethod] nvarchar(10) NULL,
    [Reason] nvarchar(500) NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    [RecordedByUserId] uniqueidentifier NOT NULL,
    [ReversesEntryId] uniqueidentifier NULL,
    [CorrelationId] uniqueidentifier NULL,
    [PaidByPatientId] uniqueidentifier NULL,
    [RefundsEntryId] uniqueidentifier NULL,
    [ReplacesEntryId] uniqueidentifier NULL,
    [PaymentMethodId] uniqueidentifier NULL,
    CONSTRAINT [PK_BillingEntries] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_BillingEntries_ChargeSource] CHECK (([Kind] = 'Charge' AND [PlanItemId] IS NOT NULL AND [ProcedureCode] IS NOT NULL AND LEN(LTRIM(RTRIM([ProcedureCode]))) > 0 AND [ProcedureDescription] IS NOT NULL AND LEN(LTRIM(RTRIM([ProcedureDescription]))) > 0) OR ([Kind] <> 'Charge' AND [PlanItemId] IS NULL AND [ProcedureCode] IS NULL AND [ProcedureDescription] IS NULL)),
    CONSTRAINT [CK_BillingEntries_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_BillingEntries_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Charge','Payment','Adjustment','Reversal','Refund')),
    CONSTRAINT [CK_BillingEntries_Max] CHECK (ABS([Amount]) <= 1000000.00),
    CONSTRAINT [CK_BillingEntries_Method] CHECK (([Kind] IN ('Payment', 'Refund') AND [PaymentMethod] IS NOT NULL AND [PaymentMethod] COLLATE Latin1_General_CS_AS IN ('Cash','Check','Card','Other')) OR ([Kind] NOT IN ('Payment', 'Refund') AND [PaymentMethod] IS NULL)),
    CONSTRAINT [CK_BillingEntries_Number] CHECK ([EntryNumber] >= 1),
    CONSTRAINT [CK_BillingEntries_PaymentOnly] CHECK (([Kind] = 'Payment' OR [PaidByPatientId] IS NULL) AND ([Kind] IN ('Payment', 'Refund') OR [PaymentMethodId] IS NULL) AND ([Kind] <> 'Refund' OR [PaymentMethodId] IS NOT NULL)),
    CONSTRAINT [CK_BillingEntries_Reason] CHECK (([Kind] IN ('Adjustment', 'Reversal', 'Refund') AND [Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0) OR ([Kind] = 'Payment' AND ([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0)) OR ([Kind] = 'Charge' AND [Reason] IS NULL)),
    CONSTRAINT [CK_BillingEntries_Refunds] CHECK (([Kind] = 'Refund' AND [RefundsEntryId] IS NOT NULL) OR ([Kind] <> 'Refund' AND [RefundsEntryId] IS NULL)),
    CONSTRAINT [CK_BillingEntries_Replaces] CHECK ([ReplacesEntryId] IS NULL OR [Kind] IN ('Payment', 'Adjustment')),
    CONSTRAINT [CK_BillingEntries_Reverses] CHECK (([Kind] = 'Reversal' AND [ReversesEntryId] IS NOT NULL) OR ([Kind] <> 'Reversal' AND [ReversesEntryId] IS NULL)),
    CONSTRAINT [CK_BillingEntries_Sign] CHECK (([Kind] IN ('Charge', 'Refund') AND [Amount] > 0) OR ([Kind] = 'Payment' AND [Amount] < 0) OR ([Kind] IN ('Adjustment', 'Reversal') AND [Amount] <> 0)),
    CONSTRAINT [FK_BillingEntries_BillingAccounts_AccountId] FOREIGN KEY ([AccountId]) REFERENCES [BillingAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingEntries_BillingEntries_RefundsEntryId] FOREIGN KEY ([RefundsEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingEntries_BillingEntries_ReplacesEntryId] FOREIGN KEY ([ReplacesEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingEntries_BillingEntries_ReversesEntryId] FOREIGN KEY ([ReversesEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingEntries_BillingPaymentMethods_PaymentMethodId] FOREIGN KEY ([PaymentMethodId]) REFERENCES [BillingPaymentMethods] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingEntries_Patients_PaidByPatientId] FOREIGN KEY ([PaidByPatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingEntries_TreatmentPlanItems_PlanItemId] FOREIGN KEY ([PlanItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [CompletedProcedures] (
    [Id] uniqueidentifier NOT NULL,
    [SetId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PlanItemId] uniqueidentifier NOT NULL,
    [PlanRevisionNumber] int NOT NULL,
    [ProcedureVersionId] uniqueidentifier NOT NULL,
    [ToothKey] nchar(2) NULL,
    [Surface] nchar(1) NULL,
    [EncounterId] uniqueidentifier NOT NULL,
    [ProviderProfileId] uniqueidentifier NOT NULL,
    [PerformedAtUtc] datetimeoffset NOT NULL,
    [ToothFindingId] uniqueidentifier NULL,
    [ToothFindingVersionNumber] int NULL,
    [ChartOutcome] nvarchar(16) NOT NULL,
    [FinalizedAtUtc] datetimeoffset NOT NULL,
    [FinalizedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_CompletedProcedures] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_CompletedProcedures_Chart] CHECK ([ChartOutcome] COLLATE Latin1_General_CS_AS IN ('Updated','AlreadyCompleted','NotApplicable') AND (([ChartOutcome] = 'NotApplicable' AND [ToothFindingId] IS NULL) OR ([ChartOutcome] <> 'NotApplicable' AND [ToothFindingId] IS NOT NULL))),
    CONSTRAINT [CK_CompletedProcedures_ChartVersion] CHECK ([ToothFindingVersionNumber] IS NULL OR ([ToothFindingId] IS NOT NULL AND [ToothFindingVersionNumber] >= 1)),
    CONSTRAINT [CK_CompletedProcedures_Performed] CHECK ([PerformedAtUtc] >= '2000-01-01' AND [PerformedAtUtc] < '2200-01-01'),
    CONSTRAINT [CK_CompletedProcedures_Revision] CHECK ([PlanRevisionNumber] >= 1),
    CONSTRAINT [CK_CompletedProcedures_Surface] CHECK ([Surface] IS NULL OR [ToothKey] IS NOT NULL),
    CONSTRAINT [FK_CompletedProcedures_CompletionSets_SetId] FOREIGN KEY ([SetId]) REFERENCES [CompletionSets] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_ProcedureVersions_ProcedureVersionId] FOREIGN KEY ([ProcedureVersionId]) REFERENCES [ProcedureVersions] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_ProviderProfiles_ProviderProfileId] FOREIGN KEY ([ProviderProfileId]) REFERENCES [ProviderProfiles] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_ToothFindings_ToothFindingId] FOREIGN KEY ([ToothFindingId]) REFERENCES [ToothFindings] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_TreatmentPlanItems_PlanItemId] FOREIGN KEY ([PlanItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedures_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [LabCases] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [PartyId] uniqueidentifier NOT NULL,
    [Title] nvarchar(200) NOT NULL,
    [Status] nvarchar(12) NOT NULL,
    [SentOn] date NULL,
    [ReceivedOn] date NULL,
    [DueOn] date NULL,
    [ToothKey] nchar(2) NULL,
    [TreatmentPlanItemId] uniqueidentifier NULL,
    [Material] nvarchar(100) NULL,
    [Shade] nvarchar(50) NULL,
    [Notes] nvarchar(1000) NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [CreatedByUserId] uniqueidentifier NOT NULL,
    [UpdatedAtUtc] datetimeoffset NOT NULL,
    [ClosedAtUtc] datetimeoffset NULL,
    [ClosedByUserId] uniqueidentifier NULL,
    [ClosureNote] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_LabCases] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_LabCases_ClosureNote] CHECK ([ClosureNote] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([ClosureNote], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [ClosureNote] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [ClosureNote] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_LabCases_Dates] CHECK (([SentOn] IS NULL OR ([SentOn] >= '2000-01-01' AND [SentOn] < '2200-01-01')) AND ([ReceivedOn] IS NULL OR ([ReceivedOn] >= '2000-01-01' AND [ReceivedOn] < '2200-01-01')) AND ([DueOn] IS NULL OR ([DueOn] >= '2000-01-01' AND [DueOn] < '2200-01-01')) AND ([ReceivedOn] IS NULL OR [SentOn] IS NOT NULL) AND ([ReceivedOn] IS NULL OR [ReceivedOn] >= [SentOn]) AND [CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND [UpdatedAtUtc] >= [CreatedAtUtc] AND ([ClosedAtUtc] IS NULL OR [ClosedAtUtc] >= [CreatedAtUtc])),
    CONSTRAINT [CK_LabCases_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_LabCases_Material] CHECK ([Material] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Material], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Material] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Material] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_LabCases_Notes] CHECK ([Notes] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Notes], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Notes] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [Notes] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_LabCases_Shade] CHECK ([Shade] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Shade], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Shade] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Shade] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_LabCases_Shape] CHECK ((([Status] = 'Draft' AND [SentOn] IS NULL AND [ReceivedOn] IS NULL AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL) OR ([Status] IN ('Sent','InProgress') AND [SentOn] IS NOT NULL AND [ReceivedOn] IS NULL AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL) OR ([Status] = 'Received' AND [SentOn] IS NOT NULL AND [ReceivedOn] IS NOT NULL AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL) OR ([Status] = 'Completed' AND [SentOn] IS NOT NULL AND [ReceivedOn] IS NOT NULL AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL) OR ([Status] = 'Cancelled' AND [ClosedAtUtc] IS NOT NULL AND [ClosedByUserId] IS NOT NULL AND [ClosureNote] IS NOT NULL))),
    CONSTRAINT [CK_LabCases_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Draft','Sent','InProgress','Received','Completed','Cancelled')),
    CONSTRAINT [CK_LabCases_Title] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Title], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Title] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Title] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_LabCases_ToothKey] CHECK ([ToothKey] IS NULL OR [ToothKey] COLLATE Latin1_General_CS_AS IN ('11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28','31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48','51','52','53','54','55','61','62','63','64','65','71','72','73','74','75','81','82','83','84','85')),
    CONSTRAINT [FK_LabCases_ExternalParties_PartyId] FOREIGN KEY ([PartyId]) REFERENCES [ExternalParties] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_LabCases_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_LabCases_TreatmentPlanItems_TreatmentPlanItemId] FOREIGN KEY ([TreatmentPlanItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_LabCases_UserAccounts_ClosedByUserId] FOREIGN KEY ([ClosedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_LabCases_UserAccounts_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanItemAppointmentLinks] (
    [Id] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [ItemId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [AppointmentId] uniqueidentifier NOT NULL,
    [Sequence] int NOT NULL,
    [Action] nvarchar(16) NOT NULL,
    [Reason] nvarchar(500) NULL,
    [RecordedByUserId] uniqueidentifier NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_TreatmentPlanItemAppointmentLinks] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TPItemAppointmentLinks_Action] CHECK ([Action] COLLATE Latin1_General_CS_AS IN ('Linked','Unlinked')),
    CONSTRAINT [CK_TPItemAppointmentLinks_Reason] CHECK (([Action] = 'Unlinked' AND [Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0) OR ([Action] = 'Linked' AND [Reason] IS NULL)),
    CONSTRAINT [CK_TPItemAppointmentLinks_Sequence] CHECK ([Sequence] >= 1),
    CONSTRAINT [FK_TreatmentPlanItemAppointmentLinks_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanItemAppointmentLinks_TreatmentPlanItems_ItemId] FOREIGN KEY ([ItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanItemAppointmentLinks_TreatmentPlans_PlanId] FOREIGN KEY ([PlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanItemStates] (
    [Id] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ItemId] uniqueidentifier NOT NULL,
    [Sequence] int NOT NULL,
    [Acceptance] nvarchar(8) NOT NULL,
    [Scheduling] nvarchar(11) NOT NULL,
    [Completion] nvarchar(10) NOT NULL,
    [PlannedDate] date NULL,
    [Reason] nvarchar(500) NULL,
    [DecidedByName] nvarchar(120) NULL,
    [RevisionNumber] int NOT NULL,
    [RecordedByUserId] uniqueidentifier NOT NULL,
    [RecordedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_TreatmentPlanItemStates] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlanItemStates_Acceptance] CHECK ([Acceptance] COLLATE Latin1_General_CS_AS IN ('Pending','Accepted','Declined')),
    CONSTRAINT [CK_TreatmentPlanItemStates_Accepted] CHECK (([Scheduling] = 'Unscheduled' AND [Completion] = 'NotStarted') OR [Acceptance] = 'Accepted'),
    CONSTRAINT [CK_TreatmentPlanItemStates_Completion] CHECK ([Completion] COLLATE Latin1_General_CS_AS IN ('NotStarted','Completed')),
    CONSTRAINT [CK_TreatmentPlanItemStates_Declined] CHECK ([Acceptance] <> 'Declined' OR [Reason] IS NOT NULL),
    CONSTRAINT [CK_TreatmentPlanItemStates_Number] CHECK ([Sequence] >= 1 AND [RevisionNumber] >= 1),
    CONSTRAINT [CK_TreatmentPlanItemStates_PlannedDate] CHECK ([PlannedDate] IS NULL OR [Scheduling] = 'Scheduled'),
    CONSTRAINT [CK_TreatmentPlanItemStates_Scheduling] CHECK ([Scheduling] COLLATE Latin1_General_CS_AS IN ('Unscheduled','Scheduled')),
    CONSTRAINT [CK_TreatmentPlanItemStates_Text] CHECK (([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0) AND ([DecidedByName] IS NULL OR LEN(LTRIM(RTRIM([DecidedByName]))) > 0)),
    CONSTRAINT [FK_TreatmentPlanItemStates_TreatmentPlanItems_ItemId] FOREIGN KEY ([ItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [TreatmentPlanRevisionItems] (
    [Id] uniqueidentifier NOT NULL,
    [RevisionId] uniqueidentifier NOT NULL,
    [PlanId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ItemId] uniqueidentifier NOT NULL,
    [PhaseNumber] int NULL,
    [IsWithdrawn] bit NOT NULL,
    CONSTRAINT [PK_TreatmentPlanRevisionItems] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_TreatmentPlanRevisionItems_Phase] CHECK ([PhaseNumber] IS NULL OR [PhaseNumber] >= 1),
    CONSTRAINT [FK_TreatmentPlanRevisionItems_TreatmentPlanItems_ItemId] FOREIGN KEY ([ItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanRevisionItems_TreatmentPlanRevisionPhases_RevisionId_PhaseNumber] FOREIGN KEY ([RevisionId], [PhaseNumber]) REFERENCES [TreatmentPlanRevisionPhases] ([RevisionId], [PhaseNumber]) ON DELETE NO ACTION,
    CONSTRAINT [FK_TreatmentPlanRevisionItems_TreatmentPlanRevisions_RevisionId] FOREIGN KEY ([RevisionId]) REFERENCES [TreatmentPlanRevisions] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ClearanceVersions] (
    [Id] uniqueidentifier NOT NULL,
    [ClearanceId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [VersionNumber] int NOT NULL,
    [ChangeType] nvarchar(16) NOT NULL,
    [Kind] nvarchar(10) NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [RequestedFrom] nvarchar(200) NULL,
    [Status] nvarchar(10) NOT NULL,
    [DocumentReference] nvarchar(300) NULL,
    [DocumentId] uniqueidentifier NULL,
    [Note] nvarchar(500) NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ClearanceVersions] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ClearanceVersions_ChangeType] CHECK ([ChangeType] COLLATE Latin1_General_CS_AS IN ('Requested','Received','DocumentAttached','Resolved','Cancelled')),
    CONSTRAINT [FK_ClearanceVersions_Clearances_ClearanceId] FOREIGN KEY ([ClearanceId]) REFERENCES [Clearances] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ClearanceVersions_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BillingAllocations] (
    [Id] uniqueidentifier NOT NULL,
    [AccountId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [AllocationNumber] int NOT NULL,
    [PaymentEntryId] uniqueidentifier NOT NULL,
    [ChargeEntryId] uniqueidentifier NOT NULL,
    [Amount] decimal(18,2) NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [AllocatedAtUtc] datetimeoffset NOT NULL,
    [AllocatedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_BillingAllocations] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_BillingAllocations_Amount] CHECK ([Amount] > 0 AND [Amount] <= 1000000.00),
    CONSTRAINT [CK_BillingAllocations_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_BillingAllocations_Number] CHECK ([AllocationNumber] >= 1),
    CONSTRAINT [FK_BillingAllocations_BillingAccounts_AccountId] FOREIGN KEY ([AccountId]) REFERENCES [BillingAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingAllocations_BillingEntries_ChargeEntryId] FOREIGN KEY ([ChargeEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingAllocations_BillingEntries_PaymentEntryId] FOREIGN KEY ([PaymentEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [FinancialDocuments] (
    [Id] uniqueidentifier NOT NULL,
    [AccountId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [DocumentType] nvarchar(10) NOT NULL,
    [DocumentNumber] int NOT NULL,
    [PaymentEntryId] uniqueidentifier NULL,
    [AsOfEntryNumber] int NOT NULL,
    [AsOfAllocationNumber] int NOT NULL,
    [AsOfReleaseNumber] int NOT NULL,
    [AsOfResponsibilitySequence] int NOT NULL,
    [AsOfUtc] datetimeoffset NOT NULL,
    [TemplateVersion] int NOT NULL,
    [ContentHash] char(64) NOT NULL,
    [EnvelopeJson] nvarchar(2000) NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [CorrelationId] uniqueidentifier NOT NULL,
    [IssuedAtUtc] datetimeoffset NOT NULL,
    [IssuedByUserId] uniqueidentifier NOT NULL,
    [ReplacesDocumentId] uniqueidentifier NULL,
    [ReplacementReason] nvarchar(500) NULL,
    CONSTRAINT [PK_FinancialDocuments] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_FinancialDocuments_AsOf] CHECK ([AsOfUtc] <= [IssuedAtUtc]),
    CONSTRAINT [CK_FinancialDocuments_CutOffs] CHECK ([AsOfEntryNumber] >= 1 AND [AsOfAllocationNumber] >= 0 AND [AsOfReleaseNumber] >= 0 AND [AsOfResponsibilitySequence] >= 0 AND [TemplateVersion] >= 1),
    CONSTRAINT [CK_FinancialDocuments_Envelope] CHECK (ISJSON([EnvelopeJson]) = 1),
    CONSTRAINT [CK_FinancialDocuments_Hash] CHECK (LEN([ContentHash]) = 64 AND [ContentHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%'),
    CONSTRAINT [CK_FinancialDocuments_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_FinancialDocuments_Number] CHECK ([DocumentNumber] >= 1),
    CONSTRAINT [CK_FinancialDocuments_Payment] CHECK (([DocumentType] = 'Receipt' AND [PaymentEntryId] IS NOT NULL) OR ([DocumentType] = 'Statement' AND [PaymentEntryId] IS NULL)),
    CONSTRAINT [CK_FinancialDocuments_Replacement] CHECK (([ReplacesDocumentId] IS NULL AND [ReplacementReason] IS NULL) OR ([ReplacesDocumentId] IS NOT NULL AND [DocumentType] = 'Receipt' AND [ReplacementReason] IS NOT NULL AND LEN(LTRIM(RTRIM([ReplacementReason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [ReplacementReason] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_FinancialDocuments_Type] CHECK ([DocumentType] COLLATE Latin1_General_CS_AS IN ('Statement','Receipt')),
    CONSTRAINT [FK_FinancialDocuments_BillingAccounts_AccountId] FOREIGN KEY ([AccountId]) REFERENCES [BillingAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FinancialDocuments_BillingEntries_PaymentEntryId] FOREIGN KEY ([PaymentEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FinancialDocuments_FinancialDocuments_ReplacesDocumentId] FOREIGN KEY ([ReplacesDocumentId]) REFERENCES [FinancialDocuments] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FinancialDocuments_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [CompletedProcedureAmendments] (
    [Id] uniqueidentifier NOT NULL,
    [CompletedProcedureId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [AmendmentNumber] int NOT NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [RequestHash] char(64) NOT NULL,
    [Reason] nvarchar(500) NOT NULL,
    [ProviderProfileId] uniqueidentifier NULL,
    [PerformedAtUtc] datetimeoffset NULL,
    [EncounterId] uniqueidentifier NULL,
    [AmendedAtUtc] datetimeoffset NOT NULL,
    [AmendedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_CompletedProcedureAmendments] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_CompletedProcedureAmendments_Changes] CHECK ([ProviderProfileId] IS NOT NULL OR [PerformedAtUtc] IS NOT NULL OR [EncounterId] IS NOT NULL),
    CONSTRAINT [CK_CompletedProcedureAmendments_Hash] CHECK (LEN([RequestHash]) = 64 AND [RequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%'),
    CONSTRAINT [CK_CompletedProcedureAmendments_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_CompletedProcedureAmendments_Number] CHECK ([AmendmentNumber] >= 1),
    CONSTRAINT [CK_CompletedProcedureAmendments_Performed] CHECK ([PerformedAtUtc] IS NULL OR ([PerformedAtUtc] >= '2000-01-01' AND [PerformedAtUtc] < '2200-01-01')),
    CONSTRAINT [CK_CompletedProcedureAmendments_Reason] CHECK (LEN(LTRIM(RTRIM([Reason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [FK_CompletedProcedureAmendments_CompletedProcedures_CompletedProcedureId] FOREIGN KEY ([CompletedProcedureId]) REFERENCES [CompletedProcedures] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedureAmendments_Encounters_EncounterId] FOREIGN KEY ([EncounterId]) REFERENCES [Encounters] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedureAmendments_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_CompletedProcedureAmendments_ProviderProfiles_ProviderProfileId] FOREIGN KEY ([ProviderProfileId]) REFERENCES [ProviderProfiles] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ExternalCaseDocuments] (
    [Id] uniqueidentifier NOT NULL,
    [ReferralCaseId] uniqueidentifier NULL,
    [LabCaseId] uniqueidentifier NULL,
    [DocumentId] uniqueidentifier NOT NULL,
    [LinkedByUserId] uniqueidentifier NOT NULL,
    [LinkedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_ExternalCaseDocuments] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ExternalCaseDocuments_Case] CHECK (([ReferralCaseId] IS NOT NULL AND [LabCaseId] IS NULL) OR ([ReferralCaseId] IS NULL AND [LabCaseId] IS NOT NULL)),
    CONSTRAINT [CK_ExternalCaseDocuments_Time] CHECK ([LinkedAtUtc] >= '2000-01-01' AND [LinkedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_ExternalCaseDocuments_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExternalCaseDocuments_LabCases_LabCaseId] FOREIGN KEY ([LabCaseId]) REFERENCES [LabCases] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExternalCaseDocuments_ReferralCases_ReferralCaseId] FOREIGN KEY ([ReferralCaseId]) REFERENCES [ReferralCases] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExternalCaseDocuments_UserAccounts_LinkedByUserId] FOREIGN KEY ([LinkedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [ExternalCaseEvents] (
    [Id] uniqueidentifier NOT NULL,
    [ReferralCaseId] uniqueidentifier NULL,
    [LabCaseId] uniqueidentifier NULL,
    [Kind] nvarchar(20) NOT NULL,
    [FromStatus] nvarchar(12) NULL,
    [ToStatus] nvarchar(12) NULL,
    [DocumentId] uniqueidentifier NULL,
    [ActorUserId] uniqueidentifier NOT NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [Note] nvarchar(500) NULL,
    CONSTRAINT [PK_ExternalCaseEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_ExternalCaseEvents_Case] CHECK (([ReferralCaseId] IS NOT NULL AND [LabCaseId] IS NULL) OR ([ReferralCaseId] IS NULL AND [LabCaseId] IS NOT NULL)),
    CONSTRAINT [CK_ExternalCaseEvents_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Created','Edited','StatusChanged','DocumentLinked','DocumentUnlinked')),
    CONSTRAINT [CK_ExternalCaseEvents_Note] CHECK ([Note] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Note], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Note] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [Note] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_ExternalCaseEvents_Shape] CHECK (([Kind] = 'StatusChanged' AND [ToStatus] IS NOT NULL AND [DocumentId] IS NULL) OR ([Kind] IN ('DocumentLinked','DocumentUnlinked') AND [DocumentId] IS NOT NULL AND [FromStatus] IS NULL AND [ToStatus] IS NULL) OR ([Kind] IN ('Created','Edited') AND [DocumentId] IS NULL AND [FromStatus] IS NULL AND ([ToStatus] IS NULL OR [Kind] = 'Created'))),
    CONSTRAINT [CK_ExternalCaseEvents_Time] CHECK ([OccurredAtUtc] >= '2000-01-01' AND [OccurredAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_ExternalCaseEvents_Documents_DocumentId] FOREIGN KEY ([DocumentId]) REFERENCES [Documents] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExternalCaseEvents_LabCases_LabCaseId] FOREIGN KEY ([LabCaseId]) REFERENCES [LabCases] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExternalCaseEvents_ReferralCases_ReferralCaseId] FOREIGN KEY ([ReferralCaseId]) REFERENCES [ReferralCases] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExternalCaseEvents_UserAccounts_ActorUserId] FOREIGN KEY ([ActorUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [FollowUpTasks] (
    [Id] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [AssigneeUserId] uniqueidentifier NULL,
    [Title] nvarchar(120) NOT NULL,
    [Note] nvarchar(500) NULL,
    [DueAtUtc] datetimeoffset NOT NULL,
    [Status] nvarchar(10) NOT NULL,
    [RecallIntervalDays] int NULL,
    [RecallOfTaskId] uniqueidentifier NULL,
    [Priority] nvarchar(10) NOT NULL DEFAULT N'Normal',
    [Kind] nvarchar(20) NOT NULL DEFAULT N'Manual',
    [AppointmentId] uniqueidentifier NULL,
    [SourcePlanItemId] uniqueidentifier NULL,
    [SourceReferralCaseId] uniqueidentifier NULL,
    [SourceLabCaseId] uniqueidentifier NULL,
    [SourceKey] nvarchar(100) NULL,
    [ClosedBySystem] bit NOT NULL DEFAULT CAST(0 AS bit),
    [CreatedByUserId] uniqueidentifier NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    [ClosedAtUtc] datetimeoffset NULL,
    [ClosedByUserId] uniqueidentifier NULL,
    [ClosureNote] nvarchar(500) NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_FollowUpTasks] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_FollowUpTasks_Closure] CHECK (([Status] = 'Open' AND [ClosedAtUtc] IS NULL AND [ClosedByUserId] IS NULL AND [ClosureNote] IS NULL AND [ClosedBySystem] = 0) OR ([Status] <> 'Open' AND [ClosedAtUtc] IS NOT NULL AND (([ClosedByUserId] IS NOT NULL AND [ClosedBySystem] = 0) OR ([ClosedByUserId] IS NULL AND [ClosedBySystem] = 1)))),
    CONSTRAINT [CK_FollowUpTasks_ClosureNote] CHECK ([ClosureNote] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([ClosureNote], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [ClosureNote] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [ClosureNote] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_FollowUpTasks_Creator] CHECK ([CreatedByUserId] IS NOT NULL OR [Kind] <> 'Manual'),
    CONSTRAINT [CK_FollowUpTasks_Interval] CHECK ([RecallIntervalDays] IS NULL OR ([RecallIntervalDays] >= 1 AND [RecallIntervalDays] <= 3650)),
    CONSTRAINT [CK_FollowUpTasks_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Manual','Recall','UnscheduledTreatment','ReferralFollowUp','LabCaseDue')),
    CONSTRAINT [CK_FollowUpTasks_Note] CHECK ([Note] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Note], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Note] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(8) + NCHAR(11) + NCHAR(12) + NCHAR(14) + N'-' + NCHAR(31) + N']%', [Note] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_FollowUpTasks_Priority] CHECK ([Priority] COLLATE Latin1_General_CS_AS IN ('Low','Normal','High','Urgent')),
    CONSTRAINT [CK_FollowUpTasks_Recall] CHECK ([RecallOfTaskId] IS NULL OR [RecallOfTaskId] <> [Id]),
    CONSTRAINT [CK_FollowUpTasks_Source] CHECK (([Kind] = 'Manual' AND [SourcePlanItemId] IS NULL AND [SourceReferralCaseId] IS NULL AND [SourceLabCaseId] IS NULL AND [SourceKey] IS NULL) OR ([Kind] = 'Recall' AND [SourcePlanItemId] IS NULL AND [SourceReferralCaseId] IS NULL AND [SourceLabCaseId] IS NULL AND [SourceKey] IS NOT NULL) OR ([Kind] = 'UnscheduledTreatment' AND [SourcePlanItemId] IS NOT NULL AND [SourceReferralCaseId] IS NULL AND [SourceLabCaseId] IS NULL AND [SourceKey] IS NOT NULL) OR ([Kind] = 'ReferralFollowUp' AND [SourcePlanItemId] IS NULL AND [SourceReferralCaseId] IS NOT NULL AND [SourceLabCaseId] IS NULL AND [SourceKey] IS NOT NULL) OR ([Kind] = 'LabCaseDue' AND [SourcePlanItemId] IS NULL AND [SourceReferralCaseId] IS NULL AND [SourceLabCaseId] IS NOT NULL AND [SourceKey] IS NOT NULL)),
    CONSTRAINT [CK_FollowUpTasks_SourceKey] CHECK ([SourceKey] IS NULL OR (LEN([SourceKey]) > 0 AND [SourceKey] COLLATE Latin1_General_BIN2 NOT LIKE '%[^A-Za-z0-9:._]%')),
    CONSTRAINT [CK_FollowUpTasks_Status] CHECK ([Status] COLLATE Latin1_General_CS_AS IN ('Open','Completed','Cancelled')),
    CONSTRAINT [CK_FollowUpTasks_Times] CHECK ([DueAtUtc] >= '2000-01-01' AND [DueAtUtc] < '2200-01-01' AND [CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01' AND ([ClosedAtUtc] IS NULL OR [ClosedAtUtc] >= [CreatedAtUtc])),
    CONSTRAINT [CK_FollowUpTasks_Title] CHECK (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Title], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Title] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Title] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [FK_FollowUpTasks_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_FollowUpTasks_RecallOfTaskId] FOREIGN KEY ([RecallOfTaskId]) REFERENCES [FollowUpTasks] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_LabCases_SourceLabCaseId] FOREIGN KEY ([SourceLabCaseId]) REFERENCES [LabCases] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_ReferralCases_SourceReferralCaseId] FOREIGN KEY ([SourceReferralCaseId]) REFERENCES [ReferralCases] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_TreatmentPlanItems_SourcePlanItemId] FOREIGN KEY ([SourcePlanItemId]) REFERENCES [TreatmentPlanItems] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_UserAccounts_AssigneeUserId] FOREIGN KEY ([AssigneeUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_UserAccounts_ClosedByUserId] FOREIGN KEY ([ClosedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTasks_UserAccounts_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BillingAllocationReleases] (
    [Id] uniqueidentifier NOT NULL,
    [AccountId] uniqueidentifier NOT NULL,
    [PatientId] uniqueidentifier NOT NULL,
    [ReleaseNumber] int NOT NULL,
    [AllocationId] uniqueidentifier NOT NULL,
    [Amount] decimal(18,2) NOT NULL,
    [Cause] nvarchar(10) NOT NULL,
    [RefundEntryId] uniqueidentifier NULL,
    [Reason] nvarchar(500) NULL,
    [IdempotencyKey] nvarchar(64) NOT NULL,
    [ReleasedAtUtc] datetimeoffset NOT NULL,
    [ReleasedByUserId] uniqueidentifier NOT NULL,
    CONSTRAINT [PK_BillingAllocationReleases] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_BillingAllocationReleases_Amount] CHECK ([Amount] > 0 AND [Amount] <= 1000000.00),
    CONSTRAINT [CK_BillingAllocationReleases_Cause] CHECK ([Cause] COLLATE Latin1_General_CS_AS IN ('Refund','Correction') AND (([Cause] = 'Refund' AND [RefundEntryId] IS NOT NULL AND ([Reason] IS NULL OR (LEN(LTRIM(RTRIM([Reason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0))) OR ([Cause] = 'Correction' AND [RefundEntryId] IS NULL AND [Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Reason] COLLATE Latin1_General_BIN2) = 0))),
    CONSTRAINT [CK_BillingAllocationReleases_Key] CHECK (LEN(LTRIM(RTRIM([IdempotencyKey]))) > 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [IdempotencyKey] COLLATE Latin1_General_BIN2) = 0),
    CONSTRAINT [CK_BillingAllocationReleases_Number] CHECK ([ReleaseNumber] >= 1),
    CONSTRAINT [FK_BillingAllocationReleases_BillingAccounts_AccountId] FOREIGN KEY ([AccountId]) REFERENCES [BillingAccounts] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingAllocationReleases_BillingAllocations_AllocationId] FOREIGN KEY ([AllocationId]) REFERENCES [BillingAllocations] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BillingAllocationReleases_BillingEntries_RefundEntryId] FOREIGN KEY ([RefundEntryId]) REFERENCES [BillingEntries] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [FollowUpReminderDeliveries] (
    [Id] uniqueidentifier NOT NULL,
    [TaskId] uniqueidentifier NOT NULL,
    [DueAtUtc] datetimeoffset NOT NULL,
    [Channel] nvarchar(10) NOT NULL,
    [RecipientUserId] uniqueidentifier NOT NULL,
    [Outcome] nvarchar(10) NOT NULL,
    [CreatedAtUtc] datetimeoffset NOT NULL,
    CONSTRAINT [PK_FollowUpReminderDeliveries] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_FollowUpReminderDeliveries_Channel] CHECK ([Channel] COLLATE Latin1_General_CS_AS IN ('InApp')),
    CONSTRAINT [CK_FollowUpReminderDeliveries_Outcome] CHECK ([Outcome] COLLATE Latin1_General_CS_AS IN ('Delivered','Fallback','Unassigned')),
    CONSTRAINT [CK_FollowUpReminderDeliveries_Time] CHECK ([DueAtUtc] >= '2000-01-01' AND [DueAtUtc] < '2200-01-01' AND [CreatedAtUtc] >= '2000-01-01' AND [CreatedAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_FollowUpReminderDeliveries_FollowUpTasks_TaskId] FOREIGN KEY ([TaskId]) REFERENCES [FollowUpTasks] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpReminderDeliveries_UserAccounts_RecipientUserId] FOREIGN KEY ([RecipientUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [FollowUpTaskEvents] (
    [Id] uniqueidentifier NOT NULL,
    [TaskId] uniqueidentifier NOT NULL,
    [Kind] nvarchar(20) NOT NULL,
    [ActorUserId] uniqueidentifier NULL,
    [OccurredAtUtc] datetimeoffset NOT NULL,
    [Detail] nvarchar(200) NULL,
    CONSTRAINT [PK_FollowUpTaskEvents] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_FollowUpTaskEvents_Actor] CHECK ([ActorUserId] IS NOT NULL OR [Kind] IN ('Reminded','SystemCreated','SystemClosed')),
    CONSTRAINT [CK_FollowUpTaskEvents_Detail] CHECK ([Detail] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Detail], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND CHARINDEX(NCHAR(0), [Detail] COLLATE Latin1_General_BIN2) = 0 AND PATINDEX(N'%[' + NCHAR(1) + N'-' + NCHAR(31) + N']%', [Detail] COLLATE Latin1_General_BIN2) = 0)),
    CONSTRAINT [CK_FollowUpTaskEvents_Kind] CHECK ([Kind] COLLATE Latin1_General_CS_AS IN ('Created','Edited','Reassigned','DueChanged','Reminded','Completed','Cancelled','RecallCreated','Assigned','PriorityChanged','SystemCreated','SystemClosed')),
    CONSTRAINT [CK_FollowUpTaskEvents_Time] CHECK ([OccurredAtUtc] >= '2000-01-01' AND [OccurredAtUtc] < '2200-01-01'),
    CONSTRAINT [FK_FollowUpTaskEvents_FollowUpTasks_TaskId] FOREIGN KEY ([TaskId]) REFERENCES [FollowUpTasks] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_FollowUpTaskEvents_UserAccounts_ActorUserId] FOREIGN KEY ([ActorUserId]) REFERENCES [UserAccounts] ([Id]) ON DELETE NO ACTION
);
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'CreatedAtUtc', N'CreatedByUserId', N'IsActive', N'IsBuiltIn', N'Kind', N'Name', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[BillingPaymentMethods]'))
    SET IDENTITY_INSERT [BillingPaymentMethods] ON;
INSERT INTO [BillingPaymentMethods] ([Id], [CreatedAtUtc], [CreatedByUserId], [IsActive], [IsBuiltIn], [Kind], [Name], [UpdatedAtUtc], [UpdatedByUserId])
VALUES ('b1100000-0000-0000-0000-000000000001', '2026-10-01T00:00:00.0000000+00:00', '00000000-0000-0000-0000-000000000000', CAST(1 AS bit), CAST(1 AS bit), N'Cash', N'Cash', NULL, NULL),
('b1100000-0000-0000-0000-000000000002', '2026-10-01T00:00:00.0000000+00:00', '00000000-0000-0000-0000-000000000000', CAST(1 AS bit), CAST(1 AS bit), N'Check', N'Check', NULL, NULL),
('b1100000-0000-0000-0000-000000000003', '2026-10-01T00:00:00.0000000+00:00', '00000000-0000-0000-0000-000000000000', CAST(1 AS bit), CAST(1 AS bit), N'Card', N'Card', NULL, NULL),
('b1100000-0000-0000-0000-000000000004', '2026-10-01T00:00:00.0000000+00:00', '00000000-0000-0000-0000-000000000000', CAST(1 AS bit), CAST(1 AS bit), N'Other', N'Other', NULL, NULL);
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'CreatedAtUtc', N'CreatedByUserId', N'IsActive', N'IsBuiltIn', N'Kind', N'Name', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[BillingPaymentMethods]'))
    SET IDENTITY_INSERT [BillingPaymentMethods] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Extension', N'AddedAtUtc', N'AddedByUserId', N'IsBuiltIn') AND [object_id] = OBJECT_ID(N'[BlockedFileExtensions]'))
    SET IDENTITY_INSERT [BlockedFileExtensions] ON;
INSERT INTO [BlockedFileExtensions] ([Extension], [AddedAtUtc], [AddedByUserId], [IsBuiltIn])
VALUES (N'bat', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'cmd', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'com', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'dll', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'exe', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'hta', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'htm', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'html', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'jar', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'js', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'lnk', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'msi', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'ps1', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'scr', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit)),
(N'vbs', '2026-10-19T00:00:00.0000000+00:00', NULL, CAST(1 AS bit));
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Extension', N'AddedAtUtc', N'AddedByUserId', N'IsBuiltIn') AND [object_id] = OBJECT_ID(N'[BlockedFileExtensions]'))
    SET IDENTITY_INSERT [BlockedFileExtensions] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'AppliesTo', N'Code', N'CreatedAtUtc', N'CreatedByUserId', N'IsActive', N'Label', N'Scope', N'ToothEffect', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[ConditionTypes]'))
    SET IDENTITY_INSERT [ConditionTypes] ON;
INSERT INTO [ConditionTypes] ([Id], [AppliesTo], [Code], [CreatedAtUtc], [CreatedByUserId], [IsActive], [Label], [Scope], [ToothEffect], [UpdatedAtUtc], [UpdatedByUserId])
VALUES ('c0de0001-0000-4000-8000-000000000001', N'Both', N'Caries', '2026-10-04T00:00:00.0000000+00:00', NULL, CAST(1 AS bit), N'Caries', N'Surface', N'None', NULL, NULL),
('c0de0001-0000-4000-8000-000000000002', N'Both', N'Restoration', '2026-10-04T00:00:00.0000000+00:00', NULL, CAST(1 AS bit), N'Restoration', N'Surface', N'None', NULL, NULL),
('c0de0001-0000-4000-8000-000000000003', N'Both', N'Crown', '2026-10-04T00:00:00.0000000+00:00', NULL, CAST(1 AS bit), N'Crown', N'WholeTooth', N'None', NULL, NULL),
('c0de0001-0000-4000-8000-000000000004', N'Both', N'Missing', '2026-10-04T00:00:00.0000000+00:00', NULL, CAST(1 AS bit), N'Missing tooth', N'WholeTooth', N'Absent', NULL, NULL),
('c0de0001-0000-4000-8000-000000000005', N'Permanent', N'Implant', '2026-10-04T00:00:00.0000000+00:00', NULL, CAST(1 AS bit), N'Implant', N'WholeTooth', N'Replacement', NULL, NULL),
('c0de0001-0000-4000-8000-000000000006', N'Both', N'RootCanal', '2026-10-04T00:00:00.0000000+00:00', NULL, CAST(1 AS bit), N'Root canal', N'WholeTooth', N'None', NULL, NULL);
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'AppliesTo', N'Code', N'CreatedAtUtc', N'CreatedByUserId', N'IsActive', N'Label', N'Scope', N'ToothEffect', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[ConditionTypes]'))
    SET IDENTITY_INSERT [ConditionTypes] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Classification', N'Code', N'IsActive', N'Name', N'SortOrder') AND [object_id] = OBJECT_ID(N'[DocumentCategories]'))
    SET IDENTITY_INSERT [DocumentCategories] ON;
INSERT INTO [DocumentCategories] ([Id], [Classification], [Code], [IsActive], [Name], [SortOrder])
VALUES ('d0c00000-0000-0000-0000-000000000001', N'Clinical', N'radiograph', CAST(1 AS bit), N'Radiograph', 10),
('d0c00000-0000-0000-0000-000000000002', N'Clinical', N'photo', CAST(1 AS bit), N'Photo', 20),
('d0c00000-0000-0000-0000-000000000003', N'Clinical', N'referral_letter', CAST(1 AS bit), N'Referral letter', 30),
('d0c00000-0000-0000-0000-000000000004', N'Clinical', N'medical_clearance', CAST(1 AS bit), N'Medical clearance', 40),
('d0c00000-0000-0000-0000-000000000005', N'Clinical', N'lab_report', CAST(1 AS bit), N'Lab report', 50),
('d0c00000-0000-0000-0000-000000000006', N'NonClinical', N'insurance_card', CAST(1 AS bit), N'Insurance card', 60),
('d0c00000-0000-0000-0000-000000000007', N'NonClinical', N'identification', CAST(1 AS bit), N'Identification', 70),
('d0c00000-0000-0000-0000-000000000008', N'Clinical', N'correspondence', CAST(1 AS bit), N'Correspondence', 80),
('d0c00000-0000-0000-0000-000000000009', N'Clinical', N'other', CAST(1 AS bit), N'Other', 90);
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'Classification', N'Code', N'IsActive', N'Name', N'SortOrder') AND [object_id] = OBJECT_ID(N'[DocumentCategories]'))
    SET IDENTITY_INSERT [DocumentCategories] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'LastEventNumber') AND [object_id] = OBJECT_ID(N'[DocumentEventCounter]'))
    SET IDENTITY_INSERT [DocumentEventCounter] ON;
INSERT INTO [DocumentEventCounter] ([Id], [LastEventNumber])
VALUES (1, CAST(0 AS bigint));
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'LastEventNumber') AND [object_id] = OBJECT_ID(N'[DocumentEventCounter]'))
    SET IDENTITY_INSERT [DocumentEventCounter] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'MaxUploadBytes', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[DocumentSettings]'))
    SET IDENTITY_INSERT [DocumentSettings] ON;
INSERT INTO [DocumentSettings] ([Id], [MaxUploadBytes], [UpdatedAtUtc], [UpdatedByUserId])
VALUES (1, CAST(104857600 AS bigint), NULL, NULL);
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'MaxUploadBytes', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[DocumentSettings]'))
    SET IDENTITY_INSERT [DocumentSettings] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'AddedImageId', N'BackgroundKind', N'BundledKey', N'DisplayMode', N'FooterNoticeText', N'RotationOrder', N'RotationPeriod', N'RotationStartDate', N'RotationWeekStartDay', N'ShowFooterNotice', N'ThemeMode', N'UpdatedAtUtc', N'UpdatedByUserAccountId') AND [object_id] = OBJECT_ID(N'[LoginPresentationSettings]'))
    SET IDENTITY_INSERT [LoginPresentationSettings] ON;
INSERT INTO [LoginPresentationSettings] ([Id], [AddedImageId], [BackgroundKind], [BundledKey], [DisplayMode], [FooterNoticeText], [RotationOrder], [RotationPeriod], [RotationStartDate], [RotationWeekStartDay], [ShowFooterNotice], [ThemeMode], [UpdatedAtUtc], [UpdatedByUserAccountId])
VALUES ('00000000-0000-0000-0000-00000000c01a', NULL, N'Bundled', N'teal-doodle', N'Tile', NULL, NULL, NULL, NULL, NULL, CAST(1 AS bit), N'Manual', '2026-11-12T00:00:00.0000000+00:00', NULL);
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'AddedImageId', N'BackgroundKind', N'BundledKey', N'DisplayMode', N'FooterNoticeText', N'RotationOrder', N'RotationPeriod', N'RotationStartDate', N'RotationWeekStartDay', N'ShowFooterNotice', N'ThemeMode', N'UpdatedAtUtc', N'UpdatedByUserAccountId') AND [object_id] = OBJECT_ID(N'[LoginPresentationSettings]'))
    SET IDENTITY_INSERT [LoginPresentationSettings] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Source', N'LastEventNumber', N'UpdatedAtUtc') AND [object_id] = OBJECT_ID(N'[NotificationCursors]'))
    SET IDENTITY_INSERT [NotificationCursors] ON;
INSERT INTO [NotificationCursors] ([Source], [LastEventNumber], [UpdatedAtUtc])
VALUES (N'DocumentEvents', CAST(0 AS bigint), '2026-10-22T00:00:00.0000000+00:00');
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Source', N'LastEventNumber', N'UpdatedAtUtc') AND [object_id] = OBJECT_ID(N'[NotificationCursors]'))
    SET IDENTITY_INSERT [NotificationCursors] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'ChangedAtUtc', N'ChangedByUserId', N'DelegateRole', N'Permission', N'TargetRole') AND [object_id] = OBJECT_ID(N'[PermissionDelegations]'))
    SET IDENTITY_INSERT [PermissionDelegations] ON;
INSERT INTO [PermissionDelegations] ([Id], [ChangedAtUtc], [ChangedByUserId], [DelegateRole], [Permission], [TargetRole])
VALUES ('0e1e9a7e-0000-4000-8000-000000000000', '2026-10-23T00:00:00.0000000+00:00', NULL, N'OfficeManager', N'ImportDocuments', N'Dentist'),
('0e1e9a7e-0000-4000-8000-000000000001', '2026-10-23T00:00:00.0000000+00:00', NULL, N'OfficeManager', N'ImportDocuments', N'Hygienist'),
('0e1e9a7e-0000-4000-8000-000000000002', '2026-10-23T00:00:00.0000000+00:00', NULL, N'OfficeManager', N'ImportDocuments', N'Assistant'),
('0e1e9a7e-0000-4000-8000-000000000003', '2026-10-23T00:00:00.0000000+00:00', NULL, N'OfficeManager', N'ImportDocuments', N'FrontDesk'),
('0e1e9a7e-0000-4000-8000-000000000004', '2026-10-23T00:00:00.0000000+00:00', NULL, N'OfficeManager', N'ImportDocuments', N'Billing');
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'ChangedAtUtc', N'ChangedByUserId', N'DelegateRole', N'Permission', N'TargetRole') AND [object_id] = OBJECT_ID(N'[PermissionDelegations]'))
    SET IDENTITY_INSERT [PermissionDelegations] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'UpdatedAtUtc', N'Version') AND [object_id] = OBJECT_ID(N'[PermissionPolicyState]'))
    SET IDENTITY_INSERT [PermissionPolicyState] ON;
INSERT INTO [PermissionPolicyState] ([Id], [UpdatedAtUtc], [Version])
VALUES (1, '2026-10-23T00:00:00.0000000+00:00', CAST(0 AS bigint));
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'UpdatedAtUtc', N'Version') AND [object_id] = OBJECT_ID(N'[PermissionPolicyState]'))
    SET IDENTITY_INSERT [PermissionPolicyState] OFF;
GO


IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'DefaultIntervalDays', N'DueSoonDays', N'Enabled', N'LeadDays', N'MaxVisitAgeMonths', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[RecallSettings]'))
    SET IDENTITY_INSERT [RecallSettings] ON;
INSERT INTO [RecallSettings] ([Id], [DefaultIntervalDays], [DueSoonDays], [Enabled], [LeadDays], [MaxVisitAgeMonths], [UpdatedAtUtc], [UpdatedByUserId])
VALUES (1, 180, 7, CAST(0 AS bit), 30, 24, '2026-10-24T00:00:00.0000000+00:00', NULL);
IF EXISTS (SELECT * FROM [sys].[identity_columns] WHERE [name] IN (N'Id', N'DefaultIntervalDays', N'DueSoonDays', N'Enabled', N'LeadDays', N'MaxVisitAgeMonths', N'UpdatedAtUtc', N'UpdatedByUserId') AND [object_id] = OBJECT_ID(N'[RecallSettings]'))
    SET IDENTITY_INSERT [RecallSettings] OFF;
GO


CREATE INDEX [IX_AccountPermissionGrants_GrantedByUserAccountId] ON [AccountPermissionGrants] ([GrantedByUserAccountId]);
GO


CREATE UNIQUE INDEX [IX_AccountPermissionGrants_UserAccountId_Permission] ON [AccountPermissionGrants] ([UserAccountId], [Permission]);
GO


CREATE INDEX [IX_AppointmentEvents_AppointmentId_OccurredAtUtc] ON [AppointmentEvents] ([AppointmentId], [OccurredAtUtc]);
GO


CREATE INDEX [IX_Appointments_AppointmentTypeId] ON [Appointments] ([AppointmentTypeId]);
GO


CREATE INDEX [IX_Appointments_FlowState_StartUtc] ON [Appointments] ([FlowState], [StartUtc]);
GO


CREATE INDEX [IX_Appointments_OperatoryId_StartUtc] ON [Appointments] ([OperatoryId], [StartUtc]);
GO


CREATE INDEX [IX_Appointments_PatientId_StartUtc] ON [Appointments] ([PatientId], [StartUtc]);
GO


CREATE INDEX [IX_Appointments_ProviderProfileId_StartUtc] ON [Appointments] ([ProviderProfileId], [StartUtc]);
GO


CREATE UNIQUE INDEX [IX_Appointments_ScheduleKey] ON [Appointments] ([ScheduleKey]) WHERE [ScheduleKey] IS NOT NULL;
GO


CREATE INDEX [IX_Appointments_Status_StartUtc] ON [Appointments] ([Status], [StartUtc]);
GO


CREATE INDEX [IX_Appointments_VisitOperatoryId] ON [Appointments] ([VisitOperatoryId]);
GO


CREATE INDEX [IX_Appointments_VisitProviderProfileId] ON [Appointments] ([VisitProviderProfileId]);
GO


CREATE UNIQUE INDEX [IX_AppointmentTypes_Name] ON [AppointmentTypes] ([Name]);
GO


CREATE INDEX [IX_AuditLogEntries_EntityType_Target_EventType_Time] ON [AuditLogEntries] ([EntityType], [TargetUserAccountId], [EventType], [TimestampUtc] DESC) INCLUDE ([PerformedByUserAccountId]);
GO


CREATE INDEX [IX_AuditSessions_EndedAtUtc_ExpiresAtUtc] ON [AuditSessions] ([EndedAtUtc], [ExpiresAtUtc]);
GO


CREATE INDEX [IX_AuditSessions_UserId] ON [AuditSessions] ([UserId]);
GO


CREATE UNIQUE INDEX [IX_BackgroundJobs_IdempotencyKey] ON [BackgroundJobs] ([IdempotencyKey]);
GO


CREATE INDEX [IX_BackupAlertAcknowledgements_AcknowledgedByUserId] ON [BackupAlertAcknowledgements] ([AcknowledgedByUserId]);
GO


CREATE UNIQUE INDEX [IX_BackupAlertAcknowledgements_BackupNotificationRecordId] ON [BackupAlertAcknowledgements] ([BackupNotificationRecordId]);
GO


CREATE INDEX [IX_BackupNotifications_CreatedAtUtc] ON [BackupNotifications] ([CreatedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_BackupRecords_IdempotencyKey] ON [BackupRecords] ([IdempotencyKey]);
GO


CREATE INDEX [IX_BackupRecords_StartedAtUtc] ON [BackupRecords] ([StartedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_BillingAccounts_PatientId] ON [BillingAccounts] ([PatientId]);
GO


CREATE INDEX [IX_BillingAllocationReleases_AccountId_IdempotencyKey] ON [BillingAllocationReleases] ([AccountId], [IdempotencyKey]);
GO


CREATE UNIQUE INDEX [IX_BillingAllocationReleases_AccountId_ReleaseNumber] ON [BillingAllocationReleases] ([AccountId], [ReleaseNumber]);
GO


CREATE INDEX [IX_BillingAllocationReleases_AllocationId] ON [BillingAllocationReleases] ([AllocationId]);
GO


CREATE INDEX [IX_BillingAllocationReleases_RefundEntryId] ON [BillingAllocationReleases] ([RefundEntryId]) WHERE [RefundEntryId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_BillingAllocations_AccountId_AllocationNumber] ON [BillingAllocations] ([AccountId], [AllocationNumber]);
GO


CREATE INDEX [IX_BillingAllocations_AccountId_IdempotencyKey] ON [BillingAllocations] ([AccountId], [IdempotencyKey]);
GO


CREATE INDEX [IX_BillingAllocations_ChargeEntryId] ON [BillingAllocations] ([ChargeEntryId]);
GO


CREATE INDEX [IX_BillingAllocations_PaymentEntryId] ON [BillingAllocations] ([PaymentEntryId]);
GO


CREATE UNIQUE INDEX [IX_BillingEntries_AccountId_EntryNumber] ON [BillingEntries] ([AccountId], [EntryNumber]);
GO


CREATE UNIQUE INDEX [IX_BillingEntries_AccountId_IdempotencyKey] ON [BillingEntries] ([AccountId], [IdempotencyKey]);
GO


CREATE INDEX [IX_BillingEntries_CorrelationId] ON [BillingEntries] ([CorrelationId]) WHERE [CorrelationId] IS NOT NULL;
GO


CREATE INDEX [IX_BillingEntries_PaidByPatientId] ON [BillingEntries] ([PaidByPatientId]);
GO


CREATE INDEX [IX_BillingEntries_PaymentMethodId] ON [BillingEntries] ([PaymentMethodId]);
GO


CREATE UNIQUE INDEX [IX_BillingEntries_PlanItemId] ON [BillingEntries] ([PlanItemId]) WHERE [PlanItemId] IS NOT NULL;
GO


CREATE INDEX [IX_BillingEntries_RefundsEntryId] ON [BillingEntries] ([RefundsEntryId]) WHERE [RefundsEntryId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_BillingEntries_ReplacesEntryId] ON [BillingEntries] ([ReplacesEntryId]) WHERE [ReplacesEntryId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_BillingEntries_ReversesEntryId] ON [BillingEntries] ([ReversesEntryId]) WHERE [ReversesEntryId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_BillingPaymentMethods_Name] ON [BillingPaymentMethods] ([Name]);
GO


CREATE UNIQUE INDEX [IX_BillingResponsibilities_AccountId_Sequence] ON [BillingResponsibilities] ([AccountId], [Sequence]);
GO


CREATE INDEX [IX_BillingResponsibilities_ResponsiblePatientId] ON [BillingResponsibilities] ([ResponsiblePatientId]);
GO


CREATE INDEX [IX_BlockedFileExtensions_AddedByUserId] ON [BlockedFileExtensions] ([AddedByUserId]);
GO


CREATE INDEX [IX_Clearances_DocumentId] ON [Clearances] ([DocumentId]);
GO


CREATE UNIQUE INDEX [IX_Clearances_PatientId_Kind_ReasonKey] ON [Clearances] ([PatientId], [Kind], [ReasonKey]) WHERE [Status] IN ('Requested','Received');
GO


CREATE INDEX [IX_Clearances_PatientId_Status] ON [Clearances] ([PatientId], [Status]);
GO


CREATE UNIQUE INDEX [IX_ClearanceVersions_ClearanceId_VersionNumber] ON [ClearanceVersions] ([ClearanceId], [VersionNumber]);
GO


CREATE INDEX [IX_ClearanceVersions_DocumentId] ON [ClearanceVersions] ([DocumentId]);
GO


CREATE INDEX [IX_ClinicalRecordCopyIssues_IssuedByUserId] ON [ClinicalRecordCopyIssues] ([IssuedByUserId]);
GO


CREATE UNIQUE INDEX [IX_ClinicalRecordCopyIssues_PatientId_IdempotencyKey] ON [ClinicalRecordCopyIssues] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_ClinicalRecordEvents_EncounterId] ON [ClinicalRecordEvents] ([EncounterId]);
GO


CREATE INDEX [IX_ClinicalRecordEvents_PatientId_OccurredAtUtc] ON [ClinicalRecordEvents] ([PatientId], [OccurredAtUtc]);
GO


CREATE INDEX [IX_ClinicalRecordItems_PatientId_Kind] ON [ClinicalRecordItems] ([PatientId], [Kind]);
GO


CREATE UNIQUE INDEX [IX_ClinicalRecordItems_PatientId_Kind_Name] ON [ClinicalRecordItems] ([PatientId], [Kind], [Name]) WHERE [RemovedAtUtc] IS NULL;
GO


CREATE INDEX [IX_ClinicalRecordItemVersions_EncounterId] ON [ClinicalRecordItemVersions] ([EncounterId]);
GO


CREATE UNIQUE INDEX [IX_ClinicalRecordItemVersions_ItemId_VersionNumber] ON [ClinicalRecordItemVersions] ([ItemId], [VersionNumber]);
GO


CREATE INDEX [IX_ClinicalRecordItemVersions_PatientId_OccurredAtUtc] ON [ClinicalRecordItemVersions] ([PatientId], [OccurredAtUtc]);
GO


CREATE UNIQUE INDEX [IX_ClinicalSectionReviews_PatientId_Section] ON [ClinicalSectionReviews] ([PatientId], [Section]);
GO


CREATE UNIQUE INDEX [IX_CompletedProcedureAmendments_CompletedProcedureId_AmendmentNumber] ON [CompletedProcedureAmendments] ([CompletedProcedureId], [AmendmentNumber]);
GO


CREATE UNIQUE INDEX [IX_CompletedProcedureAmendments_CompletedProcedureId_IdempotencyKey] ON [CompletedProcedureAmendments] ([CompletedProcedureId], [IdempotencyKey]);
GO


CREATE INDEX [IX_CompletedProcedureAmendments_EncounterId] ON [CompletedProcedureAmendments] ([EncounterId]);
GO


CREATE INDEX [IX_CompletedProcedureAmendments_PatientId] ON [CompletedProcedureAmendments] ([PatientId]);
GO


CREATE INDEX [IX_CompletedProcedureAmendments_ProviderProfileId] ON [CompletedProcedureAmendments] ([ProviderProfileId]);
GO


CREATE INDEX [IX_CompletedProcedures_EncounterId] ON [CompletedProcedures] ([EncounterId]);
GO


CREATE INDEX [IX_CompletedProcedures_PatientId_PerformedAtUtc] ON [CompletedProcedures] ([PatientId], [PerformedAtUtc]);
GO


CREATE INDEX [IX_CompletedProcedures_PlanId] ON [CompletedProcedures] ([PlanId]);
GO


CREATE UNIQUE INDEX [IX_CompletedProcedures_PlanItemId] ON [CompletedProcedures] ([PlanItemId]);
GO


CREATE INDEX [IX_CompletedProcedures_ProcedureVersionId] ON [CompletedProcedures] ([ProcedureVersionId]);
GO


CREATE INDEX [IX_CompletedProcedures_ProviderProfileId] ON [CompletedProcedures] ([ProviderProfileId]);
GO


CREATE INDEX [IX_CompletedProcedures_SetId] ON [CompletedProcedures] ([SetId]);
GO


CREATE INDEX [IX_CompletedProcedures_ToothFindingId] ON [CompletedProcedures] ([ToothFindingId]);
GO


CREATE INDEX [IX_CompletionSets_CorrelationId] ON [CompletionSets] ([CorrelationId]);
GO


CREATE INDEX [IX_CompletionSets_PatientId] ON [CompletionSets] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_CompletionSets_PlanId_IdempotencyKey] ON [CompletionSets] ([PlanId], [IdempotencyKey]);
GO


CREATE UNIQUE INDEX [IX_ConditionTypeEvents_ConditionTypeId_EventNumber] ON [ConditionTypeEvents] ([ConditionTypeId], [EventNumber]);
GO


CREATE UNIQUE INDEX [IX_DataExportHistory_ExportId] ON [DataExportHistory] ([ExportId]);
GO


CREATE INDEX [IX_DataExportHistory_RequestedAtUtc] ON [DataExportHistory] ([RequestedAtUtc]);
GO


CREATE INDEX [IX_DataExportHistory_RequestedByUserId] ON [DataExportHistory] ([RequestedByUserId]);
GO


CREATE INDEX [IX_Diagnoses_EncounterId] ON [Diagnoses] ([EncounterId]);
GO


CREATE UNIQUE INDEX [IX_Diagnoses_PatientId_IdempotencyKey] ON [Diagnoses] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_Diagnoses_PatientId_Status] ON [Diagnoses] ([PatientId], [Status]);
GO


CREATE UNIQUE INDEX [IX_DiagnosisLinks_DiagnosisId_LinkType_TargetId] ON [DiagnosisLinks] ([DiagnosisId], [LinkType], [TargetId]);
GO


CREATE INDEX [IX_DiagnosisLinks_PatientId] ON [DiagnosisLinks] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_DiagnosisPlanResolutions_DiagnosisId] ON [DiagnosisPlanResolutions] ([DiagnosisId]);
GO


CREATE INDEX [IX_DiagnosisPlanResolutions_PlanId] ON [DiagnosisPlanResolutions] ([PlanId]);
GO


CREATE UNIQUE INDEX [IX_DiagnosisVersions_DiagnosisId_VersionNumber] ON [DiagnosisVersions] ([DiagnosisId], [VersionNumber]);
GO


CREATE INDEX [IX_DiagnosisVersions_PatientId] ON [DiagnosisVersions] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_DocumentCategories_Code] ON [DocumentCategories] ([Code]);
GO


CREATE UNIQUE INDEX [IX_DocumentCategories_Name] ON [DocumentCategories] ([Name]);
GO


CREATE INDEX [IX_DocumentEvents_ByUserId] ON [DocumentEvents] ([ByUserId]);
GO


CREATE INDEX [IX_DocumentEvents_DocumentId_EventNumber] ON [DocumentEvents] ([DocumentId], [EventNumber]);
GO


CREATE INDEX [IX_DocumentEvents_FromCategoryId] ON [DocumentEvents] ([FromCategoryId]);
GO


CREATE INDEX [IX_DocumentEvents_PatientId_EventNumber] ON [DocumentEvents] ([PatientId], [EventNumber]);
GO


CREATE INDEX [IX_DocumentEvents_RelatedDocumentId] ON [DocumentEvents] ([RelatedDocumentId]);
GO


CREATE INDEX [IX_DocumentEvents_ToCategoryId] ON [DocumentEvents] ([ToCategoryId]);
GO


CREATE INDEX [IX_DocumentIntegrity_CheckedByUserId] ON [DocumentIntegrity] ([CheckedByUserId]);
GO


CREATE INDEX [IX_DocumentIntegrity_Status] ON [DocumentIntegrity] ([Status]);
GO


CREATE UNIQUE INDEX [IX_Documents_BlobId] ON [Documents] ([BlobId]);
GO


CREATE INDEX [IX_Documents_CategoryId] ON [Documents] ([CategoryId]);
GO


CREATE INDEX [IX_Documents_DuplicateOfDocumentId] ON [Documents] ([DuplicateOfDocumentId]);
GO


CREATE INDEX [IX_Documents_EncounterId] ON [Documents] ([EncounterId]);
GO


CREATE INDEX [IX_Documents_ImportedByUserId] ON [Documents] ([ImportedByUserId]);
GO


CREATE INDEX [IX_Documents_InactivatedByUserId] ON [Documents] ([InactivatedByUserId]);
GO


CREATE INDEX [IX_Documents_PatientId_CategoryId_DocumentDate] ON [Documents] ([PatientId], [CategoryId], [DocumentDate]);
GO


CREATE UNIQUE INDEX [IX_Documents_PatientId_IdempotencyKey] ON [Documents] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_Documents_PatientId_Sha256] ON [Documents] ([PatientId], [Sha256]);
GO


CREATE INDEX [IX_Documents_PatientId_Status] ON [Documents] ([PatientId], [Status]);
GO


CREATE INDEX [IX_DocumentSettings_UpdatedByUserId] ON [DocumentSettings] ([UpdatedByUserId]);
GO


CREATE INDEX [IX_DocumentStatusChanges_ByUserId] ON [DocumentStatusChanges] ([ByUserId]);
GO


CREATE INDEX [IX_DocumentStatusChanges_DocumentId_AtUtc] ON [DocumentStatusChanges] ([DocumentId], [AtUtc]);
GO


CREATE UNIQUE INDEX [IX_EncounterAddenda_EncounterId_ClientKey] ON [EncounterAddenda] ([EncounterId], [ClientKey]);
GO


CREATE INDEX [IX_EncounterAddenda_EncounterId_CreatedAtUtc] ON [EncounterAddenda] ([EncounterId], [CreatedAtUtc]);
GO


CREATE INDEX [IX_EncounterEntries_EncounterId_Kind] ON [EncounterEntries] ([EncounterId], [Kind]);
GO


CREATE INDEX [IX_EncounterEvents_EncounterId_OccurredAtUtc] ON [EncounterEvents] ([EncounterId], [OccurredAtUtc]);
GO


CREATE INDEX [IX_EncounterEvents_PatientId] ON [EncounterEvents] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_EncounterNotes_EncounterId_Section] ON [EncounterNotes] ([EncounterId], [Section]);
GO


CREATE UNIQUE INDEX [IX_Encounters_AppointmentId] ON [Encounters] ([AppointmentId]) WHERE [AppointmentId] IS NOT NULL;
GO


CREATE INDEX [IX_Encounters_PatientId_EncounterAtUtc] ON [Encounters] ([PatientId], [EncounterAtUtc]);
GO


CREATE UNIQUE INDEX [IX_Encounters_StartKey] ON [Encounters] ([StartKey]) WHERE [StartKey] IS NOT NULL;
GO


CREATE INDEX [IX_Encounters_TemplateId] ON [Encounters] ([TemplateId]);
GO


CREATE UNIQUE INDEX [IX_EncounterSectionMarks_EncounterId_Section] ON [EncounterSectionMarks] ([EncounterId], [Section]);
GO


CREATE UNIQUE INDEX [IX_EncounterVitals_EncounterId_ClientKey] ON [EncounterVitals] ([EncounterId], [ClientKey]);
GO


CREATE INDEX [IX_EncounterVitals_PatientId_MeasuredAtUtc] ON [EncounterVitals] ([PatientId], [MeasuredAtUtc]);
GO


CREATE INDEX [IX_ExternalCaseDocuments_DocumentId] ON [ExternalCaseDocuments] ([DocumentId]);
GO


CREATE UNIQUE INDEX [IX_ExternalCaseDocuments_LabCaseId_DocumentId] ON [ExternalCaseDocuments] ([LabCaseId], [DocumentId]) WHERE [LabCaseId] IS NOT NULL;
GO


CREATE INDEX [IX_ExternalCaseDocuments_LinkedByUserId] ON [ExternalCaseDocuments] ([LinkedByUserId]);
GO


CREATE UNIQUE INDEX [IX_ExternalCaseDocuments_ReferralCaseId_DocumentId] ON [ExternalCaseDocuments] ([ReferralCaseId], [DocumentId]) WHERE [ReferralCaseId] IS NOT NULL;
GO


CREATE INDEX [IX_ExternalCaseEvents_ActorUserId] ON [ExternalCaseEvents] ([ActorUserId]);
GO


CREATE INDEX [IX_ExternalCaseEvents_DocumentId] ON [ExternalCaseEvents] ([DocumentId]) WHERE [DocumentId] IS NOT NULL;
GO


CREATE INDEX [IX_ExternalCaseEvents_LabCaseId_OccurredAtUtc] ON [ExternalCaseEvents] ([LabCaseId], [OccurredAtUtc]) WHERE [LabCaseId] IS NOT NULL;
GO


CREATE INDEX [IX_ExternalCaseEvents_ReferralCaseId_OccurredAtUtc] ON [ExternalCaseEvents] ([ReferralCaseId], [OccurredAtUtc]) WHERE [ReferralCaseId] IS NOT NULL;
GO


CREATE INDEX [IX_ExternalParties_CreatedByUserId] ON [ExternalParties] ([CreatedByUserId]);
GO


CREATE UNIQUE INDEX [IX_ExternalParties_Kind_Name] ON [ExternalParties] ([Kind], [Name]);
GO


CREATE UNIQUE INDEX [IX_FinancialDocuments_AccountId_DocumentType_DocumentNumber] ON [FinancialDocuments] ([AccountId], [DocumentType], [DocumentNumber]);
GO


CREATE UNIQUE INDEX [IX_FinancialDocuments_AccountId_IdempotencyKey] ON [FinancialDocuments] ([AccountId], [IdempotencyKey]);
GO


CREATE INDEX [IX_FinancialDocuments_PatientId] ON [FinancialDocuments] ([PatientId]);
GO


CREATE INDEX [IX_FinancialDocuments_PaymentEntryId] ON [FinancialDocuments] ([PaymentEntryId]) WHERE [PaymentEntryId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_FinancialDocuments_ReplacesDocumentId] ON [FinancialDocuments] ([ReplacesDocumentId]) WHERE [ReplacesDocumentId] IS NOT NULL;
GO


CREATE INDEX [IX_FollowUpReminderDeliveries_RecipientUserId] ON [FollowUpReminderDeliveries] ([RecipientUserId]);
GO


CREATE UNIQUE INDEX [IX_FollowUpReminderDeliveries_TaskId_DueAtUtc_Channel] ON [FollowUpReminderDeliveries] ([TaskId], [DueAtUtc], [Channel]);
GO


CREATE INDEX [IX_FollowUpTaskEvents_ActorUserId] ON [FollowUpTaskEvents] ([ActorUserId]);
GO


CREATE INDEX [IX_FollowUpTaskEvents_TaskId_OccurredAtUtc] ON [FollowUpTaskEvents] ([TaskId], [OccurredAtUtc]);
GO


CREATE INDEX [IX_FollowUpTasks_AppointmentId] ON [FollowUpTasks] ([AppointmentId]) WHERE [AppointmentId] IS NOT NULL;
GO


CREATE INDEX [IX_FollowUpTasks_AssigneeUserId_Status_DueAtUtc] ON [FollowUpTasks] ([AssigneeUserId], [Status], [DueAtUtc]);
GO


CREATE INDEX [IX_FollowUpTasks_ClosedByUserId] ON [FollowUpTasks] ([ClosedByUserId]);
GO


CREATE INDEX [IX_FollowUpTasks_CreatedByUserId] ON [FollowUpTasks] ([CreatedByUserId]);
GO


CREATE INDEX [IX_FollowUpTasks_Open_Unassigned] ON [FollowUpTasks] ([DueAtUtc]) WHERE [AssigneeUserId] IS NULL AND [Status] = 'Open';
GO


CREATE INDEX [IX_FollowUpTasks_PatientId_Status_DueAtUtc] ON [FollowUpTasks] ([PatientId], [Status], [DueAtUtc]);
GO


CREATE UNIQUE INDEX [IX_FollowUpTasks_RecallOfTaskId] ON [FollowUpTasks] ([RecallOfTaskId]) WHERE [RecallOfTaskId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_FollowUpTasks_SourceKey] ON [FollowUpTasks] ([SourceKey]) WHERE [SourceKey] IS NOT NULL;
GO


CREATE INDEX [IX_FollowUpTasks_SourceLabCaseId] ON [FollowUpTasks] ([SourceLabCaseId]) WHERE [SourceLabCaseId] IS NOT NULL;
GO


CREATE INDEX [IX_FollowUpTasks_SourcePlanItemId] ON [FollowUpTasks] ([SourcePlanItemId]) WHERE [SourcePlanItemId] IS NOT NULL;
GO


CREATE INDEX [IX_FollowUpTasks_SourceReferralCaseId] ON [FollowUpTasks] ([SourceReferralCaseId]) WHERE [SourceReferralCaseId] IS NOT NULL;
GO


CREATE INDEX [IX_FollowUpTasks_Status_DueAtUtc] ON [FollowUpTasks] ([Status], [DueAtUtc]);
GO


CREATE INDEX [IX_FollowUpTasks_Status_Kind_DueAtUtc] ON [FollowUpTasks] ([Status], [Kind], [DueAtUtc]);
GO


CREATE INDEX [IX_FollowUpTasks_Status_Priority_DueAtUtc] ON [FollowUpTasks] ([Status], [Priority], [DueAtUtc]);
GO


CREATE UNIQUE INDEX [IX_FormTemplates_Key] ON [FormTemplates] ([Key]);
GO


CREATE UNIQUE INDEX [IX_FormTemplateVersions_TemplateId_VersionNumber] ON [FormTemplateVersions] ([TemplateId], [VersionNumber]);
GO


CREATE UNIQUE INDEX [IX_IdempotencyReceipts_CommandType_IdempotencyKey] ON [IdempotencyReceipts] ([CommandType], [IdempotencyKey]);
GO


CREATE INDEX [IX_ImportBatches_CommitConfirmedByUserId] ON [ImportBatches] ([CommitConfirmedByUserId]);
GO


CREATE INDEX [IX_ImportBatches_CreatedAtUtc] ON [ImportBatches] ([CreatedAtUtc]);
GO


CREATE INDEX [IX_ImportBatches_CreatedByUserId] ON [ImportBatches] ([CreatedByUserId]);
GO


CREATE UNIQUE INDEX [UX_ImportBatches_OpenFile] ON [ImportBatches] ([SourceKind], [FileSha256]) WHERE [Status] IN ('Uploaded', 'DryRunComplete', 'Committing');
GO


CREATE INDEX [IX_ImportBatchRows_BatchId_Status] ON [ImportBatchRows] ([BatchId], [Status]);
GO


CREATE INDEX [IX_ImportBatchRows_DecisionByUserId] ON [ImportBatchRows] ([DecisionByUserId]);
GO


CREATE INDEX [IX_ImportBatchRows_ResultRecordId] ON [ImportBatchRows] ([ResultRecordId]);
GO


CREATE UNIQUE INDEX [UX_ImportBatchRows_Row] ON [ImportBatchRows] ([BatchId], [RowNumber]);
GO


CREATE INDEX [IX_LabCases_ClosedByUserId] ON [LabCases] ([ClosedByUserId]);
GO


CREATE INDEX [IX_LabCases_CreatedByUserId] ON [LabCases] ([CreatedByUserId]);
GO


CREATE INDEX [IX_LabCases_PartyId] ON [LabCases] ([PartyId]);
GO


CREATE UNIQUE INDEX [IX_LabCases_PatientId_IdempotencyKey] ON [LabCases] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_LabCases_PatientId_Status] ON [LabCases] ([PatientId], [Status]);
GO


CREATE INDEX [IX_LabCases_Status_DueOn] ON [LabCases] ([Status], [DueOn]);
GO


CREATE INDEX [IX_LabCases_TreatmentPlanItemId] ON [LabCases] ([TreatmentPlanItemId]) WHERE [TreatmentPlanItemId] IS NOT NULL;
GO


CREATE INDEX [IX_LoginBackgroundImages_AddedByUserAccountId] ON [LoginBackgroundImages] ([AddedByUserAccountId]);
GO


CREATE UNIQUE INDEX [IX_LoginBackgroundImages_Sha256] ON [LoginBackgroundImages] ([Sha256]);
GO


CREATE UNIQUE INDEX [IX_LoginBackgroundImages_StorageName] ON [LoginBackgroundImages] ([StorageName]);
GO


CREATE INDEX [IX_LoginPresentationSettings_AddedImageId] ON [LoginPresentationSettings] ([AddedImageId]);
GO


CREATE INDEX [IX_LoginPresentationSettings_UpdatedByUserAccountId] ON [LoginPresentationSettings] ([UpdatedByUserAccountId]);
GO


CREATE UNIQUE INDEX [IX_LoginThemeRotationEntries_AddedImageId] ON [LoginThemeRotationEntries] ([AddedImageId]) WHERE [AddedImageId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_LoginThemeRotationEntries_BundledKey] ON [LoginThemeRotationEntries] ([BundledKey]) WHERE [BundledKey] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_LoginThemeRotationEntries_Position] ON [LoginThemeRotationEntries] ([Position]);
GO


CREATE UNIQUE INDEX [IX_LoginThemeRotationEpochs_StartDate] ON [LoginThemeRotationEpochs] ([StartDate]);
GO


CREATE INDEX [IX_MessageRecipients_RecipientUserId] ON [MessageRecipients] ([RecipientUserId]);
GO


CREATE INDEX [IX_Messages_InReplyToMessageId] ON [Messages] ([InReplyToMessageId]);
GO


CREATE INDEX [IX_Messages_RelatedPatientId] ON [Messages] ([RelatedPatientId]);
GO


CREATE INDEX [IX_Messages_SenderUserId_CreatedAtUtc] ON [Messages] ([SenderUserId], [CreatedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_Messages_SenderUserId_IdempotencyKey] ON [Messages] ([SenderUserId], [IdempotencyKey]);
GO


CREATE INDEX [IX_Messages_ThreadId] ON [Messages] ([ThreadId]);
GO


CREATE INDEX [IX_MfaChallenges_UserAccountId] ON [MfaChallenges] ([UserAccountId]);
GO


CREATE INDEX [IX_MfaRecoveryCodes_UserAccountId] ON [MfaRecoveryCodes] ([UserAccountId]);
GO


CREATE INDEX [IX_MfaRecoveryHandoffs_BoundSessionId] ON [MfaRecoveryHandoffs] ([BoundSessionId]);
GO


CREATE INDEX [IX_MfaRecoveryHandoffs_IssuedByUserAccountId] ON [MfaRecoveryHandoffs] ([IssuedByUserAccountId]);
GO


CREATE UNIQUE INDEX [UX_MfaRecoveryHandoffs_OneCurrent] ON [MfaRecoveryHandoffs] ([UserAccountId]) WHERE [CompletedAtUtc] IS NULL AND [VoidedAtUtc] IS NULL;
GO


CREATE UNIQUE INDEX [IX_NoteTemplates_Name] ON [NoteTemplates] ([Name]);
GO


CREATE UNIQUE INDEX [IX_NoteTemplateSections_TemplateId_Section] ON [NoteTemplateSections] ([TemplateId], [Section]);
GO


CREATE UNIQUE INDEX [IX_Notifications_MessageId_RecipientUserId] ON [Notifications] ([MessageId], [RecipientUserId]) WHERE [MessageId] IS NOT NULL;
GO


CREATE INDEX [IX_Notifications_RecipientUserId_DeletedAtUtc_ReadAtUtc] ON [Notifications] ([RecipientUserId], [DeletedAtUtc], [ReadAtUtc]) INCLUDE ([Priority], [CreatedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_Notifications_RecipientUserId_SourceKey] ON [Notifications] ([RecipientUserId], [SourceKey]) WHERE [SourceKey] IS NOT NULL;
GO


CREATE INDEX [IX_Notifications_RelatedDocumentId] ON [Notifications] ([RelatedDocumentId]);
GO


CREATE INDEX [IX_Notifications_RelatedOtherDocumentId] ON [Notifications] ([RelatedOtherDocumentId]);
GO


CREATE INDEX [IX_Notifications_RelatedPatientId] ON [Notifications] ([RelatedPatientId]);
GO


CREATE UNIQUE INDEX [IX_Operatories_LocationId_Name] ON [Operatories] ([LocationId], [Name]);
GO


CREATE INDEX [IX_PasswordResetTokens_UserAccountId] ON [PasswordResetTokens] ([UserAccountId]);
GO


CREATE INDEX [IX_PatientDuplicateDismissals_DismissedByUserId] ON [PatientDuplicateDismissals] ([DismissedByUserId]);
GO


CREATE INDEX [IX_PatientDuplicateDismissals_FirstPatientId] ON [PatientDuplicateDismissals] ([FirstPatientId]);
GO


CREATE UNIQUE INDEX [IX_PatientDuplicateDismissals_OneInForce] ON [PatientDuplicateDismissals] ([PairKey]) WHERE [RestoredAtUtc] IS NULL;
GO


CREATE INDEX [IX_PatientDuplicateDismissals_RestoredByUserId] ON [PatientDuplicateDismissals] ([RestoredByUserId]);
GO


CREATE INDEX [IX_PatientDuplicateDismissals_SecondPatientId] ON [PatientDuplicateDismissals] ([SecondPatientId]);
GO


CREATE INDEX [IX_PatientFormEvents_PatientFormId_OccurredAtUtc] ON [PatientFormEvents] ([PatientFormId], [OccurredAtUtc]);
GO


CREATE INDEX [IX_PatientForms_PatientId_StartedAtUtc] ON [PatientForms] ([PatientId], [StartedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_PatientForms_PatientId_TemplateId] ON [PatientForms] ([PatientId], [TemplateId]) WHERE [Status] = 'Draft';
GO


CREATE INDEX [IX_PatientForms_TemplateId] ON [PatientForms] ([TemplateId]);
GO


CREATE INDEX [IX_PatientForms_TemplateVersionId] ON [PatientForms] ([TemplateVersionId]);
GO


CREATE INDEX [IX_PatientHistory_PatientId_ChangedAtUtc] ON [PatientHistory] ([PatientId], [ChangedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_PatientMergeResolutions_MergeId_Kind_Subject] ON [PatientMergeResolutions] ([MergeId], [Kind], [Subject]);
GO


CREATE INDEX [IX_PatientMerges_MergedByUserId] ON [PatientMerges] ([MergedByUserId]);
GO


CREATE UNIQUE INDEX [IX_PatientMerges_MergeKey] ON [PatientMerges] ([MergeKey]);
GO


CREATE INDEX [IX_PatientMerges_SourcePatientId] ON [PatientMerges] ([SourcePatientId]);
GO


CREATE INDEX [IX_PatientMerges_SurvivorPatientId] ON [PatientMerges] ([SurvivorPatientId]);
GO


CREATE INDEX [IX_PatientRecallPlans_UpdatedByUserId] ON [PatientRecallPlans] ([UpdatedByUserId]);
GO


CREATE INDEX [IX_PatientRecordOpens_PatientId] ON [PatientRecordOpens] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_PatientRegistrationSettings_Singleton] ON [PatientRegistrationSettings] ([Singleton]);
GO


CREATE INDEX [IX_Patients_DateOfBirth] ON [Patients] ([DateOfBirth]);
GO


CREATE UNIQUE INDEX [IX_Patients_DuplicateKey] ON [Patients] ([DuplicateKey]);
GO


CREATE INDEX [IX_Patients_GuarantorPatientId] ON [Patients] ([GuarantorPatientId]);
GO


CREATE INDEX [IX_Patients_HouseholdId] ON [Patients] ([HouseholdId]);
GO


CREATE INDEX [IX_Patients_LastName] ON [Patients] ([LastName]);
GO


CREATE UNIQUE INDEX [IX_Patients_Mrn] ON [Patients] ([Mrn]);
GO


CREATE UNIQUE INDEX [IX_Patients_RegistrationKey] ON [Patients] ([RegistrationKey]) WHERE [RegistrationKey] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_PatientUnmerges_MergeId] ON [PatientUnmerges] ([MergeId]);
GO


CREATE INDEX [IX_PatientUnmerges_UnmergedByUserId] ON [PatientUnmerges] ([UnmergedByUserId]);
GO


CREATE UNIQUE INDEX [IX_PatientUnmerges_UnmergeKey] ON [PatientUnmerges] ([UnmergeKey]);
GO


CREATE INDEX [IX_PerioExamLinks_DiagnosisId] ON [PerioExamLinks] ([DiagnosisId]);
GO


CREATE UNIQUE INDEX [IX_PerioExamLinks_ExamId_LinkType_Reference] ON [PerioExamLinks] ([ExamId], [LinkType], [Reference]);
GO


CREATE INDEX [IX_PerioExamLinks_PatientId] ON [PerioExamLinks] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_PerioExams_PatientId_IdempotencyKey] ON [PerioExams] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_PerioExams_PatientId_RecordedAtUtc] ON [PerioExams] ([PatientId], [RecordedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_PerioReadings_ExamId_ToothKey_Site] ON [PerioReadings] ([ExamId], [ToothKey], [Site]);
GO


CREATE INDEX [IX_PerioReadings_ToothKey] ON [PerioReadings] ([ToothKey]);
GO


CREATE UNIQUE INDEX [IX_PerioSessionReadings_SessionId_ToothKey_Site] ON [PerioSessionReadings] ([SessionId], [ToothKey], [Site]);
GO


CREATE UNIQUE INDEX [IX_PerioSessions_ExamId] ON [PerioSessions] ([ExamId]) WHERE [ExamId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_PerioSessions_OneDraftPerPatient] ON [PerioSessions] ([PatientId]) WHERE [Status] = 'Draft';
GO


CREATE UNIQUE INDEX [IX_PerioSessionTeeth_SessionId_ToothKey] ON [PerioSessionTeeth] ([SessionId], [ToothKey]);
GO


CREATE UNIQUE INDEX [IX_PerioToothRecords_ExamId_ToothKey] ON [PerioToothRecords] ([ExamId], [ToothKey]);
GO


CREATE INDEX [IX_PermissionDelegations_ChangedByUserId] ON [PermissionDelegations] ([ChangedByUserId]);
GO


CREATE UNIQUE INDEX [IX_PermissionDelegations_DelegateRole_Permission_TargetRole] ON [PermissionDelegations] ([DelegateRole], [Permission], [TargetRole]);
GO


CREATE UNIQUE INDEX [IX_PracticeLocations_Name] ON [PracticeLocations] ([Name]);
GO


CREATE UNIQUE INDEX [UX_PracticeLocations_SingleActive] ON [PracticeLocations] ([IsActive]) WHERE [IsActive] = 1;
GO


CREATE INDEX [IX_PracticeOwnerDesignations_StaffProfileId] ON [PracticeOwnerDesignations] ([StaffProfileId]);
GO


CREATE UNIQUE INDEX [UX_PracticeOwnerDesignations_OneActive] ON [PracticeOwnerDesignations] ([Slot]) WHERE [EndedAtUtc] IS NULL;
GO


CREATE UNIQUE INDEX [IX_PrescriptionDetails_DraftId] ON [PrescriptionDetails] ([DraftId]) WHERE [DraftId] IS NOT NULL;
GO


CREATE INDEX [IX_PrescriptionDetails_FinalizedByUserId] ON [PrescriptionDetails] ([FinalizedByUserId]);
GO


CREATE UNIQUE INDEX [IX_PrescriptionDetails_SupersedesPrescriptionId] ON [PrescriptionDetails] ([SupersedesPrescriptionId]) WHERE [SupersedesPrescriptionId] IS NOT NULL;
GO


CREATE INDEX [IX_PrescriptionDrafts_CreatedByUserId] ON [PrescriptionDrafts] ([CreatedByUserId]);
GO


CREATE INDEX [IX_PrescriptionDrafts_FinalizedPrescriptionId] ON [PrescriptionDrafts] ([FinalizedPrescriptionId]);
GO


CREATE UNIQUE INDEX [IX_PrescriptionDrafts_PatientId_CreateKey] ON [PrescriptionDrafts] ([PatientId], [CreateKey]);
GO


CREATE INDEX [IX_PrescriptionDrafts_PatientId_Status_UpdatedAtUtc] ON [PrescriptionDrafts] ([PatientId], [Status], [UpdatedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_PrescriptionDrafts_SupersedesPrescriptionId] ON [PrescriptionDrafts] ([SupersedesPrescriptionId]) WHERE [SupersedesPrescriptionId] IS NOT NULL AND [Status] = 'Draft';
GO


CREATE INDEX [IX_PrescriptionDrafts_UpdatedByUserId] ON [PrescriptionDrafts] ([UpdatedByUserId]);
GO


CREATE INDEX [IX_PrescriptionEvents_ActorUserId] ON [PrescriptionEvents] ([ActorUserId]);
GO


CREATE UNIQUE INDEX [IX_PrescriptionEvents_OneEnding] ON [PrescriptionEvents] ([PrescriptionId]) WHERE [EventType] IN ('Cancelled','Discontinued','Superseded');
GO


CREATE UNIQUE INDEX [IX_PrescriptionEvents_OneFinalized] ON [PrescriptionEvents] ([PrescriptionId]) WHERE [EventType] = 'Finalized';
GO


CREATE INDEX [IX_PrescriptionEvents_PrescriptionId_OccurredAtUtc] ON [PrescriptionEvents] ([PrescriptionId], [OccurredAtUtc]);
GO


CREATE INDEX [IX_PrescriptionEvents_SupersededByPrescriptionId] ON [PrescriptionEvents] ([SupersededByPrescriptionId]);
GO


CREATE INDEX [IX_PrescriptionIssues_EventCutoffId] ON [PrescriptionIssues] ([EventCutoffId]);
GO


CREATE INDEX [IX_PrescriptionIssues_IssuedByUserId] ON [PrescriptionIssues] ([IssuedByUserId]);
GO


CREATE UNIQUE INDEX [IX_PrescriptionIssues_PrescriptionId_IdempotencyKey] ON [PrescriptionIssues] ([PrescriptionId], [IdempotencyKey]);
GO


CREATE INDEX [IX_Prescriptions_PatientId_CreatedAtUtc] ON [Prescriptions] ([PatientId], [CreatedAtUtc]);
GO


CREATE UNIQUE INDEX [IX_Prescriptions_PatientId_IdempotencyKey] ON [Prescriptions] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_Prescriptions_PrescriberUserId] ON [Prescriptions] ([PrescriberUserId]);
GO


CREATE UNIQUE INDEX [IX_ProcedureDefinitions_CodeSystem_Code] ON [ProcedureDefinitions] ([CodeSystem], [Code]);
GO


CREATE INDEX [IX_ProcedureDefinitions_IsActive] ON [ProcedureDefinitions] ([IsActive]);
GO


CREATE UNIQUE INDEX [IX_ProcedureEvents_ProcedureId_EventNumber] ON [ProcedureEvents] ([ProcedureId], [EventNumber]);
GO


CREATE INDEX [IX_ProcedureVersions_ProcedureId_EffectiveFrom] ON [ProcedureVersions] ([ProcedureId], [EffectiveFrom]);
GO


CREATE UNIQUE INDEX [IX_ProcedureVersions_ProcedureId_VersionNumber] ON [ProcedureVersions] ([ProcedureId], [VersionNumber]);
GO


CREATE INDEX [IX_ProviderBlockedTimes_ProviderProfileId_StartUtc] ON [ProviderBlockedTimes] ([ProviderProfileId], [StartUtc]);
GO


CREATE UNIQUE INDEX [IX_ProviderProfiles_StaffProfileId] ON [ProviderProfiles] ([StaffProfileId]);
GO


CREATE INDEX [IX_ProviderWeeklyAvailabilities_ProviderProfileId_DayOfWeek] ON [ProviderWeeklyAvailabilities] ([ProviderProfileId], [DayOfWeek]);
GO


CREATE INDEX [IX_RecallSettings_UpdatedByUserId] ON [RecallSettings] ([UpdatedByUserId]);
GO


CREATE INDEX [IX_ReferralCases_ClosedByUserId] ON [ReferralCases] ([ClosedByUserId]);
GO


CREATE INDEX [IX_ReferralCases_CreatedByUserId] ON [ReferralCases] ([CreatedByUserId]);
GO


CREATE INDEX [IX_ReferralCases_EncounterId] ON [ReferralCases] ([EncounterId]) WHERE [EncounterId] IS NOT NULL;
GO


CREATE INDEX [IX_ReferralCases_PartyId] ON [ReferralCases] ([PartyId]);
GO


CREATE UNIQUE INDEX [IX_ReferralCases_PatientId_IdempotencyKey] ON [ReferralCases] ([PatientId], [IdempotencyKey]);
GO


CREATE INDEX [IX_ReferralCases_PatientId_Status] ON [ReferralCases] ([PatientId], [Status]);
GO


CREATE INDEX [IX_ReferralCases_Status_DueOn] ON [ReferralCases] ([Status], [DueOn]);
GO


CREATE UNIQUE INDEX [IX_ReportBaselineMetrics_BaselineId_MetricKey] ON [ReportBaselineMetrics] ([BaselineId], [MetricKey]);
GO


CREATE UNIQUE INDEX [IX_ReportBaselines_IdempotencyKey] ON [ReportBaselines] ([IdempotencyKey]);
GO


CREATE INDEX [IX_ReportBaselines_SetAtUtc] ON [ReportBaselines] ([SetAtUtc]);
GO


CREATE INDEX [IX_ReportBaselines_SetByUserId] ON [ReportBaselines] ([SetByUserId]);
GO


CREATE UNIQUE INDEX [UX_ReportBaselines_NameKey_Period] ON [ReportBaselines] ([NameKey], [PeriodFrom], [PeriodTo]);
GO


CREATE INDEX [IX_RestoreDrills_BackupRecordId] ON [RestoreDrills] ([BackupRecordId]);
GO


CREATE INDEX [IX_RestoreDrills_StartedAtUtc] ON [RestoreDrills] ([StartedAtUtc]);
GO


CREATE INDEX [IX_RolePermissionHistories_ChangedByUserId] ON [RolePermissionHistories] ([ChangedByUserId]);
GO


CREATE INDEX [IX_RolePermissionHistories_PolicyVersion] ON [RolePermissionHistories] ([PolicyVersion]);
GO


CREATE INDEX [IX_RolePermissionHistories_Role_Permission_PolicyVersion] ON [RolePermissionHistories] ([Role], [Permission], [PolicyVersion]);
GO


CREATE INDEX [IX_RolePermissionOverrides_ChangedByUserId] ON [RolePermissionOverrides] ([ChangedByUserId]);
GO


CREATE UNIQUE INDEX [IX_RolePermissionOverrides_Role_Permission] ON [RolePermissionOverrides] ([Role], [Permission]);
GO


CREATE UNIQUE INDEX [IX_SafetyAlertAcknowledgements_AlertId_UserId_Revision] ON [SafetyAlertAcknowledgements] ([AlertId], [UserId], [Revision]);
GO


CREATE INDEX [IX_SafetyAlertAcknowledgements_PatientId] ON [SafetyAlertAcknowledgements] ([PatientId]);
GO


CREATE UNIQUE INDEX [IX_SafetyAlerts_PatientId_Category_Title] ON [SafetyAlerts] ([PatientId], [Category], [Title]) WHERE [Status] = 'Active';
GO


CREATE INDEX [IX_SafetyAlerts_PatientId_Status] ON [SafetyAlerts] ([PatientId], [Status]);
GO


CREATE INDEX [IX_SafetyAlerts_SourceItemId] ON [SafetyAlerts] ([SourceItemId]);
GO


CREATE UNIQUE INDEX [IX_SafetyAlertVersions_AlertId_VersionNumber] ON [SafetyAlertVersions] ([AlertId], [VersionNumber]);
GO


CREATE UNIQUE INDEX [IX_SetupTokens_TokenHash] ON [SetupTokens] ([TokenHash]);
GO


CREATE UNIQUE INDEX [IX_SignedFormSnapshots_PatientFormId] ON [SignedFormSnapshots] ([PatientFormId]);
GO


CREATE INDEX [IX_SignedFormSnapshots_PatientId_SignedAtUtc] ON [SignedFormSnapshots] ([PatientId], [SignedAtUtc]);
GO


CREATE INDEX [IX_StaffProfiles_DisplayName] ON [StaffProfiles] ([DisplayName]);
GO


CREATE UNIQUE INDEX [IX_StaffProfiles_UserAccountId] ON [StaffProfiles] ([UserAccountId]) WHERE [UserAccountId] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_ToothFindingLinks_FindingId_LinkType_Reference] ON [ToothFindingLinks] ([FindingId], [LinkType], [Reference]);
GO


CREATE INDEX [IX_ToothFindingLinks_PatientId] ON [ToothFindingLinks] ([PatientId]);
GO


CREATE INDEX [IX_ToothFindings_Condition] ON [ToothFindings] ([Condition]);
GO


CREATE INDEX [IX_ToothFindings_PatientId_Status] ON [ToothFindings] ([PatientId], [Status]);
GO


CREATE UNIQUE INDEX [IX_ToothFindings_PatientId_ToothKey_Surface_Condition] ON [ToothFindings] ([PatientId], [ToothKey], [Surface], [Condition]) WHERE [Status] = 'Active';
GO


CREATE UNIQUE INDEX [IX_ToothFindingVersions_FindingId_VersionNumber] ON [ToothFindingVersions] ([FindingId], [VersionNumber]);
GO


CREATE INDEX [IX_ToothFindingVersions_PatientId] ON [ToothFindingVersions] ([PatientId]);
GO


CREATE INDEX [IX_TreatmentPlanCopyIssues_IssuedByUserId] ON [TreatmentPlanCopyIssues] ([IssuedByUserId]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanCopyIssues_PlanId_IdempotencyKey] ON [TreatmentPlanCopyIssues] ([PlanId], [IdempotencyKey]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanEvents_PlanId_EventNumber] ON [TreatmentPlanEvents] ([PlanId], [EventNumber]);
GO


CREATE INDEX [IX_TreatmentPlanItemAppointmentLinks_AppointmentId] ON [TreatmentPlanItemAppointmentLinks] ([AppointmentId]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanItemAppointmentLinks_ItemId_Sequence] ON [TreatmentPlanItemAppointmentLinks] ([ItemId], [Sequence]);
GO


CREATE INDEX [IX_TreatmentPlanItemAppointmentLinks_PlanId] ON [TreatmentPlanItemAppointmentLinks] ([PlanId]);
GO


CREATE INDEX [IX_TreatmentPlanItems_DiagnosisId] ON [TreatmentPlanItems] ([DiagnosisId]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanItems_PlanId_IdempotencyKey] ON [TreatmentPlanItems] ([PlanId], [IdempotencyKey]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanItems_PlanId_ItemNumber] ON [TreatmentPlanItems] ([PlanId], [ItemNumber]);
GO


CREATE INDEX [IX_TreatmentPlanItems_ProcedureId] ON [TreatmentPlanItems] ([ProcedureId]);
GO


CREATE INDEX [IX_TreatmentPlanItems_ProcedureVersionId] ON [TreatmentPlanItems] ([ProcedureVersionId]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanItemStates_ItemId_Sequence] ON [TreatmentPlanItemStates] ([ItemId], [Sequence]);
GO


CREATE INDEX [IX_TreatmentPlanItemStates_PlanId] ON [TreatmentPlanItemStates] ([PlanId]);
GO


CREATE INDEX [IX_TreatmentPlanRevisionItems_ItemId] ON [TreatmentPlanRevisionItems] ([ItemId]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanRevisionItems_RevisionId_ItemId] ON [TreatmentPlanRevisionItems] ([RevisionId], [ItemId]);
GO


CREATE INDEX [IX_TreatmentPlanRevisionItems_RevisionId_PhaseNumber] ON [TreatmentPlanRevisionItems] ([RevisionId], [PhaseNumber]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanRevisionPhases_RevisionId_PhaseNumber] ON [TreatmentPlanRevisionPhases] ([RevisionId], [PhaseNumber]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanRevisions_PlanId_EventNumber] ON [TreatmentPlanRevisions] ([PlanId], [EventNumber]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlanRevisions_PlanId_RevisionNumber] ON [TreatmentPlanRevisions] ([PlanId], [RevisionNumber]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlans_PatientId_IdempotencyKey] ON [TreatmentPlans] ([PatientId], [IdempotencyKey]);
GO


CREATE UNIQUE INDEX [IX_TreatmentPlans_PatientId_ReferenceCode] ON [TreatmentPlans] ([PatientId], [ReferenceCode]) WHERE [ReferenceCode] IS NOT NULL;
GO


CREATE INDEX [IX_TreatmentPlans_PatientId_Status] ON [TreatmentPlans] ([PatientId], [Status]);
GO


CREATE UNIQUE INDEX [IX_UserAccounts_Username] ON [UserAccounts] ([Username]);
GO


CREATE UNIQUE INDEX [UX_UserAccounts_OneDeploymentAdministrator] ON [UserAccounts] ([AccountKind]) WHERE [AccountKind] = 1;
GO


CREATE UNIQUE INDEX [IX_VisitCheckoutOutcomes_ActorUserId_IdempotencyKey] ON [VisitCheckoutOutcomes] ([ActorUserId], [IdempotencyKey]);
GO


CREATE INDEX [IX_VisitCheckoutOutcomes_AppointmentId_ItemCode_RecordedAtUtc] ON [VisitCheckoutOutcomes] ([AppointmentId], [ItemCode], [RecordedAtUtc]);
GO


CREATE INDEX [IX_VisitCheckoutOutcomes_LinkedAppointmentId] ON [VisitCheckoutOutcomes] ([LinkedAppointmentId]);
GO


CREATE UNIQUE INDEX [IX_VisitCheckoutOutcomes_SupersedesId] ON [VisitCheckoutOutcomes] ([SupersedesId]) WHERE [SupersedesId] IS NOT NULL;
GO


