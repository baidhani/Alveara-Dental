using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Patients;
using Alveara.Api.Architecture.Scheduling;

namespace Alveara.Api.Data;

/// <summary>
/// The <see cref="Appointment"/> and <see cref="AppointmentEvent"/> model, moved verbatim out of <c>AlveraDbContext.cs</c> by ALV-N036 step S0 (brief section 14,
/// owner exception E-1, 2026-12-11) with no change to the model; ALV-N036's own mappings are added here, never to <c>AlveraDbContext.cs</c>.
/// </summary>
internal static class AppointmentModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        // STORY-004: appointments. Every relationship is Restrict (a provider, operatory, type or patient with appointments can
        // never be deleted out from under them). The period indexes serve the overlap checks; the unique ScheduleKey makes a
        // retried request unable to book twice; the check constraint is a last line of defence against an inverted period.
        modelBuilder.Entity<Appointment>(e =>
        {
            e.Property(a => a.Status).HasMaxLength(20);
            e.Property(a => a.ScheduleKey).HasMaxLength(100);
            e.Property(a => a.RowVersion).IsRowVersion();
            e.HasOne<Patient>().WithMany().HasForeignKey(a => a.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<ProviderProfile>().WithMany().HasForeignKey(a => a.ProviderProfileId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Operatory>().WithMany().HasForeignKey(a => a.OperatoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<AppointmentType>().WithMany().HasForeignKey(a => a.AppointmentTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(a => new { a.ProviderProfileId, a.StartUtc });
            e.HasIndex(a => new { a.OperatoryId, a.StartUtc });
            e.HasIndex(a => new { a.PatientId, a.StartUtc });
            e.HasIndex(a => a.ScheduleKey).IsUnique().HasFilter("[ScheduleKey] IS NOT NULL");
            e.ToTable(t => t.HasCheckConstraint("CK_Appointments_Period", "[EndUtc] > [StartUtc]"));
            // ALV-004-C01
            e.Property(a => a.Notes).HasMaxLength(1000);
            e.Property(a => a.CancelReason).HasMaxLength(400);
            e.HasIndex(a => new { a.Status, a.StartUtc });
            // STORY-011: patient flow. The database refuses an unknown flow state, and refuses any flow beyond Scheduled on an appointment
            // that is Cancelled or NoShow (last line of defence behind the service's rule).
            e.Property(a => a.FlowState).HasMaxLength(20).HasDefaultValue(PatientFlowStates.Scheduled);
            e.ToTable(t =>
            {
                // ALV-011-C01 widened this from STORY-011's four states to the full visit chain (the original four keep their values)
                // Case-sensitive on purpose: the database's default collation ignores case, which would let 'completed' in - a value the application treats as unknown.
                t.HasCheckConstraint("CK_Appointments_FlowState",
                    "[FlowState] COLLATE Latin1_General_CS_AS IN ('Scheduled','Confirmed','CheckedIn','Ready','Seated','InTreatment','CheckedOut','Completed')");
                t.HasCheckConstraint("CK_Appointments_FlowNeedsScheduled", "[FlowState] = 'Scheduled' OR [Status] = 'Scheduled'");
            });
            // ALV-011-C01: the visit-time provider and operatory (Restrict like every relationship), and the index the live board and the occupancy check read.
            e.HasOne<ProviderProfile>().WithMany().HasForeignKey(a => a.VisitProviderProfileId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Operatory>().WithMany().HasForeignKey(a => a.VisitOperatoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(a => new { a.FlowState, a.StartUtc });
            // ALV-N021 A2 (M1, OD-19): the cancel category is one of the controlled list (case-sensitive), and only a cancelled appointment may carry one
            e.Property(a => a.CancelCategory).HasMaxLength(20);
            e.ToTable(t => t.HasCheckConstraint("CK_Appointments_CancelCategory",
                $"[CancelCategory] IS NULL OR ([Status] = '{AppointmentStatuses.Cancelled}' AND [CancelCategory] COLLATE Latin1_General_CS_AS IN ({PrescriptionModel.In(AppointmentCancelCategories.Stored)}))"));   // ALV-N036: All widened to Stored (adds the system category 'replaced')
            // ALV-N036 (OD-33): the replacement link. An original is replaced at most once (unique filtered index), never by itself, and the request fingerprint is set exactly with the link.
            e.Property(a => a.ReplaceRequestSha256).HasColumnType("char(64)");
            e.HasOne<Appointment>().WithMany().HasForeignKey(a => a.ReplacesAppointmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(a => a.ReplacesAppointmentId).IsUnique().HasFilter("[ReplacesAppointmentId] IS NOT NULL").HasDatabaseName("UX_Appointments_ReplacesAppointmentId");
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Appointments_ReplacesNotSelf", "[ReplacesAppointmentId] IS NULL OR [ReplacesAppointmentId] <> [Id]");
                t.HasCheckConstraint("CK_Appointments_ReplaceRequest",
                    "([ReplacesAppointmentId] IS NULL AND [ReplaceRequestSha256] IS NULL) OR ([ReplacesAppointmentId] IS NOT NULL AND [ReplaceRequestSha256] IS NOT NULL)");
            });
        });

        // ALV-004-C01: an appointment's history. Append-only; Restrict like every other relationship.
        modelBuilder.Entity<AppointmentEvent>(e =>
        {
            e.Property(v => v.EventType).HasMaxLength(20);
            e.Property(v => v.Detail).HasMaxLength(400);
            // ALV-N021 A2 (M1): the reason and category of a move (reason never blank when given)
            e.Property(v => v.Reason).HasMaxLength(500);
            e.Property(v => v.Category).HasMaxLength(20);
            // ALV-N021 A2 (M4): a move's destination - an id always with its non-blank name, and only on the three move events
            e.Property(v => v.NewProviderName).HasMaxLength(MoveDestination.NameMaxLength);
            e.Property(v => v.NewOperatoryName).HasMaxLength(MoveDestination.NameMaxLength);
            e.Property(v => v.Automatic).HasDefaultValue(false);   // ALV-N032
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_AppointmentEvents_Automatic", "[Automatic] = 0 OR ([EventType] = 'NoShow' AND [ActorUserId] IS NULL)");   // ALV-N032: only the job's no-show, with no actor
                t.HasCheckConstraint("CK_AppointmentEvents_Reason", "[Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0");
                t.HasCheckConstraint("CK_AppointmentEvents_NewProvider",
                    "([NewProviderProfileId] IS NULL AND [NewProviderName] IS NULL) OR ([NewProviderProfileId] IS NOT NULL AND [NewProviderName] IS NOT NULL AND LEN(LTRIM(RTRIM([NewProviderName]))) > 0)");
                t.HasCheckConstraint("CK_AppointmentEvents_NewOperatory",
                    "([NewOperatoryId] IS NULL AND [NewOperatoryName] IS NULL) OR ([NewOperatoryId] IS NOT NULL AND [NewOperatoryName] IS NOT NULL AND LEN(LTRIM(RTRIM([NewOperatoryName]))) > 0)");
                t.HasCheckConstraint("CK_AppointmentEvents_Destination",
                    "([NewStartUtc] IS NULL AND [NewProviderProfileId] IS NULL AND [NewOperatoryId] IS NULL) OR [EventType] IN ('Rescheduled','ProviderReassigned','RoomChanged','Replaced','Replaces')");   // ALV-N036 adds Replaced, Replaces
            });
            e.HasOne<Appointment>().WithMany().HasForeignKey(v => v.AppointmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(v => new { v.AppointmentId, v.OccurredAtUtc });
        });
    }
}
