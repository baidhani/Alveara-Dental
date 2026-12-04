<#
.SYNOPSIS
  DEV ONLY. Reports duplicate report baselines; with -Delete, removes them on a disposable test clone only. ALV-N027 slice 7 (F-216), brief section 7 as amended by
  Amendment 01 (review R02).

.DESCRIPTION
  Default (report-only): runs the read-only duplicate query, the same text as ReportBaselineDuplicateCheck.Sql (a test pins that), and prints the total number of
  duplicate groups and up to 20 groups with their key and baseline ids (the first id of each group is the one -Delete keeps). It changes nothing.

  -Delete (Amendment 01 A3): allowed only on a database named exactly AlveraTest_<32 lowercase hex> that equals -ConfirmDatabase; AlveraDev, every AlveraManual* name
  and every other name are refused before any delete statement. In ONE transaction it disables both append-only triggers (TR_ReportBaselineMetrics_Guard,
  TR_ReportBaselines_Guard), deletes the metrics of the rows that go and then those rows (the row kept per key is the first by SetAtUtc, then Id, in SQL Server's
  order), enables both triggers again and commits. Any failure rolls the whole transaction back, the disables included. After commit or rollback it reads
  sys.triggers and requires both to be enabled. It never runs automatically; outside the owner-test-4 test, only the owner runs it.

  -InjectFault AfterDisable (test only): raises an error after both triggers are disabled and the deletes ran, before commit. Allowed only under the same name rule.

  -TestName <name> (no connection): applies only the -Delete name rule to <name> and exits 0 (allowed) or 2 (refused).

  Exit codes: 0 done; 2 refused (name or confirmation); 3 the delete failed and was rolled back; 4 a guard trigger is not enabled afterwards; 1 anything else.
#>
param(
    [string]$Server = $(if ($env:ALVERA_SQL_SERVER) { $env:ALVERA_SQL_SERVER } else { '.\SQLEXPRESS' }),
    [string]$Database,
    [switch]$Delete,
    [string]$ConfirmDatabase,
    [ValidateSet('None', 'AfterDisable')][string]$InjectFault = 'None',
    [string]$TestName
)

$ErrorActionPreference = 'Stop'
$CloneName = '^AlveraTest_[0-9a-f]{32}$'
$Triggers = @('TR_ReportBaselineMetrics_Guard', 'TR_ReportBaselines_Guard')

function Test-CleanupDatabaseName([string]$Name) { return [bool]($Name -cmatch $CloneName) }

if ($PSBoundParameters.ContainsKey('TestName')) {
    if (Test-CleanupDatabaseName $TestName) { Write-Output "allowed: $TestName"; exit 0 }
    Write-Output "refused: $TestName is not a disposable test clone (AlveraTest_<32 lowercase hex>)"; exit 2
}

if (-not $Database) { Write-Output 'refused: -Database is required'; exit 2 }
if ($InjectFault -ne 'None' -and -not $Delete) { Write-Output 'refused: -InjectFault is only for -Delete'; exit 2 }
if ($Delete -and -not $ConfirmDatabase) { Write-Output 'refused: -Delete needs -ConfirmDatabase <the connected database name>'; exit 2 }

# BEGIN DUPLICATE QUERY (byte-identical with ReportBaselineDuplicateCheck.Sql)
$ReportSql = @'
WITH [d] AS (
    SELECT UPPER(LTRIM(RTRIM([Name]))) AS [NameKey], [PeriodFrom], [PeriodTo]
    FROM [ReportBaselines]
    GROUP BY UPPER(LTRIM(RTRIM([Name]))), [PeriodFrom], [PeriodTo]
    HAVING COUNT(*) > 1)
SELECT (SELECT COUNT(*) FROM [d]) AS [TotalGroups], [g].[NameKey], [g].[PeriodFrom], [g].[PeriodTo],
    (SELECT STRING_AGG(CONVERT(nvarchar(max), [b].[Id]), N',') WITHIN GROUP (ORDER BY [b].[SetAtUtc], [b].[Id])
     FROM [ReportBaselines] AS [b]
     WHERE UPPER(LTRIM(RTRIM([b].[Name]))) = [g].[NameKey] AND [b].[PeriodFrom] = [g].[PeriodFrom] AND [b].[PeriodTo] = [g].[PeriodTo]) AS [Ids]
FROM (SELECT TOP (20) [NameKey], [PeriodFrom], [PeriodTo] FROM [d] ORDER BY [NameKey], [PeriodFrom], [PeriodTo]) AS [g]
ORDER BY [g].[NameKey], [g].[PeriodFrom], [g].[PeriodTo];
'@
# END DUPLICATE QUERY

$DeleteSql = @'
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    DISABLE TRIGGER [TR_ReportBaselineMetrics_Guard] ON [ReportBaselineMetrics];
    DISABLE TRIGGER [TR_ReportBaselines_Guard] ON [ReportBaselines];
    SELECT [Id] INTO #gone FROM (
        SELECT [Id], ROW_NUMBER() OVER (PARTITION BY UPPER(LTRIM(RTRIM([Name]))), [PeriodFrom], [PeriodTo] ORDER BY [SetAtUtc], [Id]) AS [rn]
        FROM [ReportBaselines]) AS [r]
    WHERE [rn] > 1;
    DELETE [m] FROM [ReportBaselineMetrics] AS [m] INNER JOIN #gone AS [g] ON [m].[BaselineId] = [g].[Id];
    DELETE [b] FROM [ReportBaselines] AS [b] INNER JOIN #gone AS [g] ON [b].[Id] = [g].[Id];
    DECLARE @removed int = (SELECT COUNT(*) FROM #gone);
    IF @fault = 1 THROW 51399, 'Injected fault after both guard triggers were disabled (test only).', 1;
    ENABLE TRIGGER [TR_ReportBaselines_Guard] ON [ReportBaselines];
    ENABLE TRIGGER [TR_ReportBaselineMetrics_Guard] ON [ReportBaselineMetrics];
    COMMIT TRANSACTION;
    SELECT @removed;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH
'@

$connection = New-Object System.Data.SqlClient.SqlConnection "Server=$Server;Database=$Database;Integrated Security=True;TrustServerCertificate=True;Connect Timeout=15"
$exit = 1
try {
    $connection.Open()
    $name = (New-Object System.Data.SqlClient.SqlCommand('SELECT DB_NAME();', $connection)).ExecuteScalar()

    # report-only part (always runs first; changes nothing)
    $command = New-Object System.Data.SqlClient.SqlCommand($ReportSql, $connection)
    $command.CommandTimeout = 30
    $reader = $command.ExecuteReader()
    $total = 0; $groups = @()
    while ($reader.Read()) {
        $total = $reader.GetInt32(0)
        $groups += ('{0} | {1:yyyy-MM-dd} to {2:yyyy-MM-dd} | ids (kept first): {3}' -f $reader.GetString(1), $reader.GetDateTime(2), $reader.GetDateTime(3), $reader.GetString(4))
    }
    $reader.Close()
    Write-Output "database: $name"
    Write-Output "duplicate groups: $total$(if ($total -gt 0) { ' (code report_baseline_duplicates)' })"
    $groups | ForEach-Object { Write-Output "  $_" }

    if (-not $Delete) { $exit = 0 }
    elseif ($ConfirmDatabase -cne $name) { Write-Output "refused: -ConfirmDatabase '$ConfirmDatabase' is not the connected database '$name'"; $exit = 2 }   # every refusal comes before any delete statement
    elseif (-not (Test-CleanupDatabaseName $name)) { Write-Output "refused: $name is not a disposable test clone (AlveraTest_<32 lowercase hex>)"; $exit = 2 }
    else {
        Write-Output 'reminder: take a backup first if this database matters (this is a disposable test clone)'
        $deleteCommand = New-Object System.Data.SqlClient.SqlCommand($DeleteSql, $connection)
        $deleteCommand.CommandTimeout = 60
        [void]$deleteCommand.Parameters.Add('@fault', [System.Data.SqlDbType]::Bit)
        $deleteCommand.Parameters['@fault'].Value = [int]($InjectFault -eq 'AfterDisable')
        try {
            $removed = $deleteCommand.ExecuteScalar()
            Write-Output "deleted duplicate baselines: $removed (with their metrics); kept the first per key"
            $exit = 0
        }
        catch {
            # PowerShell wraps a .NET method's exception (MethodInvocationException): report the SQL error underneath it
            $sqlError = $_.Exception; while ($sqlError -and -not ($sqlError -is [System.Data.SqlClient.SqlException])) { $sqlError = $sqlError.InnerException }
            if (-not $sqlError) { throw }
            Write-Output "delete failed and was rolled back: error_class=SqlException number=$($sqlError.Number) message=$($sqlError.Message)"
            $exit = 3
        }
    }
}
catch {
    $inner = $_.Exception; while ($inner.InnerException) { $inner = $inner.InnerException }
    Write-Output "failed: error_class=$($inner.GetType().Name) message=$($inner.Message)"
    $exit = 1
}
finally {
    if ($Delete -and $connection.State -eq 'Open') {
        # after commit or rollback: both guard triggers must be enabled
        $check = New-Object System.Data.SqlClient.SqlCommand("SELECT [name] FROM sys.triggers WHERE [name] IN (N'TR_ReportBaselineMetrics_Guard', N'TR_ReportBaselines_Guard') AND [is_disabled] = 0;", $connection)
        $r = $check.ExecuteReader(); $enabled = @(); while ($r.Read()) { $enabled += $r.GetString(0) }; $r.Close()
        foreach ($t in $Triggers) { if ($enabled -notcontains $t) { Write-Output "GUARD TRIGGER NOT ENABLED: $t"; $exit = 4 } }
        if ($exit -ne 4) { Write-Output 'guard triggers: both enabled' }
    }
    $connection.Dispose()
}
exit $exit
