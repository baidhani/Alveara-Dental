# ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): the chain runner's harness checkpoint and its ONE explicitly requested restore.
#
# This is a HARNESS operation on the run's own throw-away database (AlveraChain_<run id>), never the product's restore. The product has no in-place restore; its
# restore drill (/api/backup/backups/{id}/restore-drill) restores into a separate, isolated target and leaves the live data alone. Production restore stays in ALV-N013's scope.
#
# Safeguards (owner, 2026-12-13):
#   - only the verified checkpoint of the current run's database is restored: database name, backup-set id, COPY_ONLY, file SHA-256 and run-owned paths are checked
#     (scripts/chain/CheckpointRestore.mjs decides) immediately before the restore, and RESTORE VERIFYONLY runs again;
#   - the restore happens only when a stage asks for it through the control channel (restore.request), at most once per run, only while this run's API is stopped;
#     nothing here ever restores to recover from a failure;
#   - the content before the restore is kept as evidence (pre-restore-content.json), and the restored content is compared with the checkpoint's before the API starts again.
# Dot-sourced by scripts/Invoke-AccumulatedChain.ps1 after DevEnvironment.ps1 and ChainSafety.ps1 (it uses Invoke-DevSql, Assert-ChainDatabase and $SqlServer).

Set-StrictMode -Version Latest

# Rows and two content checksums per table (CHECKSUM_AGG and the bigint sum of BINARY_CHECKSUM(*): one cancels pairs of equal changes, the other does not), plus the snapshot options.
# BINARY_CHECKSUM skips text/ntext/image/xml columns; the chain stages compare records through the API as well, so this is one of two checks, not the only one.
function Get-ChainContentSnapshot([string]$Database, [string]$RunId) {
    Assert-ChainDatabase $Database $RunId
    $sql = @"
SET NOCOUNT ON;
DECLARE @s sysname, @t sysname, @q nvarchar(600), @n bigint, @c int, @m bigint;
DECLARE @r TABLE (name nvarchar(300), n bigint, c int, m bigint);
DECLARE tables_cursor CURSOR LOCAL FAST_FORWARD FOR SELECT s.name, t.name FROM sys.tables t JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE t.is_ms_shipped = 0;
OPEN tables_cursor; FETCH NEXT FROM tables_cursor INTO @s, @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @q = N'SELECT @n = COUNT_BIG(*), @c = ISNULL(CHECKSUM_AGG(BINARY_CHECKSUM(*)), 0), @m = ISNULL(SUM(CAST(BINARY_CHECKSUM(*) AS bigint)), 0) FROM ' + QUOTENAME(@s) + N'.' + QUOTENAME(@t);
    EXEC sp_executesql @q, N'@n bigint OUTPUT, @c int OUTPUT, @m bigint OUTPUT', @n = @n OUTPUT, @c = @c OUTPUT, @m = @m OUTPUT;
    INSERT @r VALUES (CASE WHEN @s = N'dbo' THEN @t ELSE @s + N'.' + @t END, @n, @c, @m);
    FETCH NEXT FROM tables_cursor INTO @s, @t;
END
CLOSE tables_cursor; DEALLOCATE tables_cursor;
SELECT name + N'|' + CAST(n AS nvarchar(20)) + N'|' + CAST(c AS nvarchar(20)) + N'|' + CAST(m AS nvarchar(30)) FROM @r ORDER BY name;
"@
    $tables = [ordered]@{}
    foreach ($line in (Invoke-DevSql $sql $Database)) {
        if ("$line".Trim() -match '^(.+)\|(\d+)\|(-?\d+)\|(-?\d+)$') { $tables[$Matches[1]] = [ordered]@{ rows = [int64]$Matches[2]; checksum = [int64]$Matches[3]; checksumSum = $Matches[4] } }
    }
    $opt = ("$(Invoke-DevSql "SET NOCOUNT ON; SELECT CAST(is_read_committed_snapshot_on AS varchar(1)) + '|' + CAST(snapshot_isolation_state AS varchar(1)) FROM sys.databases WHERE name = N'$Database'" | Select-Object -First 1)").Trim()
    return [ordered]@{ tables = $tables; options = [ordered]@{ readCommittedSnapshot = $opt.StartsWith('1|'); snapshotIsolation = $opt.EndsWith('|1') } }
}

# One RESTORE ... ONLY command read with its column headers ('|'-separated), so a column is found by name whatever the SQL Server version adds.
function Get-BackupRows([string]$Command) {
    $ErrorActionPreference = 'Continue'
    $out = & sqlcmd -S $SqlServer -d master -E -b -W -s '|' -Q $Command 2>&1
    if ($LASTEXITCODE -ne 0) { throw "SQL failed on $SqlServer : $($out -join ' ')" }
    $lines = @($out | ForEach-Object { "$_" } | Where-Object { $_.Trim() -ne '' -and $_ -notmatch '^\(\d+ rows? affected\)$' })
    if ($lines.Count -lt 3) { return @() }
    $names = $lines[0].Split('|')
    return @($lines | Select-Object -Skip 2 | ForEach-Object { $cells = $_.Split('|'); $row = @{}; for ($i = 0; $i -lt $names.Count; $i++) { $row[$names[$i].Trim()] = $(if ($i -lt $cells.Count) { $cells[$i].Trim() } else { '' }) }; $row })
}

# What the file on disk says it is: header (database, backup set, COPY_ONLY), the database files it would write, and its SHA-256.
function Get-BackupFileFacts([string]$Path) {
    $p = $Path.Replace("'", "''")
    $header = @(Get-BackupRows "RESTORE HEADERONLY FROM DISK = N'$p'")
    if ($header.Count -ne 1) { throw "the checkpoint file holds $($header.Count) backup sets; exactly one is expected" }
    $files = @(Get-BackupRows "RESTORE FILELISTONLY FROM DISK = N'$p'" | ForEach-Object { $_['PhysicalName'] })
    return [ordered]@{
        sha256 = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
        header = [ordered]@{ databaseName = $header[0]['DatabaseName']; backupSetGuid = $header[0]['BackupSetGUID']; isCopyOnly = ($header[0]['IsCopyOnly'] -eq '1') }
        fileList = $files
    }
}

function Write-ChainJson([string]$Path, $Value) { ConvertTo-Json -InputObject $Value -Depth 8 | Set-Content -LiteralPath $Path -Encoding utf8 }

# checkpoint.request: a COPY_ONLY backup of the run's database while it is quiet (the content is read before and after the backup and must be equal; up to three tries),
# verified with RESTORE VERIFYONLY ... WITH CHECKSUM, recorded with its identity. Returns the record kept for the restore; writes checkpoint-<name>.json into the evidence.
# The differential base of the database (NULL until a non-COPY_ONLY full backup sets it); a COPY_ONLY backup must leave it where it was.
function Get-DifferentialBase([string]$Database) {
    $v = ("$(Invoke-DevSql "SET NOCOUNT ON; SELECT ISNULL(CAST(MAX(differential_base_lsn) AS varchar(40)), 'null') FROM sys.master_files WHERE database_id = DB_ID(N'$Database') AND type = 0" | Select-Object -First 1)").Trim()
    return $(if ($v -eq 'null') { $null } else { $v })
}

# R05 E10 online proof (owner condition 2026-12-13): the stage 9 checkpoint is taken while this run's API and client are serving. $Online says whether both were
# listening when the backup started and when it ended (the runner checks its own processes); the record keeps it with msdb's COPY_ONLY flag and the differential base.
function Invoke-ChainCheckpoint([string]$Name, [string]$Database, [string]$RunId, [string]$RunRoot, [string]$BackupDir, [string]$DataRoot, [string]$EvidenceDir, [scriptblock]$Online) {
    if ($Name -cnotmatch '^[a-z0-9-]{1,32}$') { throw "checkpoint name '$Name' is not allowed" }
    Assert-ChainDatabase $Database $RunId
    $bak = Assert-RunOwnedPath (Join-Path $BackupDir "checkpoint-$Name.bak") $RunRoot $DataRoot
    $content = $null; $tries = 0
    $onlineAtStart = [bool](& $Online); $diffBefore = Get-DifferentialBase $Database
    while ($null -eq $content -and $tries -lt 3) {
        $tries++
        $before = Get-ChainContentSnapshot $Database $RunId
        Invoke-DevSql "BACKUP DATABASE [$Database] TO DISK = N'$($bak.Replace("'", "''"))' WITH COPY_ONLY, INIT, CHECKSUM" | Out-Null
        $after = Get-ChainContentSnapshot $Database $RunId
        $a = Join-Path $EvidenceDir "checkpoint-$Name-try$tries-before.json"; $b = Join-Path $EvidenceDir "checkpoint-$Name-try$tries-after.json"
        Write-ChainJson $a $before; Write-ChainJson $b $after
        $verdict = & node (Join-Path $PSScriptRoot 'CheckpointRestore.mjs') --compare $a $b
        if ($LASTEXITCODE -eq 0) { $content = $after } else { Write-Host "Checkpoint ${Name}: the database changed during try $tries ($($verdict -join ' | ')); taking it again" }
    }
    if ($null -eq $content) { throw "the database did not stay quiet during any of $tries checkpoint tries; no checkpoint recorded" }
    $onlineAtEnd = [bool](& $Online); $diffAfter = Get-DifferentialBase $Database
    Invoke-DevSql "RESTORE VERIFYONLY FROM DISK = N'$($bak.Replace("'", "''"))' WITH CHECKSUM" | Out-Null
    $facts = Get-BackupFileFacts $bak
    if (-not $facts.header.isCopyOnly) { throw 'the checkpoint backup is not COPY_ONLY' }
    $msdbCopyOnly = ("$(Invoke-DevSql "SET NOCOUNT ON; SELECT CAST(is_copy_only AS varchar(1)) FROM msdb.dbo.backupset WHERE database_name = N'$Database' AND backup_set_uuid = '$($facts.header.backupSetGuid)'" | Select-Object -First 1)").Trim() -eq '1'
    $onlineFacts = [ordered]@{ apiAndClientServingAtStart = $onlineAtStart; apiAndClientServingAtEnd = $onlineAtEnd; msdbCopyOnly = $msdbCopyOnly; differentialBaseBefore = $diffBefore; differentialBaseAfter = $diffAfter
        differentialBaseUnchanged = ($diffBefore -eq $diffAfter); liveContentUnchanged = $true }
    $record = [ordered]@{
        name = $Name; database = $Database; runRoot = $RunRoot; backupPath = $bak; backupSetGuid = $facts.header.backupSetGuid; sha256 = $facts.sha256
        bytes = (Get-Item -LiteralPath $bak).Length; takenAt = (Get-Date).ToString('o'); tries = $tries; verified = $true; online = $onlineFacts; content = $content
    }
    Write-ChainJson (Join-Path $EvidenceDir "checkpoint-$Name.json") $record
    return $record
}

# restore.request: the one requested restore. Refused unless the checkpoint exists, the request names its backup set, no restore was made before, and this run's API is stopped;
# then the identity check, VERIFYONLY again, the pre-restore content saved, RESTORE ... WITH REPLACE, CHECKSUM, and the restored content compared with the checkpoint's.
# Returns { ok, detail, problems, options, restoreCount }. Writes pre-restore-content.json, post-restore-content.json and restore-record.json into the evidence.
function Invoke-ChainRestore($Checkpoint, $Request, [bool]$ApiStopped, [string]$Database, [string]$RunId, [string]$RunRoot, [string]$DataRoot, [string]$EvidenceDir) {
    if ($null -eq $Checkpoint) { throw 'no checkpoint was taken in this run: nothing may be restored' }
    if ($Request.checkpoint -cne $Checkpoint.name) { throw "the request names checkpoint '$($Request.checkpoint)'; this run took '$($Checkpoint.name)'" }
    if ("$($Request.backupSetGuid)".ToLowerInvariant() -ne "$($Checkpoint.backupSetGuid)".ToLowerInvariant()) { throw 'the request names another backup set than the recorded checkpoint' }
    if (-not $ApiStopped) { throw "this run's API is still running: stop it before a restore" }
    Assert-ChainDatabase $Database $RunId
    $bak = Assert-RunOwnedPath $Checkpoint.backupPath $RunRoot $DataRoot
    $live = @(Invoke-DevSql "SET NOCOUNT ON; SELECT physical_name FROM sys.master_files WHERE database_id = DB_ID(N'$Database')" | ForEach-Object { "$_".Trim() } | Where-Object { $_ })
    foreach ($f in $live) { [void](Assert-RunOwnedPath $f $RunRoot $DataRoot) }
    $facts = Get-BackupFileFacts $bak
    $expected = [ordered]@{ database = $Checkpoint.database; runRoot = $RunRoot; backupPath = $Checkpoint.backupPath; backupSetGuid = $Checkpoint.backupSetGuid; sha256 = $Checkpoint.sha256 }
    $observed = [ordered]@{ database = $Database; backupPath = $bak; sha256 = $facts.sha256; header = $facts.header; fileList = $facts.fileList; liveFiles = $live }
    $e = Join-Path $EvidenceDir 'restore-identity-expected.json'; $o = Join-Path $EvidenceDir 'restore-identity-observed.json'
    Write-ChainJson $e $expected; Write-ChainJson $o $observed
    $identity = & node (Join-Path $PSScriptRoot 'CheckpointRestore.mjs') --identity $e $o
    if ($LASTEXITCODE -ne 0) { throw "the checkpoint failed its identity check, nothing restored: $($identity -join ' | ')" }
    Invoke-DevSql "RESTORE VERIFYONLY FROM DISK = N'$($bak.Replace("'", "''"))' WITH CHECKSUM" | Out-Null
    $pre = Get-ChainContentSnapshot $Database $RunId
    Write-ChainJson (Join-Path $EvidenceDir 'pre-restore-content.json') $pre
    $started = Get-Date
    try {
        Invoke-DevSql "ALTER DATABASE [$Database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE [$Database] FROM DISK = N'$($bak.Replace("'", "''"))' WITH REPLACE, CHECKSUM, RECOVERY; ALTER DATABASE [$Database] SET MULTI_USER;" | Out-Null
    }
    catch {
        try { Invoke-DevSql "IF DB_ID(N'$Database') IS NOT NULL ALTER DATABASE [$Database] SET MULTI_USER;" | Out-Null } catch { Write-Warning "Could not return $Database to MULTI_USER after the failed restore: $_" }
        throw "the restore failed: $_"
    }
    $post = Get-ChainContentSnapshot $Database $RunId
    $cp = Join-Path $EvidenceDir "checkpoint-$($Checkpoint.name)-content.json"; $pp = Join-Path $EvidenceDir 'post-restore-content.json'
    Write-ChainJson $cp $Checkpoint.content; Write-ChainJson $pp $post
    $compare = @(& node (Join-Path $PSScriptRoot 'CheckpointRestore.mjs') --compare $cp $pp --options)
    $equal = ($LASTEXITCODE -eq 0)
    $restores = [int]("$(Invoke-DevSql "SET NOCOUNT ON; SELECT COUNT(*) FROM msdb.dbo.restorehistory WHERE destination_database_name = N'$Database'" | Select-Object -First 1)".Trim())
    $problems = @($compare | Where-Object { $_ -like 'VIOLATION *' } | ForEach-Object { $_.Substring(10) })
    $result = [ordered]@{
        ok = $equal; checkpoint = $Checkpoint.name; backupSetGuid = $Checkpoint.backupSetGuid; database = $Database; identity = ($identity -join ' | ')
        startedAt = $started.ToString('o'); finishedAt = (Get-Date).ToString('o'); tablesCompared = $post.tables.Count; problems = $problems; options = $post.options; restoreCount = $restores
        detail = $(if ($equal) { "restored checkpoint $($Checkpoint.name) of $Database; $($compare -join ' | '); restorehistory count $restores" } else { "restored, but the content differs from the checkpoint: $($problems -join '; ')" })
    }
    Write-ChainJson (Join-Path $EvidenceDir 'restore-record.json') $result
    return $result
}
