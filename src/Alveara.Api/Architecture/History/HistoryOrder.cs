namespace Alveara.Api.Architecture.History;

/// <summary>
/// U-123 (ALV-N028 preflight, owner approval 2026-12-13): the order in which history entries were recorded. Three append-only histories (document status changes,
/// external-case events, follow-up task events) carry <c>RecordedSequence</c>, issued by the database from one shared SQL sequence when the row is inserted
/// (<c>NEXT VALUE FOR [HistoryRecordSequence]</c> as the column default), so two entries written at the same instant - even by two requests at once - still
/// read in the order they were recorded. Rows written before the migration keep NULL: their recording order was never stored and is not invented. Readers order
/// by time, then by the sequence, then by id (only to be deterministic), and mark every entry whose place among same-instant entries is not known.
/// </summary>
public static class HistoryOrder
{
    public const string SequenceName = "HistoryRecordSequence";
    public const string ColumnDefaultSql = "NEXT VALUE FOR [" + SequenceName + "]";

    /// <summary>
    /// For each entry (in the order given): true when it shares its instant with another entry and at least one of them has no recorded sequence, so their
    /// relative order is not known. Entries alone at their instant, or all sequenced, are false.
    /// </summary>
    public static bool[] SameInstantOrderUnknown<T>(IReadOnlyList<T> entries, Func<T, DateTimeOffset> at, Func<T, long?> sequence)
    {
        var flags = new bool[entries.Count];
        foreach (var group in entries.Select((e, i) => (e, i)).GroupBy(x => at(x.e).UtcTicks))
        {
            var members = group.ToList();
            if (members.Count < 2 || members.All(m => sequence(m.e) is not null)) continue;
            foreach (var m in members) flags[m.i] = true;
        }
        return flags;
    }
}
