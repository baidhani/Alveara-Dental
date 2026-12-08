<#
.SYNOPSIS
  Runs ONE real-backend browser walkthrough on its own fresh database, then removes everything it created.

.DESCRIPTION
  1. Creates a uniquely named database (AlveraWalk_<name>_<id>) with explicit files in <root>\Test-Data\Database and applies every migration.
  2. Starts the real API on http://localhost:5072 with that database and with its storage, key ring and backup folders under <root>\Test-Data\.
  3. Runs `npx playwright test --config=<Config>` from src\alveara-client (the config starts the Vite dev server itself).
  4. ALWAYS, even when the walkthrough fails or this script is interrupted: stops the API, drops the database (its files go with it) and deletes the folders it made.
  The exit code is the walkthrough's own (0 = all passed). It never touches Dev-Data or AlveraDev.

.PARAMETER Config
  The Playwright config file, relative to src\alveara-client (for example playwright.billing.config.ts or gate-c/playwright.c2.config.ts).

.PARAMETER OutputVariable
  The environment variable the spec reads for its output folder (for example BILLING_E2E_OUT). Optional: without it the spec uses its own default.

.PARAMETER OutputDir
  Where that output goes. Default: <root>\Test-Data\Temp\walkthrough-output\<database>. The folder is KEPT after the run (it is the evidence); delete it when you no longer need it.

.PARAMETER SkipBuild
  Do not rebuild the API first (use when it was just built).

.PARAMETER InjectedClockUtc
  ALV-N021 A2: run the walkthrough on the chain host (src\Alveara.Api.ChainHost: the unchanged production application with the injected test clock of ALV-N019, PD-32) with
  "now" fixed at this ISO 8601 UTC instant, for walkthroughs that need a practice "today" (the check-in day rule). The host's own report (/api/chain/clock-mode) must say
  injected at that instant or the run stops before any test. Without it the walkthrough runs on the chain host with the real clock (CHAIN_CLOCK_MODE=real).

  ALV-N030 (brief section 17, review BRIEFING-R07): every walkthrough runs on the chain host, never on the product API, under ASPNETCORE_ENVIRONMENT=Test with
  TestSupport__Enabled=true and an explicit 127.0.0.1 listener (CHAIN_URL), so the specs can create their fixture accounts through /api/test-support/*. The product
  has no sign-up and no bootstrap secret any more; none is set.

.EXAMPLE
  .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.procedures.config.ts -OutputVariable PROCEDURES_E2E_OUT
.EXAMPLE
  .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.board.config.ts -OutputVariable BOARD_E2E_OUT -InjectedClockUtc 2030-01-14T13:30:00Z
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z0-9_./-]+\.ts$')][string]$Config,
    [ValidatePattern('^[A-Z][A-Z0-9_]*$')][string]$OutputVariable,
    [string]$OutputDir,
    [switch]$SkipBuild,
    [ValidatePattern('^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$')][string]$InjectedClockUtc,
    # ALV-N030 (brief section 16): the state the database is in when the host starts. SetUp (default): migrated and marked as set up, as every walkthrough
    # needs (Normal mode). Fresh: migrated, never set up (Setup mode: first-run setup). UpgradeRequired: the newest migration row removed (the API refuses).
    # NotInstalled: the host is pointed at a database that does not exist. The spec reads it from E2E_DB_STATE.
    [ValidateSet('SetUp', 'Fresh', 'UpgradeRequired', 'NotInstalled')][string]$DatabaseState = 'SetUp'
)

# The repository folder name contains [ ], which PowerShell treats as a wildcard: escape the path, and stop at once if the shared settings cannot load.
$ErrorActionPreference = 'Stop'
. ([WildcardPattern]::Escape("$PSScriptRoot\DevEnvironment.ps1"))

$TestData     = Join-Path $DataRoot 'Test-Data'
$TestDbDir    = Join-Path $TestData 'Database'
$id           = [Guid]::NewGuid().ToString('N').Substring(0, 8)
$short        = ([IO.Path]::GetFileNameWithoutExtension($Config) -replace '[^A-Za-z0-9]', '_')
if ($short.Length -gt 40) { $short = $short.Substring(0, 40) }
$Database     = "AlveraWalk_${short}_$id"
$chainUrl     = 'http://127.0.0.1:5072'      # ALV-N030 (G7, G8): the chain host listens on loopback only; the Vite proxy targets the same address
$apiProject   = Join-Path $RepoRoot 'src\Alveara.Api'
$injected     = [bool]$InjectedClockUtc
$hostProject  = Join-Path $RepoRoot 'src\Alveara.Api.ChainHost\Alveara.Api.ChainHost.csproj'
$clientDir    = Join-Path $RepoRoot 'src\alveara-client'
$runFolders   = @('Storage', 'Keys', 'Backup') | ForEach-Object { Join-Path (Join-Path $TestData $_) "walkthrough-$Database" }
if (-not $OutputDir) { $OutputDir = Join-Path $TestData "Temp\walkthrough-output\$Database" }
# ALV-N026 R04: the API renders printed materials with the PDF engine provisioned in Test-Data (scripts/Install-PdfEngine.ps1), as the API tests and Start-DevApi.ps1 configure it.
# Without these settings every PDF request answers 503 (pdf_engine_unavailable), so a missing engine stops the run here instead of failing a walkthrough later.
$pdfEngineDir = Join-Path $TestData 'PdfEngine'
if (-not (Test-Path -LiteralPath (Join-Path $pdfEngineDir 'typst.exe'))) { throw "The PDF engine is not provisioned in $pdfEngineDir; run scripts/Install-PdfEngine.ps1 for Test-Data first." }

if (Test-PortInUse 5072) { throw 'Port 5072 is already in use (a dev API?). Stop it first; a walkthrough needs the port.' }
if ($Database -notmatch '^[A-Za-z0-9_]{1,100}$') { throw "Unsafe database name '$Database'." }

New-Item -ItemType Directory -Force -Path $TestDbDir | Out-Null
foreach ($f in $runFolders) { New-Item -ItemType Directory -Force -Path $f | Out-Null }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$api = $null
$exitCode = 1
try {
    $mdf = (Join-Path $TestDbDir "$Database.mdf").Replace("'", "''")
    $ldf = (Join-Path $TestDbDir "${Database}_log.ldf").Replace("'", "''")
    Invoke-DevSql "CREATE DATABASE [$Database] ON (NAME = N'${Database}_data', FILENAME = N'$mdf') LOG ON (NAME = N'${Database}_log', FILENAME = N'$ldf'); ALTER DATABASE [$Database] SET READ_COMMITTED_SNAPSHOT ON; ALTER DATABASE [$Database] SET ALLOW_SNAPSHOT_ISOLATION ON;" | Out-Null     # RCSI on, as EF Core's creator sets it; snapshot isolation on, as a production database has it (ALV-018-C01: the all-patients export reads one snapshot)
    Write-Host "Database $Database created in $TestDbDir"

    $connection = "Server=$SqlServer;Database=$Database;Trusted_Connection=True;TrustServerCertificate=True"
    Push-Location -LiteralPath $apiProject
    try {
        # Windows PowerShell treats text a native command writes to its error stream (a build warning) as an error when errors stop the script; the exit code decides instead.
        $ErrorActionPreference = 'Continue'
        if (-not $SkipBuild) {
            & dotnet build $hostProject --nologo -v q -nr:false   # the chain host project builds the API and the test-support library with it; -nr:false: no MSBuild node stays running after the build (ALV-N027 V4, R77)
            if ($LASTEXITCODE -ne 0) { throw 'dotnet build failed.' }
        }
        & dotnet ef database update --no-build --connection $connection
        if ($LASTEXITCODE -ne 0) { throw 'dotnet ef database update failed.' }
    }
    finally { $ErrorActionPreference = 'Stop'; Pop-Location }

    # ALV-N030 (brief section 16): the database state the walkthrough asked for (see -DatabaseState)
    $hostConnection = $connection
    switch ($DatabaseState) {
        'SetUp' { Invoke-DevSql "IF NOT EXISTS (SELECT 1 FROM [BootstrapStates]) INSERT INTO [BootstrapStates] ([Id], [ConsumedAtUtc], [ConsumedForUsername]) VALUES ('00000000-0000-0000-0000-00000000b007', SYSDATETIMEOFFSET(), N'walkthrough-runner');" $Database | Out-Null }
        'UpgradeRequired' { Invoke-DevSql "DELETE FROM [__EFMigrationsHistory] WHERE [MigrationId] = (SELECT MAX([MigrationId]) FROM [__EFMigrationsHistory]);" $Database | Out-Null }
        'NotInstalled' { $hostConnection = "Server=$SqlServer;Database=${Database}_missing;Trusted_Connection=True;TrustServerCertificate=True" }
    }
    Write-Host "Database state: $DatabaseState"

    $dll = Join-Path $RepoRoot 'src\Alveara.Api.ChainHost\bin\Debug\net10.0\Alveara.Api.ChainHost.dll'   # ALV-N030: always the chain host (both clock modes)
    if (-not (Test-Path -LiteralPath $dll)) { throw "The built API was not found at $dll." }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'dotnet'
    $psi.Arguments = '"' + $dll + '"'
    $psi.WorkingDirectory = Split-Path -Parent $dll   # as Invoke-AccumulatedChain.ps1 starts the chain host
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.EnvironmentVariables['ASPNETCORE_ENVIRONMENT'] = 'Test'                # ALV-N030: the test-support routes need exactly Test ...
    $psi.EnvironmentVariables['TestSupport__Enabled'] = 'true'                  # ... and an explicit opt-in ...
    $psi.EnvironmentVariables['CHAIN_URL'] = $chainUrl                          # ... and a loopback-only listener (the chain host refuses anything else)
    $psi.EnvironmentVariables.Remove('ASPNETCORE_URLS')
    $psi.EnvironmentVariables['CHAIN_CLOCK_MODE'] = $(if ($injected) { 'injected' } else { 'real' })
    if ($injected) { $psi.EnvironmentVariables['CHAIN_CLOCK_UTC'] = $InjectedClockUtc }
    $psi.EnvironmentVariables['ConnectionStrings__Alveara'] = $hostConnection
    $psi.EnvironmentVariables['AuthAttemptRateLimit__PermitLimit'] = '500'
    $psi.EnvironmentVariables['FollowUps__ReminderPollSeconds'] = '3'   # STORY-009: the follow-up reminder pass runs every 3 s here (60 s by default) so a walkthrough sees a reminder promptly
    $psi.EnvironmentVariables['FollowUps__WorkPollSeconds'] = '3'   # ALV-009-C01: the recall and unscheduled-treatment passes run every 3 s here (300 s by default)
    $psi.EnvironmentVariables['StorageRoot'] = $runFolders[0]
    $psi.EnvironmentVariables['DataProtectionKeysPath'] = $runFolders[1]
    $psi.EnvironmentVariables['Backup__Root'] = $runFolders[2]
    $psi.EnvironmentVariables['Pdf__EngineDirectory'] = $pdfEngineDir                       # ALV-N026 R04
    $psi.EnvironmentVariables['Pdf__FontDirectory'] = Join-Path $pdfEngineDir 'fonts'
    # ALV-N030 (brief 16.2a): "answering" is any answer from the status route, which exists in every mode (outside Normal mode /api/health is refused with 503)
    function Wait-ChainHostAnswering([System.Diagnostics.Process]$process) {
        for ($i = 0; $i -lt 40; $i++) {
            if ($process.HasExited) { throw "The API exited at start-up (exit code $($process.ExitCode))." }
            try { [void](Invoke-WebRequest "$chainUrl/api/setup/status" -UseBasicParsing -TimeoutSec 3); return }
            catch { if ($_.Exception.Response) { return } else { Start-Sleep -Seconds 2 } }
        }
        throw 'The API did not become healthy in time.'
    }
    $api = [System.Diagnostics.Process]::Start($psi)
    Wait-ChainHostAnswering $api
    # measured, never assumed (as in Invoke-AccumulatedChain.ps1): the chain host reports the clock it really uses
    $report = $null
    try {
        $reply = Invoke-WebRequest "$chainUrl/api/chain/clock-mode" -UseBasicParsing -TimeoutSec 5
        if ("$($reply.Headers['Content-Type'])" -like 'application/json*') { $report = $reply.Content | ConvertFrom-Json }
    }
    catch { throw "Could not read the clock mode from the host: $_" }
    $expectedMode = $(if ($injected) { 'injected' } else { 'real' })
    if (-not $report -or $report.mode -ne $expectedMode) { throw "The host does not report a $expectedMode clock; the walkthrough was not run." }
    if ($injected) {
        $reported = [DateTimeOffset]::Parse("$($report.utcNow)", [Globalization.CultureInfo]::InvariantCulture)
        $requested = [DateTimeOffset]::Parse($InjectedClockUtc, [Globalization.CultureInfo]::InvariantCulture)
        if ([Math]::Abs(($reported - $requested).TotalSeconds) -gt 1) { throw "The host's clock reads $reported, not the requested $InjectedClockUtc; the walkthrough was not run." }
        Write-Host "Clock: injected, now = $InjectedClockUtc"
    }
    Write-Host "Chain host healthy on $chainUrl (environment Test, test support on); running $Config ..."

    $env:E2E_DB_NAME = $Database
    $env:ALVERA_SQL_SERVER = $SqlServer
    $env:E2E_CLOCK_MODE = $(if ($injected) { 'injected' } else { 'real' })   # ALV-N021 A2: a spec that needs the injected "today" checks this and stops early otherwise
    $env:E2E_STORAGE_ROOT = $runFolders[0]   # the API's storage folder, so a spec can place and check real files on disk (the bulk-import sweep spec does)
    $env:E2E_DB_STATE = $DatabaseState       # ALV-N030: the database state this run started from
    if ($OutputVariable) { Set-Item -Path "Env:$OutputVariable" -Value $OutputDir }
    Push-Location -LiteralPath $clientDir
    try {
        $ErrorActionPreference = 'Continue'
        # ALV-N030 (brief 16.2b): the walkthrough runs as a watched process. When the chain host exits with 75 (first-run setup completed, restart requested) it is
        # started again on the same address and database, as a production supervisor would; any other exit of the host during the run fails the run.
        $pwInfo = New-Object System.Diagnostics.ProcessStartInfo
        $pwInfo.FileName = 'cmd.exe'
        $pwInfo.Arguments = "/c npx playwright test --config=$Config"
        $pwInfo.WorkingDirectory = $clientDir
        $pwInfo.UseShellExecute = $false
        $walk = [System.Diagnostics.Process]::Start($pwInfo)
        $restarts = 0
        $hostFailed = $false
        while (-not $walk.WaitForExit(500)) {
            if (-not $api.HasExited -or $hostFailed) { continue }
            if ($api.ExitCode -eq 75 -and $restarts -lt 3) {
                $restarts++
                Write-Host "The chain host asked to be restarted (exit code 75); starting it again ($restarts)."
                $api = [System.Diagnostics.Process]::Start($psi)
                Wait-ChainHostAnswering $api
            }
            else {
                Write-Warning "The chain host exited during the walkthrough with code $($api.ExitCode); the run fails."
                $hostFailed = $true
            }
        }
        $exitCode = $walk.ExitCode
        if ($hostFailed -and $exitCode -eq 0) { $exitCode = 1 }
        if ($restarts -gt 0) { Write-Host "Chain host restarts on exit code 75: $restarts" }
    }
    finally { $ErrorActionPreference = 'Stop'; Pop-Location }
}
finally {
    $ErrorActionPreference = 'Continue'
    Remove-Item Env:E2E_DB_NAME, Env:E2E_STORAGE_ROOT, Env:E2E_CLOCK_MODE, Env:E2E_DB_STATE -ErrorAction SilentlyContinue
    if ($OutputVariable) { Remove-Item "Env:$OutputVariable" -ErrorAction SilentlyContinue }
    if ($api -and -not $api.HasExited) {
        try { Stop-Process -Id $api.Id -Force } catch { Write-Warning "Could not stop the API process $($api.Id): $_" }
        [void]$api.WaitForExit(15000)
    }
    # The drop retries: the API's last pooled connections close a moment after the process ends.
    $dropped = $false
    for ($i = 1; $i -le 5 -and -not $dropped; $i++) {
        try {
            Invoke-DevSql "IF DB_ID(N'$Database') IS NOT NULL BEGIN ALTER DATABASE [$Database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$Database]; END" | Out-Null
            $dropped = $true
        }
        catch { Start-Sleep -Seconds 2 }
    }
    if ($dropped) { Write-Host "Database $Database dropped (its files went with it)." }
    else { Write-Warning "Could not drop $Database; remove it by hand: DROP DATABASE [$Database]" }
    foreach ($f in $runFolders) { Remove-Item -LiteralPath $f -Recurse -Force -ErrorAction SilentlyContinue }
    if (@(Get-ChildItem -LiteralPath $OutputDir -Force -ErrorAction SilentlyContinue).Count -eq 0) {
        Remove-Item -LiteralPath $OutputDir -Force -ErrorAction SilentlyContinue      # a run that produced nothing leaves no empty folder
        Write-Host 'The run produced no output files.'
    }
    else { Write-Host "Output kept in $OutputDir" }
}

exit $exitCode
