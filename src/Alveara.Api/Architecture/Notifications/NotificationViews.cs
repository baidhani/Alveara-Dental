namespace Alveara.Api.Architecture.Notifications;

/// <summary>One thing wrong with a field of a request, named so the screen can point at it.</summary>
public sealed record NotificationProblem(string Field, string Code, string Message);

/// <summary>A notification or message action that was refused; nothing was saved. <see cref="Code"/> is the stable <c>error</c> code of the API (docs/NOTIFICATIONS.md).</summary>
public class NotificationException(string code, string message, int statusCode, IReadOnlyList<NotificationProblem>? problems = null, int? retryAfterSeconds = null) : Exception(message)
{
    public string Code { get; } = code;
    public int StatusCode { get; } = statusCode;
    public IReadOnlyList<NotificationProblem> Problems { get; } = problems ?? [];
    public int? RetryAfterSeconds { get; } = retryAfterSeconds;
}

/// <summary>What the bell and the banner need, from an index: never the list. The banner counts only Important and Urgent unread entries.</summary>
public sealed record NotificationSummary(int Unread, int UnreadImportant, int UnreadUrgent, DateTimeOffset? NewestBannerAtUtc);

/// <summary>
/// One entry of the caller's own list. It holds a kind, a priority and times, and for a message the sender's name and the subject (the panel shows them); it never holds a patient name, a patient id,
/// a file name or message text. <see cref="HasPatientLink"/> only says that a server-checked link exists; the link is resolved from the notification, never built from an id the client holds.
/// </summary>
/// <remarks>ALV-N027 slice 5 Part B (Addendum 03): <c>HiddenAtUtc</c> is set only in the hidden list, and null in the unread and history lists.</remarks>
/// <remarks>ALV-N031: <c>DisplayPriority</c> is what the list shows (an individual confirmation reminder that is no longer Open shows as Normal; every other entry shows its stored
/// <c>Priority</c>); <c>ReminderState</c> is Open, Confirmed or NoLongerDue for an individual reminder and null otherwise; <c>HasConfirmationLink</c> is true for both confirmation kinds.</remarks>
/// <remarks>ALV-N032 R02 (brief 5.1): for a late notice, <c>AppointmentTime</c> is the practice-local time ("09:00") of the start stored on the notice (never the appointment's
/// current start), and <c>HasBoardLink</c> says a permission-checked link to that day's Visit board exists (GET notifications/{id}/board-link).</remarks>
public sealed record NotificationView(Guid Id, string Kind, string Priority, DateTimeOffset CreatedAtUtc, DateTimeOffset? ReadAtUtc, Guid? MessageId, string? SenderName, bool HasPatientLink, DateTimeOffset? HiddenAtUtc = null,
    string? DisplayPriority = null, string? ReminderState = null, bool HasConfirmationLink = false, string? AppointmentTime = null, bool HasBoardLink = false);

/// <summary>ALV-N032 R02 (brief 5.1): where a late notice goes - the Visit board on the practice day of the start that triggered it. No patient detail.</summary>
public sealed record BoardLinkTarget(string Path, string Date);

public sealed record NotificationPage(IReadOnlyList<NotificationView> Items, int Total, int Page, int PageSize);

public sealed record NotificationResult(int Changed);

/// <summary>Where a notification or message link goes, returned only after the server confirmed the caller may view that patient.</summary>
public sealed record PatientLinkTarget(string Path);

/// <summary>A message the caller wrote or received. Read receipts are shown to the sender only.</summary>
/// ALV-N027 slice 5 (Addendum 02, review R01): <see cref="SenderUserId"/> lets a participant address a reply to the sender; it is returned only on the participant-scoped reads.
public sealed record MessageView(Guid Id, Guid ThreadId, Guid? InReplyToMessageId, string SenderName, bool IsFromMe, string? Subject, string Body, string Priority, DateTimeOffset SentAtUtc, bool HasPatientLink,
    IReadOnlyList<MessageRecipientView> Recipients, DateTimeOffset? MyReadAtUtc, Guid SenderUserId);

public sealed record MessageRecipientView(Guid UserId, string Name, DateTimeOffset? ReadAtUtc);

/// <summary>A row of the inbox or the sent list. ALV-N027 slice 5 (Addendum 02, review R01): <see cref="Recipients"/> names who a SENT message went to and when each read it,
/// ordered by name then id; it is always empty in the inbox (read receipts are the sender's only). <see cref="RecipientCount"/> and <see cref="ReadCount"/> keep their meaning.</summary>
public sealed record MessageListItem(Guid Id, Guid ThreadId, string SenderName, bool IsFromMe, string? Subject, string Priority, DateTimeOffset SentAtUtc, int RecipientCount, int ReadCount, bool IsUnread,
    IReadOnlyList<MessageRecipientView> Recipients);

public sealed record MessagePage(IReadOnlyList<MessageListItem> Items, int Total, int Page, int PageSize);

public sealed record MessageRecipientChoice(Guid UserId, string Name, string Role);

/// <summary>What a send asks for. Nothing in it is trusted until the service has checked it. The patient link is checked by the caller's permission before it reaches the service.</summary>
public sealed record SendMessageRequest(IReadOnlyList<Guid>? RecipientUserIds, string? Subject, string? Body, string? Priority, Guid? RelatedPatientId, Guid? InReplyToMessageId, string? IdempotencyKey);

public sealed record SendMessageResult(MessageView Message, bool Replayed);

/// <summary>One row of the administrator's notification history: metadata only, never a subject, a body or a patient identifier.</summary>
public sealed record NotificationHistoryItem(Guid Id, string RecipientName, string Kind, string Priority, string Status, DateTimeOffset CreatedAtUtc, DateTimeOffset? ReadAtUtc, DateTimeOffset? DeletedAtUtc, string? SourceKey, Guid? MessageId);

public sealed record NotificationHistoryPage(IReadOnlyList<NotificationHistoryItem> Items, int Total, int Page, int PageSize);

/// <summary>The content of one message or thread opened through the audited break-glass action.</summary>
public sealed record BreakGlassResult(Guid? MessageId, Guid? ThreadId, IReadOnlyList<BreakGlassMessage> Messages);

public sealed record BreakGlassMessage(Guid Id, string SenderName, string? Subject, string Body, string Priority, DateTimeOffset SentAtUtc, IReadOnlyList<string> RecipientNames);

/// <summary>What the break-glass request states: whose message, why, and that the administrator confirmed.</summary>
public sealed record BreakGlassRequest(Guid? MessageId, Guid? ThreadId, string? Reason, bool Confirmed);
