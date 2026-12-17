<#
.SYNOPSIS
  Runs the accumulated chain (every chain\stage-*.spec.ts, in order: stages 0, 1, 3 and 4 today) on its own throw-away environment, writes the evidence, then removes everything it created.

.DESCRIPTION
  ALV-N019 (R05 PKG-01). One run owns: a database AlveraChain_<run id>, and a folder <root>\Test-Data\Chain\<run id> holding its database files, storage,
  key ring and backup. Steps:
    1. refuse if port 5072 or 5173 is busy, then create the database (explicit files inside the run folder) and apply every migration;
    2. start the chain host on it (ALV-N030: always the chain host - the unchanged production application, with the injected clock or, with -ClockMode real, its own;
       ASPNETCORE_ENVIRONMENT=Test, TestSupport__Enabled=true, CHAIN_URL=http://127.0.0.1:5072) and wait for health;
    3. run the chain's Playwright specs (stage 0: sign-up and bootstrap are gone, the fixture administrator signs in; stage 1: accounts and session; ALV-N021 A2 stages 3 and 4: scheduling and visit flow);
    4. take one COPY_ONLY checkpoint backup into the run folder and verify it (a safety net; the runner never resets anything automatically);
    5. ALWAYS, even on failure or interruption: stop the API, drop the database, delete the run folder;
    6. write <root>\Test-Data\Temp\chain-output\<run id>\evidence.json (kept) and exit with its code.
  Every database name and path goes through scripts\chain\ChainSafety.ps1 first. The runner never touches AlveraDev, Dev-Data, real backups or any path outside its run folder.
  ALV-N020 R02 (case 13.05): while Playwright runs, the runner watches <evidence>\api-control\ for a spec's request to stop or start ITS OWN API process (the one it
  started, by process id; never another process): 'stop.request' -> stop it, wait until port 5072 is free, write 'stopped.ack'; 'start.request' -> refuse if the port is
  busy, start the same host with the same settings (same database, key ring and storage, so sessions survive), wait for health, write 'started.ack'. Each action is
  recorded as a runner step (API-STOP, API-START). The chain spec reaches the folder through CHAIN_API_CONTROL.
  ALV-N021 A2 (owner decision 2026-11-15, case 3.09): the runner makes a random control token for this run and gives it to the chain host and the stages (CHAIN_CONTROL_TOKEN);
  only with it can a stage move the injected clock forward (POST /api/chain/clock/advance), and each advance is recorded in <evidence>\clock-advances.jsonl.
  ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): the same folder takes 'checkpoint.request' (one verified COPY_ONLY harness checkpoint per run, S09.0180) and
  'restore.request' (the ONE restore of that checkpoint, only while this run's API is stopped, after identity checks; S14.0030), answered in 'checkpoint.ack' / 'restore.ack'
  and recorded as runner steps CHECKPOINT and RESTORE (scripts\chain\ChainCheckpoint.ps1). A harness operation on the run's own database, never the product's restore and
  never an automatic recovery from a failure.
  Exit: 0 = every step PASS, 1 = any FAIL, SKIPPED_BLOCKED or blocking TRACKED_EXCEPTION, 2 = the runner could not complete its own setup.

.PARAMETER Stage
  A label recorded in the evidence (only 0 is accepted); every stage file runs whatever it says.

.PARAMETER SkipBuild
  Do not rebuild the API first (use when it was just built).

.PARAMETER OnlyStage
  ALV-N027 slice 6 (owner decision 2026-12-03): optional stage numbers to run alone, e.g. -OnlyStage 0. Each becomes a Playwright file filter
  (chain/stage-<nn>[a-z].spec.ts: zero-padded, with any substage files). Omitted (the default), the Playwright command is unchanged and every stage file runs. Recorded in the evidence as onlyStage.

.EXAMPLE
  .\scripts\Invoke-AccumulatedChain.ps1
#>
[CmdletBinding()]
param(
    [ValidateSet(0)][int]$Stage = 0,
    [switch]$SkipBuild,
    # injected (default): the chain host, which runs the unchanged production application with an injected test clock (PD-32). real: the production API itself with the real clock.
    [ValidateSet('injected', 'real')][string]$ClockMode = 'injected',
    # Self-test hooks (tests/stabilization/chain-runner-resilience.test.mjs). Normal runs use neither.
    [ValidatePattern('^[0-9a-f]{32}$')][string]$RunId,
    [ValidateSet('None', 'KillApiAfterStart')][string]$InjectFault = 'None',
    [ValidateRange(0, 99)][int[]]$OnlyStage = @(),
    # ALV-N028 preflight G7: the frozen exit run passes this, so any OPEN blocking tracked exception fails the run even when every step passed (Build-ChainEvidence --require-no-blocking).
    [switch]$RequireNoBlocking,
    # Self-test hook (tests/stabilization/chain-strict-register.test.mjs): print the evidence builder's arguments and exit before anything starts.
    [switch]$PrintBuilderArgs
)

$ErrorActionPreference = 'Stop'

# The evidence builder's arguments after the four file paths; -RequireNoBlocking reaches it here and nowhere else.
# ALV-N028 G9: the expected-step manifest is always checked; a strict (certification) run with -OnlyStage is refused before anything starts.
$chainManifest = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\docs\design\evidence\ALV-N028\g9\ALV-N028_G9_CHAIN_MANIFEST.json'))
# pinned at the start: a strict run refuses a manifest changed while it ran
$chainManifestSha = (& node (Join-Path $PSScriptRoot 'chain\ChainManifest.mjs') --sha $chainManifest) -join ''   # no Select-Object -First: it would stop node early
if ($LASTEXITCODE -ne 0 -or $chainManifestSha -notmatch '^[0-9a-f]{64}$') { [Console]::Error.WriteLine('ERROR cannot read the expected-step manifest'); exit 2 }
$builderSwitches = @('--manifest', $chainManifest, '--expect-manifest-sha', $chainManifestSha); if ($RequireNoBlocking) { $builderSwitches += '--require-no-blocking' }
if ($RequireNoBlocking -and $OnlyStage.Count -gt 0) { [Console]::Error.WriteLine('ERROR -RequireNoBlocking certifies a full run; -OnlyStage makes a PARTIAL run, which can never be certified.'); exit 2 }
if ($PrintBuilderArgs) { Write-Output ("BUILDER-ARGS " + ($builderSwitches -join ' ')); exit 0 }
Write-Host ("Evidence builder switches: " + ($builderSwitches -join ' '))   # ALV-N028 Stage 1 (F-3): the Stage 2 evaluator reads this line to confirm a strict (--require-no-blocking) run

. ([WildcardPattern]::Escape("$PSScriptRoot\DevEnvironment.ps1"))

# -OnlyStage: '' when no stage is named (the command is then exactly as before), otherwise one Playwright file filter per stage, e.g. ' stage-07[a-z]?\.spec\.ts'. ALV-N028 G9: zero-padded names, so file order equals stage order.
function Get-ChainStageFilter([int[]]$Stages) {
    if ($null -eq $Stages -or $Stages.Count -eq 0) { return '' }   # not "-not $Stages": @(0) is falsy in PowerShell
    return ($Stages | Sort-Object -Unique | ForEach-Object { " stage-{0:D2}[a-z]?\.spec\.ts" -f $_ }) -join ''
}
. ([WildcardPattern]::Escape("$PSScriptRoot\chain\ChainSafety.ps1"))
. ([WildcardPattern]::Escape("$PSScriptRoot\chain\ChainCheckpoint.ps1"))   # ALV-N028 G9 stage 14: the harness checkpoint and the one requested restore

$runId       = if ($RunId) { $RunId } else { New-ChainRunId }
$Database    = Get-ChainDatabaseName $runId
$runRoot     = Get-ChainRunRoot $DataRoot $runId
$evidenceDir = Assert-EvidencePath (Join-Path (Join-Path (Join-Path (Join-Path $DataRoot 'Test-Data') 'Temp') 'chain-output') $runId) $DataRoot $runId
$dbDir       = Join-Path $runRoot 'Database'
$storageDir  = Join-Path $runRoot 'Storage'
# ALV-N028 G9 stage 8: the API renders printed materials (prescriptions, statements) with the PDF engine provisioned in Test-Data (scripts/Install-PdfEngine.ps1), as the
# walkthrough runner and the API tests configure it; without it every PDF answers 503, so a missing engine stops the run here.
$pdfEngineDir = Join-Path (Join-Path $DataRoot 'Test-Data') 'PdfEngine'
if (-not (Test-Path -LiteralPath (Join-Path $pdfEngineDir 'typst.exe'))) { throw "The PDF engine is not provisioned in $pdfEngineDir; run scripts/Install-PdfEngine.ps1 for Test-Data first." }
$keysDir     = Join-Path $runRoot 'Keys'
$backupDir   = Join-Path $runRoot 'Backup'
$chainUrl    = 'http://127.0.0.1:5072'      # ALV-N030 (G7, G8): the chain host listens on loopback only; the Vite proxy targets the same address
$apiProject  = Join-Path $RepoRoot 'src\Alveara.Api'
$clientDir   = Join-Path $RepoRoot 'src\alveara-client'
$exitCode    = 2
$runnerSteps = New-Object System.Collections.ArrayList
$schemaVersion = 'unknown'
$clockModeSeen = 'unknown'      # what the running host reports, never what was asked for
$tokenBytes = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($tokenBytes)   # Windows PowerShell 5.1 (.NET Framework) has no static GetBytes(int)
$controlToken = [Convert]::ToBase64String($tokenBytes)   # ALV-N021 A2: per run, never stored; only this run's host and stages receive it

foreach ($port in 5072, 5173) {
    if (Test-PortInUse $port) { Write-Host "Port $port is already in use: stop the dev app first; a chain run needs both ports."; exit 2 }
}

# A run owns only what it creates. If the database or the run folder already exists it is somebody else's (or a leftover): refuse before creating anything, and never drop or delete it.
try { $existing = (Invoke-DevSql "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = N'$Database'" | Select-Object -First 1).Trim() }
catch { Write-Host "Cannot check whether $Database exists, so the run is refused: $_"; exit 2 }
if ($existing -ne '0') { Write-Host "Refusing: the database $Database already exists. A chain run only uses a database it created itself and never drops one it did not create."; exit 2 }
if (Test-Path -LiteralPath $runRoot) { Write-Host "Refusing: the run folder $runRoot already exists. A chain run only deletes a folder it created itself."; exit 2 }

foreach ($dir in $dbDir, $storageDir, $keysDir, $backupDir) { [void](Assert-RunOwnedPath $dir $runRoot $DataRoot); New-Item -ItemType Directory -Force -Path $dir | Out-Null }
New-Item -ItemType Directory -Force -Path $evidenceDir | Out-Null
$ownsRunFolder = $true
$created = $false

$sha = Get-ChainImplementationSha $RepoRoot

# G9 R01 (S00.0080, S-01 to S-08): the dev scripts' one-line refusals and the production/chain-host composition are proved by their node self-tests, run by the
# runner on this tree; the manifest requires this SCRIPTS step (with CREATE and CLEAN) in every run that selects stage 0. No port, database or browser is touched.
# G9 readiness R02 item 1: run 72 recorded SCRIPTS as PASS with "tests 0": absolute paths under the bracketed repository folder were read by node --test as glob
# patterns and matched nothing. The tests now run from the repository root with literal relative paths, and scripts\chain\ScriptsVerdict.mjs passes the step only
# when exactly $scriptsExpected tests ran and passed (zero tests, another count, a failure, a missing file or a missing summary is a FAIL).
$scriptsExpected = 9
$scriptTests = @('tests/stabilization/dev-script-refusals.test.mjs', 'tests/stabilization/production-composition.test.mjs')
# Windows PowerShell 5.1 turns a native program's stderr line into a terminating error under 'Stop' (found by chain-runner-resilience: a nested node --test
# warning killed the runner), so this one call runs under 'Continue'; NODE_TEST_CONTEXT is cleared so node runs the files even when the runner itself was
# started from a node test.
$savedEap = $ErrorActionPreference; $savedNodeTest = $env:NODE_TEST_CONTEXT
$scriptsFile = [System.IO.Path]::GetTempFileName()
$scriptsVerdict = $null
Push-Location -LiteralPath $RepoRoot
try {
    $ErrorActionPreference = 'Continue'
    Remove-Item Env:NODE_TEST_CONTEXT -ErrorAction SilentlyContinue
    $scriptsOut = & node --test @scriptTests 2>&1 | ForEach-Object { "$_" }
    $scriptsExit = $LASTEXITCODE
    [System.IO.File]::WriteAllLines($scriptsFile, [string[]]@($scriptsOut))
    $scriptsVerdict = (& node scripts/chain/ScriptsVerdict.mjs $scriptsFile $scriptsExit $scriptsExpected @scriptTests | Out-String | ConvertFrom-Json)
}
finally {
    Pop-Location
    $ErrorActionPreference = $savedEap
    if ($null -ne $savedNodeTest) { $env:NODE_TEST_CONTEXT = $savedNodeTest }
    Remove-Item -LiteralPath $scriptsFile -ErrorAction SilentlyContinue
}
$scriptsOk = ($null -ne $scriptsVerdict) -and [bool]$scriptsVerdict.passed
$scriptsCount = if ($null -ne $scriptsVerdict -and $null -ne $scriptsVerdict.counts) { [int]$scriptsVerdict.counts.tests } else { 0 }
$scriptsSummary = if ($null -eq $scriptsVerdict) { 'no verdict' } elseif ($null -eq $scriptsVerdict.counts) { "$($scriptsVerdict.reason)" } else {
    "$($scriptsVerdict.reason); tests $($scriptsVerdict.counts.tests); pass $($scriptsVerdict.counts.pass); fail $($scriptsVerdict.counts.fail); expected $scriptsExpected" }
[void]$runnerSteps.Add(@{ stepId = 'SCRIPTS'; title = 'SCRIPTS the dev start scripts refuse with one line and exit 1 (S-01, S-02, S-06) and the production host is unchanged by the chain host'; passed = $scriptsOk; detail = $scriptsSummary; tests = $scriptsCount; expectedTests = $scriptsExpected })

# One snapshot of the chain database for the E10 invariant (scripts\chain\E10Invariant.mjs decides): rows per table, the differential base (from sys.master_files; it stays NULL until a non-COPY_ONLY full backup sets it) and the restores recorded for it.
function Get-ChainSnapshot([string]$Db) {
    Assert-ChainDatabase $Db $runId
    $tables = [ordered]@{}
    foreach ($r in (Invoke-DevSql "SET NOCOUNT ON; SELECT t.name + '|' + CAST(SUM(p.rows) AS varchar(20)) FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1) GROUP BY t.name ORDER BY t.name" $Db)) {
        if ("$r".Trim() -match '^(.+)\|(\d+)$') { $tables[$Matches[1]] = [int64]$Matches[2] }
    }
    $lsn = (Invoke-DevSql "SET NOCOUNT ON; SELECT ISNULL(CAST(MAX(differential_base_lsn) AS varchar(40)), 'null') FROM sys.master_files WHERE database_id = DB_ID(N'$Db') AND type = 0" | Select-Object -First 1).Trim()
    $restores = [int]((Invoke-DevSql "SET NOCOUNT ON; SELECT COUNT(*) FROM msdb.dbo.restorehistory WHERE destination_database_name = N'$Db'" | Select-Object -First 1).Trim())
    return [ordered]@{ tables = $tables; differentialBaseLsn = $(if ($lsn -eq 'null') { $null } else { $lsn }); restoreCount = $restores }
}

$api = $null
try {
    Assert-ChainDatabase $Database $runId
    $mdf = (Assert-RunOwnedPath (Join-Path $dbDir "$Database.mdf") $runRoot $DataRoot).Replace("'", "''")
    $ldf = (Assert-RunOwnedPath (Join-Path $dbDir "${Database}_log.ldf") $runRoot $DataRoot).Replace("'", "''")
    Invoke-DevSql "CREATE DATABASE [$Database] ON (NAME = N'${Database}_data', FILENAME = N'$mdf') LOG ON (NAME = N'${Database}_log', FILENAME = N'$ldf'); ALTER DATABASE [$Database] SET READ_COMMITTED_SNAPSHOT ON; ALTER DATABASE [$Database] SET ALLOW_SNAPSHOT_ISOLATION ON;" | Out-Null
    $created = $true
    [void]$runnerSteps.Add(@{ stepId = 'CREATE'; title = 'CREATE the runner created its own database after refusing an existing one'; passed = $true; detail = "$Database (absent before the run, checked)" })
    Write-Host "Chain run ${runId}: database $Database created in $dbDir"

    $connection = "Server=$SqlServer;Database=$Database;Trusted_Connection=True;TrustServerCertificate=True"
    Push-Location -LiteralPath $apiProject
    try {
        $ErrorActionPreference = 'Continue'
        if (-not $SkipBuild) {
            & dotnet build (Join-Path $RepoRoot 'src\Alveara.Api.ChainHost\Alveara.Api.ChainHost.csproj') --nologo -v q   # ALV-N030: always the chain host (it builds the API and test support)
            if ($LASTEXITCODE -ne 0) { throw 'dotnet build failed.' }
        }
        & dotnet ef database update --no-build --connection $connection
        if ($LASTEXITCODE -ne 0) { throw 'dotnet ef database update failed.' }
    }
    finally { $ErrorActionPreference = 'Stop'; Pop-Location }

    $schemaVersion = (Invoke-DevSql "SET NOCOUNT ON; SELECT TOP 1 MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId DESC" $Database | Select-Object -First 1).Trim()
    # ALV-N030 (brief section 16): a never-set-up database would start the host in Setup mode (every other /api route 503). The chain is about a set-up
    # practice, so the database is marked as set up, as the walkthrough runner does by default.
    Invoke-DevSql "IF NOT EXISTS (SELECT 1 FROM [BootstrapStates]) INSERT INTO [BootstrapStates] ([Id], [ConsumedAtUtc], [ConsumedForUsername]) VALUES ('00000000-0000-0000-0000-00000000b007', SYSDATETIMEOFFSET(), N'chain-runner');" $Database | Out-Null

    $dll = Join-Path $RepoRoot 'src\Alveara.Api.ChainHost\bin\Debug\net10.0\Alveara.Api.ChainHost.dll'   # ALV-N030: both clock modes run on the chain host
    if (-not (Test-Path -LiteralPath $dll)) { throw "The built host was not found at $dll." }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'dotnet'
    $psi.Arguments = '"' + $dll + '"'
    $psi.WorkingDirectory = Split-Path -Parent $dll
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.EnvironmentVariables['ASPNETCORE_ENVIRONMENT'] = 'Test'                # ALV-N030: the test-support routes need exactly Test ...
    $psi.EnvironmentVariables['TestSupport__Enabled'] = 'true'                  # ... and an explicit opt-in ...
    $psi.EnvironmentVariables['CHAIN_URL'] = $chainUrl                          # ... and a loopback-only listener (the chain host refuses anything else)
    $psi.EnvironmentVariables.Remove('ASPNETCORE_URLS')
    $psi.EnvironmentVariables['CHAIN_CLOCK_MODE'] = $ClockMode                  # ALV-N030 (brief 17.3): stated explicitly; the chain host refuses to start without it
    # ALV-N021 A2 (owner decision 2026-11-15): this run's control token switches on the chain host's clock-advance route for this run only; each advance is appended to the evidence
    $psi.EnvironmentVariables['CHAIN_RUN_ID'] = $runId
    $psi.EnvironmentVariables['CHAIN_CONTROL_TOKEN'] = $controlToken
    $psi.EnvironmentVariables['CHAIN_CLOCK_LOG'] = (Join-Path $evidenceDir 'clock-advances.jsonl')
    $psi.EnvironmentVariables['ConnectionStrings__Alveara'] = $connection
    $psi.EnvironmentVariables['AuthAttemptRateLimit__PermitLimit'] = '500'
    $psi.EnvironmentVariables['StorageRoot'] = $storageDir
    $psi.EnvironmentVariables['DataProtectionKeysPath'] = $keysDir
    $psi.EnvironmentVariables['Backup__Root'] = $backupDir
    $psi.EnvironmentVariables['Pdf__EngineDirectory'] = $pdfEngineDir          # ALV-N028 G9 stage 8 (as Invoke-RealBackendWalkthrough.ps1)
    $psi.EnvironmentVariables['Pdf__FontDirectory'] = Join-Path $pdfEngineDir 'fonts'
    $api = [System.Diagnostics.Process]::Start($psi)
    $apiPids = New-Object System.Collections.ArrayList       # every API process this run started (ALV-N020 R02: the 13.05 restart starts a second one)
    [void]$apiPids.Add($api.Id)

    $healthy = $false
    for ($i = 0; $i -lt 40 -and -not $healthy; $i++) {
        if ($api.HasExited) { throw "The API exited at start-up (exit code $($api.ExitCode))." }
        try { $healthy = (Invoke-WebRequest "$chainUrl/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $healthy) { throw 'The API did not become healthy in time.' }
    Write-Host "Host healthy on $chainUrl; running stage $Stage ..."
    # The clock mode is measured from the running host: the chain host answers /api/chain/clock-mode with a JSON report in both modes (ALV-N030: real-clock runs use it too).
    # Only a JSON body with a 'mode' counts as the report; anything else is treated as no report.
    $report = $null
    try {
        $reply = Invoke-WebRequest "$chainUrl/api/chain/clock-mode" -UseBasicParsing -TimeoutSec 5
        if ("$($reply.Headers['Content-Type'])" -like 'application/json*') { $parsed = $reply.Content | ConvertFrom-Json; if ($parsed.PSObject.Properties.Name -contains 'mode') { $report = $parsed } }
    }
    catch { if (-not ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 404)) { throw "Could not read the clock mode from the host: $_" } }
    $clockModeSeen = if ($report) { $report.mode } else { 'real' }
    if ($clockModeSeen -ne $ClockMode) { throw "The host reports clock mode '$clockModeSeen' but '$ClockMode' was requested." }
    ConvertTo-Json -InputObject @{ requested = $ClockMode; reported = $clockModeSeen; report = $report } -Depth 4 | Set-Content -LiteralPath (Join-Path $evidenceDir 'clock-mode.json') -Encoding utf8
    Write-Host "Clock mode: $clockModeSeen"
    $env:CHAIN_CLOCK_MODE = $clockModeSeen
    $env:CHAIN_CONTROL_TOKEN = $controlToken   # the stages need it to move the injected clock (case 3.09)
    if ($InjectFault -eq 'KillApiAfterStart') {
        Stop-Process -Id $api.Id -Force
        [void]$api.WaitForExit(15000)
        Write-Host 'INJECTED FAULT: the API was killed right after start-up (self-test); the cleanup below must still remove everything this run created.'
    }

    $env:E2E_DB_NAME = $Database
    $env:ALVERA_SQL_SERVER = $SqlServer
    $env:CHAIN_OUT = $evidenceDir
    # ALV-N020 R02 (13.05): the owned-API control channel. Only this run's own API process is ever stopped or started; every action is a runner step.
    $controlDir = Assert-RunOwnedPath (Join-Path $evidenceDir 'api-control') $evidenceDir $DataRoot
    New-Item -ItemType Directory -Force -Path $controlDir | Out-Null
    $env:CHAIN_API_CONTROL = $controlDir
    # U-096 Option A (owner decision 2026-12-13; G9 qualifying run 1 failed on a dev-server module connection timeout): the client is built once from this
    # clean tree into the run's own folder and the chain is served that build (vite preview, same 127.0.0.1:5173 and /api proxy; playwright.chain.config.ts).
    # A failed build stops the run. Its identity (commit, Vite version, SHA-256 of every file) is recorded in client-build.json.
    $clientDist = Join-Path $runRoot 'client-dist'
    Push-Location -LiteralPath $clientDir
    try {
        $ErrorActionPreference = 'Continue'
        $buildOut = & cmd.exe /c "npx vite build --outDir `"$clientDist`" --emptyOutDir 2>&1"
        $buildExit = $LASTEXITCODE
        $viteVersion = "$(& node -p "require('vite/package.json').version")".Trim()
    }
    finally { $ErrorActionPreference = 'Stop'; Pop-Location }
    if ($buildExit -ne 0) { $buildOut | Select-Object -Last 20 | ForEach-Object { Write-Host $_ }; throw "The client build failed (exit $buildExit); the chain is not run against a partial build." }
    Push-Location -LiteralPath $RepoRoot
    try { & node scripts/chain/ClientBuildIdentity.mjs $clientDist $sha $viteVersion (Join-Path $evidenceDir 'client-build.json'); if ($LASTEXITCODE -ne 0) { throw "The client build identity could not be recorded." } }
    finally { Pop-Location }
    $env:CHAIN_CLIENT_DIST = $clientDist
    $script:checkpoint = $null; $script:restoreRequested = 0
    function Write-ControlAck([string]$Name, [hashtable]$Body) {
        ConvertTo-Json -InputObject $Body | Set-Content -LiteralPath (Join-Path $controlDir $Name) -Encoding utf8
    }
    function Invoke-ApiControl {
        $stopReq = Join-Path $controlDir 'stop.request'
        $startReq = Join-Path $controlDir 'start.request'
        if (Test-Path -LiteralPath $stopReq) {
            Remove-Item -LiteralPath $stopReq -Force
            $ok = $false; $detail = ''
            try {
                if (-not $apiPids.Contains($script:api.Id)) { throw "process $($script:api.Id) is not one this run started" }
                if (-not $script:api.HasExited) { Stop-Process -Id $script:api.Id -Force; [void]$script:api.WaitForExit(15000) }
                for ($i = 0; $i -lt 30 -and (Test-PortInUse 5072); $i++) { Start-Sleep -Milliseconds 500 }
                if (Test-PortInUse 5072) { throw 'port 5072 is still in use after the owned API stopped' }
                $ok = $true; $detail = "stopped owned API process $($script:api.Id); port 5072 free"
            }
            catch { $detail = "$_" }
            Write-ControlAck 'stopped.ack' @{ ok = $ok; pid = $script:api.Id; at = (Get-Date).ToString('o'); detail = $detail }
            [void]$runnerSteps.Add(@{ stepId = 'API-STOP'; title = 'API-STOP the runner stopped its own API when the 13.05 step asked'; passed = $ok; detail = $detail })
            Write-Host "API control: stop -> $detail"
        }
        if (Test-Path -LiteralPath $startReq) {
            # G9 stage 10 (owner order 2026-12-12): a start request may carry {"clockUtc": "<ISO instant>"}, the injected clock read before the stop, so the restarted host
            # starts at that instant (CHAIN_CLOCK_UTC) and the chain clock never moves backwards. A plain request (13.05) keeps the settings unchanged.
            $requestText = Get-Content -LiteralPath $startReq -Raw
            Remove-Item -LiteralPath $startReq -Force
            $ok = $false; $detail = ''; $clockUtc = $null
            try {
                if ([string]::IsNullOrWhiteSpace($requestText)) { throw 'the start request was empty: refusing to guess whether a preserved clock was meant' }
                if ($requestText -match '^\s*\{') {
                    $parsed = $requestText | ConvertFrom-Json
                    if ($parsed.clockUtc) {
                        if ($ClockMode -ne 'injected') { throw 'a preserved clock can only be given to an injected-clock host' }
                        $instant = [DateTimeOffset]::MinValue
                        if (-not [DateTimeOffset]::TryParse([string]$parsed.clockUtc, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::AssumeUniversal, [ref]$instant)) { throw "clockUtc '$($parsed.clockUtc)' is not an ISO 8601 instant" }
                        $clockUtc = $instant.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffffffZ', [Globalization.CultureInfo]::InvariantCulture)
                        $psi.EnvironmentVariables['CHAIN_CLOCK_UTC'] = $clockUtc
                    }
                }
                if (Test-PortInUse 5072) { throw 'port 5072 is in use by another process: refusing to start a second API' }
                $script:api = [System.Diagnostics.Process]::Start($psi)
                [void]$apiPids.Add($script:api.Id)
                $up = $false
                for ($i = 0; $i -lt 40 -and -not $up; $i++) {
                    if ($script:api.HasExited) { throw "the restarted API exited (exit code $($script:api.ExitCode))" }
                    try { $up = (Invoke-WebRequest "$chainUrl/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { Start-Sleep -Seconds 2 }
                }
                if (-not $up) { throw 'the restarted API did not become healthy in time' }
                $ok = $true; $detail = "started owned API process $($script:api.Id) with the same settings; healthy" + $(if ($clockUtc) { "; injected clock preserved at $clockUtc (CHAIN_CLOCK_UTC)" } else { '' })
            }
            catch { $detail = "$_" }
            Write-ControlAck 'started.ack' @{ ok = $ok; pid = $script:api.Id; at = (Get-Date).ToString('o'); detail = $detail; clockUtc = $clockUtc }
            [void]$runnerSteps.Add(@{ stepId = 'API-START'; title = 'API-START the runner restarted its own API when the 13.05 step asked'; passed = $ok; detail = $detail })
            Write-Host "API control: start -> $detail"
        }
        # ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): a harness checkpoint, and the ONE restore of it a stage explicitly asks for (scripts/chain/ChainCheckpoint.ps1).
        # Never a product restore and never a recovery from a failure: nothing restores unless restore.request names this run's verified checkpoint while its API is stopped.
        $checkpointReq = Join-Path $controlDir 'checkpoint.request'
        if (Test-Path -LiteralPath $checkpointReq) {
            $requestText = Get-Content -LiteralPath $checkpointReq -Raw
            Remove-Item -LiteralPath $checkpointReq -Force
            $ok = $false; $detail = ''; $ack = @{}
            try {
                if ($null -ne $script:checkpoint) { throw "checkpoint '$($script:checkpoint.name)' was already taken in this run; one checkpoint per run" }
                $name = [string](($requestText | ConvertFrom-Json).name)
                $script:checkpoint = Invoke-ChainCheckpoint $name $Database $runId $runRoot $backupDir $DataRoot $evidenceDir { ($script:api -and -not $script:api.HasExited -and (Test-PortInUse 5072) -and (Test-PortInUse 5173)) }
                $c = $script:checkpoint
                $ok = $true; $detail = "COPY_ONLY checkpoint '$($c.name)' of $($c.database) taken and verified (backup set $($c.backupSetGuid), $($c.bytes) bytes, $($c.content.tables.Count) tables, $($c.tries) try/tries)"
                $ack = @{ name = $c.name; database = $c.database; backupSetGuid = $c.backupSetGuid; sha256 = $c.sha256; bytes = $c.bytes; tables = $c.content.tables.Count; options = $c.content.options; online = $c.online }
            }
            catch { $detail = "$_" }
            $ack['ok'] = $ok; $ack['detail'] = $detail; $ack['at'] = (Get-Date).ToString('o')
            Write-ControlAck 'checkpoint.ack' $ack
            [void]$runnerSteps.Add(@{ stepId = 'CHECKPOINT'; title = 'CHECKPOINT the runner took the verified COPY_ONLY harness checkpoint a stage asked for'; passed = $ok; detail = $detail })
            Write-Host "Chain control: checkpoint -> $detail"
        }
        $restoreReq = Join-Path $controlDir 'restore.request'
        if (Test-Path -LiteralPath $restoreReq) {
            $requestText = Get-Content -LiteralPath $restoreReq -Raw
            Remove-Item -LiteralPath $restoreReq -Force
            $ok = $false; $detail = ''; $ack = @{}
            try {
                if ($script:restoreRequested -gt 0) { throw 'a restore was already made in this run; at most one restore per run' }
                $script:restoreRequested = 1                                                  # counted before the attempt: a failed attempt is never retried
                $stopped = ($script:api.HasExited -and -not (Test-PortInUse 5072))
                $r = Invoke-ChainRestore $script:checkpoint ($requestText | ConvertFrom-Json) $stopped $Database $runId $runRoot $DataRoot $evidenceDir
                $ok = [bool]$r.ok; $detail = $r.detail
                $ack = @{ checkpoint = $r.checkpoint; backupSetGuid = $r.backupSetGuid; database = $r.database; problems = @($r.problems); options = $r.options; restoreCount = $r.restoreCount; tablesCompared = $r.tablesCompared }
            }
            catch { $detail = "$_" }
            $ack['ok'] = $ok; $ack['detail'] = $detail; $ack['at'] = (Get-Date).ToString('o')
            Write-ControlAck 'restore.ack' $ack
            [void]$runnerSteps.Add(@{ stepId = 'RESTORE'; title = 'RESTORE the runner restored its own verified checkpoint once, when stage 14 asked, and the content equals the checkpoint'; passed = $ok; detail = $detail })
            Write-Host "Chain control: restore -> $detail"
        }
    }

    Push-Location -LiteralPath $clientDir
    try {
        $ErrorActionPreference = 'Continue'
        # Playwright runs as a child process so the runner can answer the control channel while it runs (it was a blocking call before ALV-N020 R02).
        # Started through .NET with an explicit working folder: Start-Process resolves the current location as a wildcard pattern, and the repository path
        # contains '[' and ']' (found by the first R02 chain run). The child shares this console, so its output appears as before.
        $pwInfo = New-Object System.Diagnostics.ProcessStartInfo
        $pwInfo.FileName = 'cmd.exe'
        $pwInfo.Arguments = '/c npx playwright test --config=playwright.chain.config.ts' + (Get-ChainStageFilter -Stages $OnlyStage)
        $pwInfo.WorkingDirectory = $clientDir
        $pwInfo.UseShellExecute = $false
        $pw = [System.Diagnostics.Process]::Start($pwInfo)
        while (-not $pw.HasExited) { Invoke-ApiControl; Start-Sleep -Milliseconds 250 }
        $pw.WaitForExit()
        Invoke-ApiControl                                                   # a request written just before the end is still answered and recorded
        Write-Host "Playwright exit code $($pw.ExitCode) (the verdict comes from the evidence builder)."
    }
    finally { $ErrorActionPreference = 'Stop'; Pop-Location }

    # G9 (dev run 64, 2026-12-13): E10 measures what the BACKUP does to the live database, so the run's own API is stopped first. While it runs, its hosted services
    # may still write (after the stage 14 restore the database is back at stage 9 and a due follow-up reminder is processed again), which raced E10's two snapshots.
    if ($script:api -and -not $script:api.HasExited) {
        if (-not $apiPids.Contains($script:api.Id)) { throw "process $($script:api.Id) is not one this run started" }
        Stop-Process -Id $script:api.Id -Force
        [void]$script:api.WaitForExit(15000)
        Write-Host "API stopped before E10 (process $($script:api.Id)), so only the checkpoint is measured."
    }
    # E10: one COPY_ONLY checkpoint (does not disturb the backup chain), kept inside the run folder, verified, removed with the run. Never an automatic reset.
    # The invariant: the file exists and is COPY_ONLY, no restore is recorded, and the live database (rows per table, differential base) is unchanged.
    $bak = Assert-RunOwnedPath (Join-Path $backupDir 'checkpoint-stage0.bak') $runRoot $DataRoot
    $e10Title = 'E10 COPY_ONLY checkpoint: file exists, no restore invoked by the checkpoint, live database unchanged'
    try {
        $beforeSnap = Get-ChainSnapshot $Database
        $beforeSnap['requestedRestores'] = $script:restoreRequested   # G9 stage 14: the one restore a stage asked for, if any (E10Invariant.mjs)
        Invoke-DevSql "BACKUP DATABASE [$Database] TO DISK = N'$($bak.Replace("'", "''"))' WITH COPY_ONLY, INIT, CHECKSUM" | Out-Null
        Invoke-DevSql "RESTORE VERIFYONLY FROM DISK = N'$($bak.Replace("'", "''"))' WITH CHECKSUM" | Out-Null
        $afterSnap = Get-ChainSnapshot $Database
        $copyOnly = (Invoke-DevSql "SET NOCOUNT ON; SELECT TOP 1 CAST(is_copy_only AS int) FROM msdb.dbo.backupset WHERE database_name = N'$Database' ORDER BY backup_finish_date DESC" | Select-Object -First 1).Trim()
        $afterSnap['backup'] = [ordered]@{ exists = (Test-Path -LiteralPath $bak); bytes = $(if (Test-Path -LiteralPath $bak) { (Get-Item -LiteralPath $bak).Length } else { 0 }); copyOnly = ($copyOnly -eq '1') }
        ConvertTo-Json -InputObject $beforeSnap -Depth 5 | Set-Content -LiteralPath (Join-Path $evidenceDir 'e10-before.json') -Encoding utf8
        ConvertTo-Json -InputObject $afterSnap -Depth 5 | Set-Content -LiteralPath (Join-Path $evidenceDir 'e10-after.json') -Encoding utf8
        $verdict = & node (Join-Path $PSScriptRoot 'chain\E10Invariant.mjs') --before (Join-Path $evidenceDir 'e10-before.json') --after (Join-Path $evidenceDir 'e10-after.json')
        [void]$runnerSteps.Add(@{ stepId = 'E10'; title = $e10Title; passed = ($LASTEXITCODE -eq 0); detail = ($verdict -join ' | ') })
    }
    catch { [void]$runnerSteps.Add(@{ stepId = 'E10'; title = $e10Title; passed = $false; detail = "$_" }) }
}
catch {
    Write-Host "The chain runner could not complete its setup: $_"
    [void]$runnerSteps.Add(@{ stepId = 'RUN'; title = 'RUN the runner completed its own setup'; passed = $false; detail = "$_" })
}
finally {
    $ErrorActionPreference = 'Continue'
    Remove-Item Env:E2E_DB_NAME, Env:CHAIN_CLIENT_DIST, Env:CHAIN_OUT, Env:CHAIN_CLOCK_MODE, Env:CHAIN_API_CONTROL, Env:CHAIN_CONTROL_TOKEN -ErrorAction SilentlyContinue
    if ($api -and -not $api.HasExited) {
        try { Stop-Process -Id $api.Id -Force } catch { Write-Warning "Could not stop the API process $($api.Id): $_" }
        [void]$api.WaitForExit(15000)
    }
    $dropped = -not $created      # nothing to drop when this run never created the database
    for ($i = 1; $i -le 5 -and -not $dropped; $i++) {
        try {
            Assert-ChainDatabase $Database $runId
            Invoke-DevSql "IF DB_ID(N'$Database') IS NOT NULL BEGIN ALTER DATABASE [$Database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$Database]; END" | Out-Null
            $dropped = $true
        }
        catch { Start-Sleep -Seconds 2 }
    }
    if ($dropped -and $created) { Write-Host "Database $Database dropped (its files went with it)." }
    elseif (-not $dropped) { Write-Warning "Could not drop $Database; remove it by hand: DROP DATABASE [$Database]" }
    try { if ($ownsRunFolder) { Remove-RunOwnedTree $runRoot $runRoot $DataRoot -AllowRunRoot } }
    catch { Write-Warning "Could not remove the run folder ${runRoot}: $_" }
    [void]$runnerSteps.Add(@{ stepId = 'CLEAN'; title = 'CLEAN the database is dropped and the run folder is removed'; passed = ($dropped -and -not (Test-Path -LiteralPath $runRoot)); detail = '' })
}

# G9 R01 (R05 14.e / 14.f): the harness wrote one scan record per step (src\alveara-client\chain\harness.ts); every executed step needs one and none may fail.
# The manifest's S00.0100 and S00.0110 require these two runner steps; a missing scan file fails both.
if (Test-Path -LiteralPath (Join-Path $evidenceDir 'playwright-report.json')) {
    try {
        $scan = (& node (Join-Path $PSScriptRoot 'chain\ChainScan.mjs') --summarize (Join-Path $evidenceDir 'scan-14ef.jsonl') (Join-Path $evidenceDir 'playwright-report.json') | Select-Object -Last 1) | ConvertFrom-Json
        [void]$runnerSteps.Add(@{ stepId = 'SCAN-14E'; title = 'SCAN-14E every step scanned: no stack trace, SQL error, patient name in a URL or raw error code shown (R05 14.e)'; passed = [bool]$scan.scan14e.passed; detail = $scan.scan14e.detail })
        [void]$runnerSteps.Add(@{ stepId = 'TIMING-14F'; title = 'TIMING-14F every step timed: no interactive request over 3 s outside the documented long operations (R05 14.f)'; passed = [bool]$scan.timing14f.passed; detail = $scan.timing14f.detail })
    }
    catch {
        [void]$runnerSteps.Add(@{ stepId = 'SCAN-14E'; title = 'SCAN-14E the scan records could not be summarized'; passed = $false; detail = "$_" })
        [void]$runnerSteps.Add(@{ stepId = 'TIMING-14F'; title = 'TIMING-14F the timing records could not be summarized'; passed = $false; detail = "$_" })
    }
}

# The evidence builder decides the verdict. A missing Playwright report (the spec never started) is a hard failure, not an empty pass.
$reportFile = Join-Path $evidenceDir 'playwright-report.json'
if (-not (Test-Path -LiteralPath $reportFile)) { Set-Content -LiteralPath $reportFile -Value '{ "suites": [] }' -Encoding utf8; [void]$runnerSteps.Add(@{ stepId = 'PW'; title = 'PW the stage-0 spec produced a report'; passed = $false; detail = 'no playwright-report.json' }) }
ConvertTo-Json -InputObject @($runnerSteps) -Depth 4 | Set-Content -LiteralPath (Join-Path $evidenceDir 'runner-steps.json') -Encoding utf8
@{ runId = $runId; stage = $Stage; onlyStage = @($OnlyStage); implementationSha = $sha; schemaVersion = $schemaVersion; resumed = $false; clockMode = $clockModeSeen } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $evidenceDir 'meta.json') -Encoding utf8
& node (Join-Path $PSScriptRoot 'chain\Build-ChainEvidence.mjs') --playwright $reportFile --runner (Join-Path $evidenceDir 'runner-steps.json') --meta (Join-Path $evidenceDir 'meta.json') --out (Join-Path $evidenceDir 'evidence.json') @builderSwitches
$exitCode = $LASTEXITCODE
Write-Host "Evidence kept in $evidenceDir"
exit $exitCode
