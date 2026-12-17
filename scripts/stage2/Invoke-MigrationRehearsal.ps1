<#
.SYNOPSIS
  ALV-N028 S2-G (contract R02 3.11, F-2, owner decision D3 Option A): the populated upgrade and rollback rehearsal on run-owned databases.
.DESCRIPTION
  Every database this script touches is named AlveraRehearsal_<8 hex>[_fresh|_rb], created by this run, on the pinned test instance; it refuses an existing name,
  never connects to another database (each connection string is built here from the validated name) and drops only the databases it created. It never touches
  Dev-Data, AlveraDev or production. All output goes under -Out, which must not exist.
  Steps (expectations: docs/design/evidence/ALV-N028/stage1/expectations/G-rehearsal.json):
    0. Preconditions: the baseline migrations are byte-identical to the migration baseline commit; the migration list has the expected count and head.
    1. Create the database; migrate it with the candidate's migrator to the baseline; check the history.
    2. Phases: at each phase's milestone run its populate script (rehearsal/phase-*.sql), then take the field snapshot.
    3. Upgrade to head; every later migration applies once, in order; history = all migrations.
    4. Verify: the field snapshot is unchanged; every postcondition holds (rehearsal/postconditions.sql); the schema equals a fresh head database
       (rehearsal/schema-dump.sql on both).
    5. The application starts against the upgraded database in normal mode (chain host, real clock, no test support): setup status Normal, health 200.
    6. Rollback rehearsal on a COPY_ONLY backup restored as _rb (backup identity recorded):
       a. the three preflight migrations down and up again (no guard): their postconditions down, then schema = fresh head and snapshot unchanged;
       b. one record of real later use (rehearsal/head-use.sql), then a rollback to the baseline: it must stop at the guard the expectations name (error number
          and migration), leaving that migration applied and the data unchanged;
       c. reapply to head: schema = fresh head again, snapshot unchanged, the later-use record kept.
    7. Drop the databases this run created.
  -Scope Populate stops after step 2 (the harness proof of the baseline path). Prints "REHEARSAL PASS" or "REHEARSAL FAIL: <reason>"; exit 0 or 1.
.EXAMPLE
  & ([WildcardPattern]::Escape("$repo\scripts\stage2\Invoke-MigrationRehearsal.ps1")) -Out C:\.alvera-data\Test-Data\Temp\alv-n028-stage2\<run>\out\G
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+$')][string]$Out,
    [string]$Expectations = 'docs/design/evidence/ALV-N028/stage1/expectations/G-rehearsal.json',
    [ValidateSet('Populate', 'Full')][string]$Scope = 'Full',
    # Development only, with -Scope Populate: a read-only SQL file run at the last phase's milestone, its output kept in dumps\probe.txt (to derive postconditions).
    [string]$ProbeSql
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
. ([WildcardPattern]::Escape("$repo\scripts\DevEnvironment.ps1"))
# Repo-relative normally; an absolute path is for negative controls (a changed copy kept outside the repo).
$expPath = $(if ([IO.Path]::IsPathRooted($Expectations)) { $Expectations } else { Join-Path $repo $Expectations })
$exp = Get-Content -LiteralPath $expPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($SqlServer -ne $exp.sqlInstance) { throw "The SQL instance is $SqlServer, not the pinned $($exp.sqlInstance)." }
if (Test-Path -LiteralPath $Out) { throw "The output folder $Out already exists." }
$testData = Join-Path $DataRoot 'Test-Data'
$dbDir = Join-Path $testData 'Database'
foreach ($d in $Out, "$Out\logs", "$Out\dumps", "$Out\app") { [void](New-Item -ItemType Directory -Path $d) }
$rehearsal = Join-Path $repo 'scripts\stage2\rehearsal'
$apiProject = Join-Path $repo 'src\Alveara.Api'
$checks = Join-Path $repo 'scripts\stage2\rehearsalChecks.mjs'
$id = [Guid]::NewGuid().ToString('N').Substring(0, 8)
$names = @{ main = "AlveraRehearsal_$id"; fresh = "AlveraRehearsal_${id}_fresh"; rb = "AlveraRehearsal_${id}_rb" }
$created = New-Object System.Collections.Generic.List[string]
$utf8 = New-Object Text.UTF8Encoding($false)
$record = [ordered]@{ schema = 'alv-n028-rehearsal/1'; run = $id; databases = $names; scope = $Scope; startedUtc = (Get-Date).ToUniversalTime().ToString('o'); steps = @() }
$api = $null

function Write-Step([string]$name, [string]$outcome, [string]$detail, [datetime]$started) {
    $s = [ordered]@{ step = $name; outcome = $outcome; detail = $detail; seconds = [math]::Round(((Get-Date) - $started).TotalSeconds, 1) }
    $script:record.steps += $s
    Write-Host ("[{0}] STEP {1}: {2} ({3} s) {4}" -f (Get-Date -Format 'HH:mm:ss'), $name, $outcome, $s.seconds, $detail)
}
function Assert-RehearsalName([string]$db) {
    if ($db -notmatch '^AlveraRehearsal_[0-9a-f]{8}(_fresh|_rb)?$') { throw "Refused: '$db' is not a rehearsal database name." }
}
function Get-Connection([string]$db) { Assert-RehearsalName $db; "Server=$SqlServer;Database=$db;Trusted_Connection=True;TrustServerCertificate=True" }
function Test-DatabaseExists([string]$db) { Assert-RehearsalName $db; [bool](Invoke-DevSql "SET NOCOUNT ON; SELECT name FROM sys.databases WHERE name = N'$db'") }
function New-RehearsalDatabase([string]$db) {
    Assert-RehearsalName $db
    if (Test-DatabaseExists $db) { throw "Refused: the database $db already exists; a rehearsal creates its own." }
    $mdf = (Join-Path $dbDir "$db.mdf").Replace("'", "''"); $ldf = (Join-Path $dbDir "${db}_log.ldf").Replace("'", "''")
    Invoke-DevSql "CREATE DATABASE [$db] ON (NAME = N'${db}_data', FILENAME = N'$mdf') LOG ON (NAME = N'${db}_log', FILENAME = N'$ldf'); ALTER DATABASE [$db] SET READ_COMMITTED_SNAPSHOT ON; ALTER DATABASE [$db] SET ALLOW_SNAPSHOT_ISOLATION ON;" | Out-Null
    $script:created.Add($db)
}
function Remove-RehearsalDatabase([string]$db) {
    Assert-RehearsalName $db
    if (-not $script:created.Contains($db)) { throw "Refused: $db was not created by this run." }
    if (Test-DatabaseExists $db) { Invoke-DevSql "ALTER DATABASE [$db] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$db];" | Out-Null }
}
# A child process with its output in a log file and an explicit timeout; returns the exit code (-1 after a timeout, the process tree stopped).
function Invoke-Logged([string]$file, [string]$arguments, [string]$cwd, [int]$timeoutSeconds) {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'cmd.exe'; $psi.Arguments = '/d /s /c "' + $arguments + ' > "' + $file + '" 2>&1"'; $psi.WorkingDirectory = $cwd; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    if (-not $p.WaitForExit($timeoutSeconds * 1000)) { & taskkill.exe /T /F /PID $p.Id | Out-Null; [void]$p.WaitForExit(30000); return -1 }
    return $p.ExitCode
}
function Invoke-Ef([string]$db, [string]$target, [string]$logName) {
    $log = Join-Path $Out "logs\$logName.log"
    $code = Invoke-Logged $log ('dotnet ef database update ' + $target + ' --no-build --verbose --connection "' + (Get-Connection $db) + '"') $apiProject 600
    return @{ code = $code; log = $log; text = (Get-Content -LiteralPath $log -Raw) }
}
function Invoke-SqlFile([string]$db, [string]$file, [string]$outName) {
    Assert-RehearsalName $db
    $o = Join-Path $Out "dumps\$outName"
    $code = Invoke-Logged $o ('sqlcmd -S ' + $SqlServer + ' -d ' + $db + ' -E -b -I -y 0 -s "|" -i "' + $file + '"') $repo 300
    if ($code -ne 0) { throw "SQL script $(Split-Path -Leaf $file) failed on $db (exit $code); see $o" }
    return $o
}
function Invoke-Check([string[]]$checkArgs, [string]$what) {
    $ErrorActionPreference = 'Continue'
    $outText = & node $checks @checkArgs 2>&1
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    $outText | ForEach-Object { Write-Host "    $_" }
    if ($code -ne 0) { throw "$what failed: $(($outText | Select-Object -Last 1))" }
    return ($outText | Select-Object -Last 1)
}
function Save-History([string]$db, [string]$name) {
    $f = Join-Path $Out "dumps\$name"
    $q = "SET NOCOUNT ON; SELECT MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId"
    $code = Invoke-Logged $f ('sqlcmd -S ' + $SqlServer + ' -d ' + $db + ' -E -b -h -1 -W -Q "' + $q + '"') $repo 60
    if ($code -ne 0) { throw "Could not read the migration history of $db." }
    return $f
}
function Write-Ids([string[]]$ids, [string]$name) { $f = Join-Path $Out "dumps\$name"; [IO.File]::WriteAllText($f, ($ids -join "`n") + "`n", $utf8); return $f }

$failure = $null
try {
    # 0. Preconditions
    $t = Get-Date
    $all = @(Get-ChildItem -LiteralPath (Join-Path $apiProject 'Migrations') -Filter '2*.cs' | Where-Object { $_.Name -notlike '*.Designer.cs' } | ForEach-Object { $_.BaseName } | Sort-Object)
    if ($all.Count -ne $exp.headCount -or $all[-1] -ne $exp.head) { throw "The migration list has $($all.Count) migrations ending $($all[-1]), expected $($exp.headCount) ending $($exp.head)." }
    $baseAt = [array]::IndexOf($all, $exp.baseline)
    if ($baseAt + 1 -ne $exp.baselineCount) { throw "The baseline $($exp.baseline) is migration $($baseAt + 1), expected $($exp.baselineCount)." }
    $baseFiles = @($all[0..$baseAt] | ForEach-Object { "src/Alveara.Api/Migrations/$_.cs"; "src/Alveara.Api/Migrations/$_.Designer.cs" })
    $ErrorActionPreference = 'Continue'
    & git -C $repo diff --quiet $exp.baselineCommit HEAD -- @baseFiles
    $diffCode = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($diffCode -ne 0) { throw "The baseline migrations differ from $($exp.baselineCommit) (git diff exit $diffCode)." }
    $allFile = Write-Ids $all 'expected-head-history.txt'
    Write-Step 'preconditions' 'PASS' "$($all.Count) migrations, baseline $($exp.baseline) is number $($baseAt + 1) and unchanged since $($exp.baselineCommit); databases $($names.main), $($names.fresh), $($names.rb)" $t

    # 1. Baseline
    $t = Get-Date
    New-RehearsalDatabase $names.main
    $r = Invoke-Ef $names.main $exp.baseline 'ef-01-baseline'
    if ($r.code -ne 0) { throw "Migrating to the baseline failed (exit $($r.code)); see $($r.log)" }
    $null = Invoke-Check @('history', (Save-History $names.main 'history-baseline.txt'), (Write-Ids $all[0..$baseAt] 'expected-baseline-history.txt')) 'baseline history'
    Write-Step 'baseline' 'PASS' "migrated to $($exp.baseline)" $t

    # 2. Phases
    $lastSnapshot = $null
    foreach ($phase in $exp.phases) {
        $t = Get-Date
        if ($phase.at -ne $exp.baseline) {
            $r = Invoke-Ef $names.main $phase.at "ef-02-$($phase.name)"
            if ($r.code -ne 0) { throw "Migrating to the phase $($phase.name) milestone $($phase.at) failed (exit $($r.code)); see $($r.log)" }
        }
        $at = [array]::IndexOf($all, $phase.at)
        $null = Invoke-Check @('history', (Save-History $names.main "history-$($phase.name).txt"), (Write-Ids $all[0..$at] "expected-$($phase.name)-history.txt")) "phase $($phase.name) history"
        $null = Invoke-SqlFile $names.main (Join-Path $rehearsal $phase.script) "populate-$($phase.name).txt"
        $snap = Invoke-SqlFile $names.main (Join-Path $rehearsal 'snapshot.sql') "snapshot-$($phase.name).txt"
        if ($lastSnapshot) { $null = Invoke-Check (@('snapshot', $lastSnapshot, $snap) + @($phase.changes | ForEach-Object { '--allow'; $_ })) "phase $($phase.name) keeps the earlier rows" }
        $lastSnapshot = $snap
        Write-Step "populate $($phase.name)" 'PASS' "at $($phase.at): $($phase.script)" $t
    }
    if ($Scope -eq 'Populate') {
        if ($ProbeSql) { $null = Invoke-SqlFile $names.main (Resolve-Path -LiteralPath $ProbeSql).ProviderPath 'probe.txt' }
        Write-Host 'Scope Populate: stopping after the populated phases (harness proof).'
    }
    elseif ($ProbeSql) { throw '-ProbeSql is only for -Scope Populate.' }
    else {
        # 3. Upgrade to head
        $t = Get-Date
        $r = Invoke-Ef $names.main '' 'ef-03-upgrade'
        if ($r.code -ne 0) { throw "The upgrade to head failed (exit $($r.code)); see $($r.log)" }
        $lastAt = [array]::IndexOf($all, $exp.phases[-1].at)
        # The EF tool prints no per-migration lines here (its logging is filtered), so what was applied is proven from the history table: before the upgrade it held
        # exactly the migrations up to the last phase (checked above), after it holds exactly all of them, each once (the table's key), so the upgrade applied the rest.
        $null = Invoke-Check @('history', (Save-History $names.main 'history-head.txt'), $allFile) 'head history'
        $applied = @($all[($lastAt + 1)..($all.Count - 1)])
        Write-Step 'upgrade' 'PASS' "$($applied.Count) migrations applied once each, in order, from $($applied[0]) to $($applied[-1])" $t

        # 4. Verify the upgraded database
        $t = Get-Date
        $snapU = Invoke-SqlFile $names.main (Join-Path $rehearsal 'snapshot.sql') 'snapshot-upgraded.txt'
        $null = Invoke-Check @('snapshot', $lastSnapshot, $snapU) 'snapshot after the upgrade'
        $inv = Invoke-SqlFile $names.main (Join-Path $rehearsal 'postconditions.sql') 'postconditions-upgraded.txt'
        $null = Invoke-Check @('invariants', $inv, '--min', "$($exp.minimumPostconditions)") 'postconditions after the upgrade'
        New-RehearsalDatabase $names.fresh
        $r = Invoke-Ef $names.fresh '' 'ef-04-fresh-head'
        if ($r.code -ne 0) { throw "Building the fresh head database failed (exit $($r.code)); see $($r.log)" }
        $schemaFresh = Invoke-SqlFile $names.fresh (Join-Path $rehearsal 'schema-dump.sql') 'schema-fresh.txt'
        $schemaU = Invoke-SqlFile $names.main (Join-Path $rehearsal 'schema-dump.sql') 'schema-upgraded.txt'
        $null = Invoke-Check @('schema', $schemaU, $schemaFresh) 'schema of the upgraded database against a fresh head database'
        Write-Step 'verify upgraded' 'PASS' 'snapshot unchanged, postconditions hold, schema = fresh head' $t

        # 5. The application starts against the upgraded database
        $t = Get-Date
        $dll = Join-Path $repo 'src\Alveara.Api.ChainHost\bin\Debug\net10.0\Alveara.Api.ChainHost.dll'
        if (Test-PortInUse 5072) { throw 'Port 5072 is in use; the application check needs it.' }
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = 'dotnet'; $psi.Arguments = '"' + $dll + '"'; $psi.WorkingDirectory = Split-Path -Parent $dll; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
        $psi.RedirectStandardOutput = $false
        foreach ($n in 'TestSupport__Enabled', 'CHAIN_CONTROL_TOKEN', 'CHAIN_RUN_ID', 'CHAIN_CLOCK_LOG', 'CHAIN_CLOCK_UTC', 'ASPNETCORE_URLS') { $psi.EnvironmentVariables.Remove($n) }
        $psi.EnvironmentVariables['ASPNETCORE_ENVIRONMENT'] = 'Test'
        $psi.EnvironmentVariables['CHAIN_URL'] = 'http://127.0.0.1:5072'
        $psi.EnvironmentVariables['CHAIN_CLOCK_MODE'] = 'real'
        $psi.EnvironmentVariables['ConnectionStrings__Alveara'] = Get-Connection $names.main
        foreach ($k in 'storage', 'keys', 'backup') { [void](New-Item -ItemType Directory -Path "$Out\app\$k") }
        $psi.EnvironmentVariables['StorageRoot'] = "$Out\app\storage"
        $psi.EnvironmentVariables['DataProtectionKeysPath'] = "$Out\app\keys"
        $psi.EnvironmentVariables['Backup__Root'] = "$Out\app\backup"
        $psi.EnvironmentVariables['Pdf__EngineDirectory'] = Join-Path $testData 'PdfEngine'
        $psi.EnvironmentVariables['Pdf__FontDirectory'] = Join-Path $testData 'PdfEngine\fonts'
        $api = [System.Diagnostics.Process]::Start($psi)
        $status = $null
        for ($i = 0; $i -lt 45 -and -not $status; $i++) {
            if ($api.HasExited) { throw "The application exited at start-up (exit $($api.ExitCode))." }
            try { $status = (Invoke-WebRequest 'http://127.0.0.1:5072/api/setup/status' -UseBasicParsing -TimeoutSec 3).Content } catch { Start-Sleep -Seconds 2 }
        }
        if (-not $status) { throw 'The application did not answer the setup status route in time.' }
        $mode = ($status | ConvertFrom-Json).mode
        $health = (Invoke-WebRequest 'http://127.0.0.1:5072/api/health' -UseBasicParsing -TimeoutSec 5).StatusCode
        [IO.File]::WriteAllText("$Out\dumps\app-status.json", $status + "`n", $utf8)
        if ($mode -ne 'Normal' -or $health -ne 200) { throw "The application reports mode '$mode' and health $health on the upgraded database (expected Normal and 200)." }
        & taskkill.exe /T /F /PID $api.Id | Out-Null; [void]$api.WaitForExit(30000); $api = $null
        Write-Step 'application start' 'PASS' "setup status mode Normal, health 200 on the upgraded database" $t

        # 6. Rollback rehearsal on a restored copy
        $t = Get-Date
        $bak = Join-Path $Out 'upgraded-copy-only.bak'
        Invoke-DevSql "BACKUP DATABASE [$($names.main)] TO DISK = N'$($bak.Replace("'", "''"))' WITH COPY_ONLY, CHECKSUM, INIT, NAME = N'ALV-N028 rehearsal $id'" | Out-Null
        Invoke-DevSql "RESTORE VERIFYONLY FROM DISK = N'$($bak.Replace("'", "''"))' WITH CHECKSUM" | Out-Null
        $header = @(Invoke-DevSql "SET NOCOUNT ON; DECLARE @h TABLE (BackupName nvarchar(128), BackupDescription nvarchar(255), BackupType smallint, ExpirationDate datetime, Compressed bit, Position smallint, DeviceType tinyint, UserName nvarchar(128), ServerName nvarchar(128), DatabaseName nvarchar(128), DatabaseVersion int, DatabaseCreationDate datetime, BackupSize numeric(20,0), FirstLSN numeric(25,0), LastLSN numeric(25,0), CheckpointLSN numeric(25,0), DatabaseBackupLSN numeric(25,0), BackupStartDate datetime, BackupFinishDate datetime, SortOrder smallint, CodePage smallint, UnicodeLocaleId int, UnicodeComparisonStyle int, CompatibilityLevel tinyint, SoftwareVendorId int, SoftwareVersionMajor int, SoftwareVersionMinor int, SoftwareVersionBuild int, MachineName nvarchar(128), Flags int, BindingID uniqueidentifier, RecoveryForkID uniqueidentifier, Collation nvarchar(128), FamilyGUID uniqueidentifier, HasBulkLoggedData bit, IsSnapshot bit, IsReadOnly bit, IsSingleUser bit, HasBackupChecksums bit, IsDamaged bit, BeginsLogChain bit, HasIncompleteMetaData bit, IsForceOffline bit, IsCopyOnly bit, FirstRecoveryForkID uniqueidentifier, ForkPointLSN numeric(25,0), RecoveryModel nvarchar(60), DifferentialBaseLSN numeric(25,0), DifferentialBaseGUID uniqueidentifier, BackupTypeDescription nvarchar(60), BackupSetGUID uniqueidentifier, CompressedBackupSize bigint, Containment tinyint, KeyAlgorithm nvarchar(32), EncryptorThumbprint varbinary(20), EncryptorType nvarchar(32), LastValidRestoreTime datetime, TimeZone nvarchar(32), CompressionAlgorithm nvarchar(32)); INSERT INTO @h EXEC ('RESTORE HEADERONLY FROM DISK = N''$($bak.Replace("'", "''''"))'''); SELECT CONCAT(DatabaseName, '|', CAST(BackupSetGUID AS nvarchar(40)), '|', IsCopyOnly, '|', HasBackupChecksums) FROM @h")
        $hp = ("$($header[0])".Trim()) -split '\|'
        if ($hp.Count -ne 4 -or $hp[0] -ne $names.main -or $hp[2] -ne '1' -or $hp[3] -ne '1') { throw "The backup header is not a checksummed COPY_ONLY backup of $($names.main): $($header -join ' ')" }
        $record.backup = [ordered]@{ file = $bak; sha256 = (Get-FileHash -LiteralPath $bak -Algorithm SHA256).Hash.ToLowerInvariant(); backupSetGuid = $hp[1]; database = $hp[0]; copyOnly = $true; checksum = $true }
        Assert-RehearsalName $names.rb
        if (Test-DatabaseExists $names.rb) { throw "Refused: the database $($names.rb) already exists." }
        $files = @(Invoke-DevSql "SET NOCOUNT ON; DECLARE @f TABLE (LogicalName nvarchar(128), PhysicalName nvarchar(260), Type char(1), FileGroupName nvarchar(128), Size numeric(20,0), MaxSize numeric(20,0), FileId bigint, CreateLSN numeric(25,0), DropLSN numeric(25,0), UniqueId uniqueidentifier, ReadOnlyLSN numeric(25,0), ReadWriteLSN numeric(25,0), BackupSizeInBytes bigint, SourceBlockSize int, FileGroupId int, LogGroupGUID uniqueidentifier, DifferentialBaseLSN numeric(25,0), DifferentialBaseGUID uniqueidentifier, IsReadOnly bit, IsPresent bit, TDEThumbprint varbinary(32), SnapshotUrl nvarchar(360)); INSERT INTO @f EXEC ('RESTORE FILELISTONLY FROM DISK = N''$($bak.Replace("'", "''''"))'''); SELECT CONCAT(LogicalName, '|', Type) FROM @f")
        $moves = ($files | Where-Object { "$_".Trim() } | ForEach-Object {
            $p = "$_".Trim() -split '\|'
            $target = Join-Path $dbDir ("$($names.rb)" + $(if ($p[1] -eq 'L') { '_log.ldf' } else { '.mdf' }))
            "MOVE N'$($p[0])' TO N'$($target.Replace("'", "''"))'" }) -join ', '
        Invoke-DevSql "RESTORE DATABASE [$($names.rb)] FROM DISK = N'$($bak.Replace("'", "''"))' WITH $moves, CHECKSUM, RECOVERY" | Out-Null
        $created.Add($names.rb)
        $snapRb = Invoke-SqlFile $names.rb (Join-Path $rehearsal 'snapshot.sql') 'snapshot-restored.txt'
        $null = Invoke-Check @('snapshot', $snapU, $snapRb) 'snapshot of the restored copy'
        Write-Step 'backup and restore' 'PASS' "COPY_ONLY backup set $($hp[1]) restored as $($names.rb)" $t

        # 6a. Preflight migrations down and up
        $t = Get-Date
        $r = Invoke-Ef $names.rb $exp.roundTrip.target 'ef-06a-preflight-down'
        if ($r.code -ne 0) { throw "Rolling back the preflight migrations failed (exit $($r.code)); see $($r.log)" }
        $rtAt = [array]::IndexOf($all, $exp.roundTrip.target)
        $null = Invoke-Check @('history', (Save-History $names.rb 'history-preflight-down.txt'), (Write-Ids $all[0..$rtAt] 'expected-preflight-down-history.txt')) 'history after the preflight rollback'
        $invDown = Invoke-SqlFile $names.rb (Join-Path $rehearsal 'postconditions-preflight-down.sql') 'postconditions-preflight-down.txt'
        $null = Invoke-Check @('invariants', $invDown, '--min', '3') 'postconditions after the preflight rollback'
        $null = Invoke-Check @('snapshot', $snapU, (Invoke-SqlFile $names.rb (Join-Path $rehearsal 'snapshot.sql') 'snapshot-preflight-down.txt')) 'snapshot after the preflight rollback'
        $r = Invoke-Ef $names.rb '' 'ef-06a-preflight-up'
        if ($r.code -ne 0) { throw "Reapplying the preflight migrations failed (exit $($r.code)); see $($r.log)" }
        $null = Invoke-Check @('schema', (Invoke-SqlFile $names.rb (Join-Path $rehearsal 'schema-dump.sql') 'schema-preflight-up.txt'), $schemaFresh) 'schema after the preflight round trip'
        $null = Invoke-Check @('snapshot', $snapU, (Invoke-SqlFile $names.rb (Join-Path $rehearsal 'snapshot.sql') 'snapshot-preflight-up.txt')) 'snapshot after the preflight round trip'
        Write-Step 'preflight round trip' 'PASS' "down to $($exp.roundTrip.target) and up again" $t

        # 6b. Later use, then the guarded rollback
        $t = Get-Date
        $null = Invoke-SqlFile $names.rb (Join-Path $rehearsal $exp.guardedRollback.useScript) 'head-use.txt'
        $r = Invoke-Ef $names.rb $exp.baseline 'ef-06b-rollback-to-baseline'
        $null = Invoke-Check @('refusal', $r.log, "$($r.code)", "$($exp.guardedRollback.errorNumber)") 'the guarded rollback'
        $stopAt = [array]::IndexOf($all, $exp.guardedRollback.migration)
        $null = Invoke-Check @('history', (Save-History $names.rb 'history-refused.txt'), (Write-Ids $all[0..$stopAt] 'expected-refused-history.txt')) "history after the refusal (stops with $($exp.guardedRollback.migration) applied)"
        $null = Invoke-Check @('snapshot', $snapU, (Invoke-SqlFile $names.rb (Join-Path $rehearsal 'snapshot.sql') 'snapshot-refused.txt')) 'snapshot after the refused rollback'
        Write-Step 'guarded rollback' 'PASS' "refused with $($exp.guardedRollback.errorNumber) at $($exp.guardedRollback.migration); every later migration rolled back first" $t

        # 6c. Reapply
        $t = Get-Date
        $r = Invoke-Ef $names.rb '' 'ef-06c-reapply'
        if ($r.code -ne 0) { throw "Reapplying to head after the refused rollback failed (exit $($r.code)); see $($r.log)" }
        $null = Invoke-Check @('history', (Save-History $names.rb 'history-reapplied.txt'), $allFile) 'history after reapplying'
        $null = Invoke-Check @('schema', (Invoke-SqlFile $names.rb (Join-Path $rehearsal 'schema-dump.sql') 'schema-reapplied.txt'), $schemaFresh) 'schema after reapplying'
        $null = Invoke-Check @('snapshot', $snapU, (Invoke-SqlFile $names.rb (Join-Path $rehearsal 'snapshot.sql') 'snapshot-reapplied.txt')) 'snapshot after reapplying'
        $inv2 = Invoke-SqlFile $names.rb (Join-Path $rehearsal 'postconditions-reapplied.sql') 'postconditions-reapplied.txt'
        $null = Invoke-Check @('invariants', $inv2, '--min', '1') 'the later-use record kept'
        Write-Step 'reapply' 'PASS' 'head again: schema = fresh head, snapshot unchanged, the later-use record kept' $t
    }
}
catch { $failure = "$_" }
finally {
    if ($api -and -not $api.HasExited) { & taskkill.exe /T /F /PID $api.Id | Out-Null }
    # The application check's Data Protection key ring is secret material of no later use: removed, so the window's secret scan (S-8) sees none.
    if ($api) { [void]$api.WaitForExit(30000) }
    if (Test-Path -LiteralPath "$Out\app\keys") {
        try { Remove-Item -LiteralPath "$Out\app\keys" -Recurse -Force } catch { $failure = $(if ($failure) { $failure } else { "Removing the application key ring failed: $_" }) }
    }
    $t = Get-Date
    foreach ($db in @($created)) { try { Remove-RehearsalDatabase $db } catch { $failure = $(if ($failure) { $failure } else { "Cleanup failed for ${db}: $_" }) } }
    $left = @($created | Where-Object { Test-DatabaseExists $_ })
    Write-Step 'cleanup' $(if ($left.Count) { 'FAIL' } else { 'PASS' }) "dropped $($created -join ', ')$(if ($left.Count) { "; STILL PRESENT: $($left -join ', ')" })" $t
    if ($left.Count -and -not $failure) { $failure = "databases left behind: $($left -join ', ')" }
    $record.endedUtc = (Get-Date).ToUniversalTime().ToString('o')
    $record.result = $(if ($failure) { 'FAIL' } else { 'PASS' })
    $record.failure = $failure
    [IO.File]::WriteAllText("$Out\rehearsal.json", ($record | ConvertTo-Json -Depth 6) + "`n", $utf8)
}
if ($failure) { Write-Host "REHEARSAL FAIL: $failure"; exit 1 }
Write-Host "REHEARSAL PASS ($Scope)"
exit 0
