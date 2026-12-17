using System.Text.Json.Serialization;

namespace Alveara.Api.Architecture.Billing;

/// <summary>
/// ALV-N021 A1 (A1-DECISION-01): the frozen date basis of a template-version-2 statement's aging. Each instant was converted to the practice's calendar date with its own zone offset when the document was
/// previewed; the basis is stored in the issued document's envelope and repeated in its content (so the hash binds it), and a reprint ages from these dates, never from the zone rules of the day it reprints.
/// No amount is in it. <c>ServiceDays</c> lists every charge open at the cut-offs.
/// </summary>
public sealed record DocumentAgingBasis(string Policy, string TimeZoneId, string AsOfUtc, string AsOfLocalDate, IReadOnlyList<DocumentServiceDay> ServiceDays);
public sealed record DocumentServiceDay(int Number, string ServiceLocalDate);

/// <summary>The practice as a document shows it (name, phone, address), kept in the issued document's envelope so a reprint shows the practice as it was on the day.</summary>
public sealed record DocumentPractice(string Name, string? Phone, string? AddressLine);

/// <summary>Who a document is about or addressed to. <c>IsSelf</c> is true when it is the account's own patient.</summary>
/// <remarks>ALV-N026 (OQ-2): <c>Mrn</c> is set on template version 4 and later only, and left out of the JSON when null, so a version 1-3 party serializes (and hashes) exactly as before.</remarks>
public sealed record DocumentParty(Guid PatientId, string Name, bool IsSelf, [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] long? Mrn = null);

/// <summary>One ledger entry as a document shows it. Amounts are fixed two-place text so the canonical bytes (and so the hash) never depend on how a number was stored or computed.</summary>
/// ALV-N024: <c>ReversedByNumber</c> (template version 3 only) names the reversal that undid this line; it is left out of the JSON when null, so a version-1 or version-2 line serializes as before.
public sealed record DocumentLine(int Number, string Kind, string Amount, string BalanceAfter, string? ProcedureCode, string? ProcedureDescription, string? Method, string? Reason, string RecordedAtUtc,
    int? ReversesNumber, int? RefundsNumber, int? ReplacesNumber, [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? ReversedByNumber = null);

public sealed record DocumentOpenCharge(int Number, string? ProcedureCode, string? ProcedureDescription, string Amount, string Paid, string Open, string ServiceDateUtc, int AgeDays, string Bucket);
public sealed record DocumentUnapplied(int PaymentNumber, string Amount);
public sealed record DocumentAging(string Current, string Days31To60, string Days61To90, string Over90);

/// <summary>
/// The canonical content of a statement at its cut-offs. Everything in it is derived from the preserved ledger as it stood at those cut-offs plus the display envelope. <c>AgingBasis</c> is set only on
/// template version 2 and is left out of the JSON when null, so a version-1 statement serializes byte for byte as it did before version 2 existed. ALV-N024: <c>AdjustmentTotal</c> (version 3 only) is
/// the adjustments in force at the cut-offs, so that OpenChargeTotal - UnappliedTotal + AdjustmentTotal = Balance; left out of the JSON when null.
/// </summary>
public sealed record StatementContent(string DocumentType, int TemplateVersion, string AsOfUtc, string Currency, DocumentParty Patient, DocumentParty Addressee, IReadOnlyList<DocumentLine> Lines,
    IReadOnlyList<DocumentOpenCharge> OpenCharges, IReadOnlyList<DocumentUnapplied> Unapplied, DocumentAging Aging, string Balance, string OpenChargeTotal, string UnappliedTotal, DocumentPractice? Practice = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DocumentAgingBasis? AgingBasis = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? AdjustmentTotal = null);

public sealed record ReceiptApplication(int ChargeNumber, string? ProcedureCode, string? ProcedureDescription, string Amount);

/// <summary>The canonical content of a receipt for one payment at its cut-offs: what was received, how, from whom, what it paid and what was left unapplied, and the balance owed then.</summary>
public sealed record ReceiptContent(string DocumentType, int TemplateVersion, string AsOfUtc, string Currency, DocumentParty Patient, DocumentParty ReceivedFrom, int PaymentNumber, string Amount, string? Method,
    string ReceivedAtUtc, IReadOnlyList<ReceiptApplication> Applications, string Unapplied, string RefundedToDate, string BalanceOwed, DocumentPractice? Practice = null);

/// <summary>The four cut-offs and the instant that fix what a document contains. Appending to the ledger never changes what is at or before them.</summary>
public sealed record FinancialCutOffs(int EntryNumber, int AllocationNumber, int ReleaseNumber, int ResponsibilitySequence, DateTimeOffset AsOfUtc);

/// <summary>
/// The non-financial display envelope stored with an issued document, so a reprint shows the same names (the addressee as resolved on the day) whatever has changed since. A version-2 statement also stores its
/// frozen <see cref="DocumentAgingBasis"/> here (dates only); version-1 documents have none.
/// </summary>
/// <remarks>ALV-N026 S5: <c>RenderBundleId</c> records the PDF engine bundle current when a version-4 document was issued (stored on the document's own immutable row, never part of its content or
/// hash); left out when null, so earlier envelopes read back unchanged.</remarks>
public sealed record DocumentEnvelope(DocumentParty Patient, DocumentParty Addressee, string AddresseeSource, string Currency, DocumentPractice? Practice = null, DocumentAgingBasis? AgingBasis = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? RenderBundleId = null);

/// <summary>A preview: the content a person is reviewing, its hash, and the token that issuing must present. Exactly one of <c>Statement</c> and <c>Receipt</c> is set.</summary>
public sealed record DocumentPreview(string DocumentType, FinancialCutOffs CutOffs, int TemplateVersion, string ContentHash, string PreviewToken, StatementContent? Statement, ReceiptContent? Receipt,
    int? ReplacesNumber = null);

/// <summary>ALV-N024 (PD-17): <c>ReplacesDocumentId</c> previews a deliberate replacement of that receipt (the latest one of its payment nobody has replaced); without it a receipt is previewed only for a payment that has none.</summary>
public sealed record DocumentPreviewInput(string? DocumentType, int? PaymentEntryNumber, Guid? ReplacesDocumentId = null);
/// <summary>ALV-N024 (PD-17): <c>ReplacementReason</c> is required when the preview was a replacement, and ignored otherwise.</summary>
public sealed record IssueDocumentInput(string? PreviewToken, string? IdempotencyKey, string? ReplacementReason = null);

/// <summary>
/// An issued document as listed. ALV-N024 adds what is true of it now (never part of its content or hash): the receipt it replaces and why, the receipt that superseded it, whether its payment has since been
/// reversed or (partly) refunded, and <c>LegacyDuplicate</c> - one of several receipts of one payment issued before replacements existed (OQ-4: shown with a neutral notice, never rewritten).
/// </summary>
public sealed record IssuedDocumentView(Guid Id, string DocumentType, int DocumentNumber, int? PaymentEntryNumber, FinancialCutOffs CutOffs, int TemplateVersion, string ContentHash, DateTimeOffset IssuedAtUtc, string? IssuedByName,
    int? ReplacesNumber = null, string? ReplacementReason = null, int? SupersededByNumber = null, bool PaymentReversed = false, decimal PaymentRefunded = 0m, bool LegacyDuplicate = false);

/// <summary>An issued document rebuilt exactly as issued, plus separate notes on what has happened since (never part of the issued content or its hash).</summary>
public sealed record IssuedDocumentDetail(IssuedDocumentView Document, StatementContent? Statement, ReceiptContent? Receipt, IReadOnlyList<string> CurrentStatus);

/// <summary>One thing that happened on an account, from the preserved history, with the completed procedure behind a charge named in <c>Source</c>.</summary>
public sealed record TimelineEvent(DateTimeOffset AtUtc, string Type, int? Number, string Summary, decimal? Amount, string? Source, string? ActorName, Guid? PlanItemId = null, Guid? CompletedProcedureId = null,
    DateOnly? SourcePerformedOn = null, DateTimeOffset? AppointmentStartUtc = null);   // ALV-N028 G5 (U-094): the practice-local date in Source, as its own field, so the screen can show it in the practice date format; ALV-N028 preflight (U-119): a no-show fee's appointment start, so the screen shows it in the practice date and time format

/// <summary>What is open on the account now, by age. Live aging uses the latest amendment of a completed procedure's performed time; an issued document ages as it did on its own day.</summary>
public sealed record AgingView(DateTimeOffset AsOfUtc, string Currency, DocumentAging Buckets, IReadOnlyList<DocumentOpenCharge> OpenCharges);

/// <summary>
/// ALV-007-C02 R02: where a charge came from, for a person who may read billing and need not be allowed to read the clinical record. It names the procedure, the tooth and surface, the charge and what the completion
/// recorded in billing terms (that a completion record exists, when it was recorded, when the procedure was performed and whether that time was amended); it never carries the provider, the encounter, the chart
/// effect, the diagnosis or any clinical wording. <c>CompletionRecorded</c> is false for a procedure completed the old, state-only way (it has a charge but no completion record).
/// </summary>
public sealed record ChargeSourceView(int EntryNumber, string ProcedureCode, string ProcedureDescription, string? ToothKey, string? Surface, decimal ChargeAmount, string Currency, bool ChargeReversed,
    bool CompletionRecorded, Guid? CompletedProcedureId, DateTimeOffset? CompletedAtUtc, DateTimeOffset? PerformedAtUtc, bool PerformedTimeAmended, Guid? CorrelationId);
