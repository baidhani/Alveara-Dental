<#
.SYNOPSIS
  Runs ONE real-backend browser walkthrough on its own fresh database, then removes everything it created.

.DESCRIPTION
  1. Creates a uniquely named database (AlveraWalk_<name>_<id>) with explicit files in <root>\Test-Data\Database and applies every migration.
  2. Starts the real API on http://127.0.0.1:5072 with that database and with its storage, key ring and backup folders under <root>\Test-Data\.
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

.PARAMETER ClockControl
  ALV-N031 S4 (owner approval 2026-12-11): OFF by default. With it (and -InjectedClockUtc) the run generates a fresh random control token, gives it ONLY to the chain host
  (CHAIN_CONTROL_TOKEN) and to the Playwright process (E2E_CHAIN_CONTROL_TOKEN), so the spec can move the injected clock FORWARD through the chain host's existing route
  POST /api/chain/clock/advance. Each advance is appended to <OutputDir>\clock-advances.jsonl (run id, old time, minutes, new time; never the token). The token is never
  printed or written to a file. Without the switch the host gets no token and the runner checks that the advance route answers 404 (clock control disabled).

.PARAMETER ConfirmationReminderPollSeconds
  ALV-N031 S4: the confirmation reminder job's poll interval for this run only (ConfirmationReminders__PollSeconds). Not set by default (the host keeps its 120 s).

.PARAMETER LateNoShowPollSeconds
  ALV-N032 S4: the late and no-show job's poll interval for this run only (LateNoShow__PollSeconds). Not set by default (the host keeps its 60 s).

.EXAMPLE
  .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.late-no-show.config.ts -OutputVariable LATE_E2E_OUT -InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -LateNoShowPollSeconds 3
.EXAMPLE
  .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.confirmation-reminders.config.ts -OutputVariable CONFIRM_E2E_OUT -InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -ConfirmationReminderPollSeconds 3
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
    [ValidateSet('SetUp', 'Fresh', 'UpgradeRequired', 'NotInstalled')][string]$DatabaseState = 'SetUp',
    [switch]$ClockControl,
    [ValidateRange(1, 600)][int]$ConfirmationReminderPollSeconds,
    [ValidateRange(1, 600)][int]$LateNoShowPollSeconds,
    # ALV-N028 Stage 1 (F-3): opt-in machine-readable result. With it Playwright also writes its JSON report to this new absolute .json path (the list output is unchanged),
    # so the Stage 2 evaluator can check every test's identity and outcome. Without it the run is exactly as before.
    [ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+\.json$')][string]$JsonReport,
    # ALV-N028 Amendment A-H1 (owner approval 2026-12-15): how the browser gets the client. host (default, and the only mode the Stage 2 plan uses): the chain host
    # serves the production build src/alveara-client/dist itself (ClientBuildPath), checked byte for byte before the walkthrough starts and after every setup restart;
    # port 5173 must be free. dev: the developer-only Vite server on 5173, as before A-H1; never a fallback for host mode.
    [ValidateSet('host', 'dev')][string]$Serving = 'host',
    # A-H1: the build identity (RecordBuildIdentity.mjs) the served build must match (host mode only). Without it the build is still checked against itself.
    [ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+\.json$')][string]$ClientIdentity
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
# ALV-N028 A-H1 (review condition 2): the host's per-request diagnostics (route template, status, duration, abort, exception class; RequestDiagnostics.cs) go to this
# run-local file. It is kept (as server-requests.jsonl in the output folder) and summarised only when the walkthrough fails, and always deleted here.
$requestLog = Join-Path $TestData "Temp\walkthrough-requests-$Database.jsonl"
# ALV-N026 R04: the API renders printed materials with the PDF engine provisioned in Test-Data (scripts/Install-PdfEngine.ps1), as the API tests and Start-DevApi.ps1 configure it.
# Without these settings every PDF request answers 503 (pdf_engine_unavailable), so a missing engine stops the run here instead of failing a walkthrough later.
$pdfEngineDir = Join-Path $TestData 'PdfEngine'
if (-not (Test-Path -LiteralPath (Join-Path $pdfEngineDir 'typst.exe'))) { throw "The PDF engine is not provisioned in $pdfEngineDir; run scripts/Install-PdfEngine.ps1 for Test-Data first." }

# ALV-N028 A-H1: the serving mode is this parameter alone. An inherited ALV_WALKTHROUGH_SERVING that disagrees is refused, never silently used or overridden.
if ($env:ALV_WALKTHROUGH_SERVING -and $env:ALV_WALKTHROUGH_SERVING -ne $Serving) { throw "ALV_WALKTHROUGH_SERVING is '$($env:ALV_WALKTHROUGH_SERVING)' but -Serving is '$Serving'; unset it. The walkthrough was not run." }
$clientDist = Join-Path $clientDir 'dist'
if ($Serving -eq 'host') {
    if (-not (Test-Path -LiteralPath (Join-Path $clientDist 'index.html'))) { throw "No production client build at $clientDist (index.html missing); host serving needs it. The walkthrough was not run." }
    if ($ClientIdentity -and -not (Test-Path -LiteralPath $ClientIdentity)) { throw "The build identity $ClientIdentity does not exist. The walkthrough was not run." }
    if (Test-PortInUse 5173) { throw 'Port 5173 is in use (a development server?); host serving must not run beside one. The walkthrough was not run.' }
}
elseif ($ClientIdentity) { throw '-ClientIdentity applies to host serving only.' }
if ($ClockControl -and -not $injected) { throw '-ClockControl needs -InjectedClockUtc: only an injected clock can be moved.' }
if ($JsonReport) {   # checked before anything is created
    if (Test-Path -LiteralPath $JsonReport) { throw "The JSON report $JsonReport already exists; each run needs a new path." }
    if (-not (Test-Path -LiteralPath (Split-Path -Parent $JsonReport))) { throw "The folder for the JSON report $JsonReport does not exist." }
}
# ALV-N031 S4: a fresh token per run, held only in memory and in the two child processes' environments
$controlToken = $null
if ($ClockControl) {
    $tokenBytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($tokenBytes)
    $controlToken = -join ($tokenBytes | ForEach-Object { $_.ToString('x2') })
}

if (Test-PortInUse 5072) { throw 'Port 5072 is already in use (a dev API?). Stop it first; a walkthrough needs the port.' }
if ($Database -notmatch '^[A-Za-z0-9_]{1,100}$') { throw "Unsafe database name '$Database'." }

New-Item -ItemType Directory -Force -Path $TestDbDir | Out-Null
foreach ($f in $runFolders) { New-Item -ItemType Directory -Force -Path $f | Out-Null }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $requestLog) | Out-Null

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
    $psi.EnvironmentVariables['CHAIN_REQUEST_LOG'] = $requestLog
    $psi.EnvironmentVariables.Remove('ClientBuildPath')
    if ($Serving -eq 'host') { $psi.EnvironmentVariables['ClientBuildPath'] = $clientDist }   # ALV-N028 A-H1: the verified build, selected explicitly
    # ALV-N031 S4: clock control only with -ClockControl; otherwise any inherited value is removed, so the advance route stays off (404)
    foreach ($name in 'CHAIN_CONTROL_TOKEN', 'CHAIN_RUN_ID', 'CHAIN_CLOCK_LOG') { $psi.EnvironmentVariables.Remove($name) }
    if ($ClockControl) {
        $psi.EnvironmentVariables['CHAIN_CONTROL_TOKEN'] = $controlToken
        $psi.EnvironmentVariables['CHAIN_RUN_ID'] = $Database
        $psi.EnvironmentVariables['CHAIN_CLOCK_LOG'] = Join-Path $OutputDir 'clock-advances.jsonl'
    }
    if ($ConfirmationReminderPollSeconds) { $psi.EnvironmentVariables['ConfirmationReminders__PollSeconds'] = "$ConfirmationReminderPollSeconds" }
    if ($LateNoShowPollSeconds) { $psi.EnvironmentVariables['LateNoShow__PollSeconds'] = "$LateNoShowPollSeconds" }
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
    # ALV-N031 S4: measured, never assumed: without -ClockControl the advance route must answer 404; with it, a request without the token must be refused (403).
    # ALV-N028 Stage 2 (owner approval 2026-12-14, after Window 2 run 20261214-205604-w2-abd3194a stopped at W03): outside Normal mode StartupModeMiddleware answers
    # every /api route but a few with 503 {"error":"<mode code>"} before routing, so a 404 can never be seen there. The host's own mode (GET /api/setup/status,
    # allowed in every mode) is read first and must be the one the database state asks for. In Normal mode the 404/403 rule above is unchanged. Outside it the
    # advance request must get exactly that 503 and body; the real clock was already confirmed above; clock control is refused there. That refusal does not prove
    # the route is absent, so after a setup restart (exit code 75) this probe runs again on the restarted host, which must then be in Normal mode and answer 404.
    function Assert-ClockAdvanceRoute([string]$expectedMode, [string]$when) {
        $statusCode = 0; $statusBody = ''
        try { $r = Invoke-WebRequest "$chainUrl/api/setup/status" -UseBasicParsing -TimeoutSec 5; $statusCode = [int]$r.StatusCode; $statusBody = $r.Content }
        catch { if ($_.Exception.Response) { $statusCode = [int]$_.Exception.Response.StatusCode; $statusBody = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } else { throw "Could not read the startup mode ($when): $_" } }
        $hostMode = "$(($statusBody | ConvertFrom-Json).mode)"
        $modeCodes = @{ 'normal' = 'normal'; 'setup' = 'setup_required'; 'upgrade_required' = 'upgrade_required'; 'installation_incomplete' = 'installation_incomplete' }
        if (-not $modeCodes.ContainsKey($hostMode) -or $hostMode -ne $expectedMode) { throw "The host reports startup mode '$hostMode' (HTTP $statusCode) $when, not '$expectedMode'; the walkthrough was not run." }
        $advanceStatus = 0; $advanceBody = ''
        try { [void](Invoke-WebRequest "$chainUrl/api/chain/clock/advance" -Method Post -ContentType 'application/json' -Body '{"minutes":1}' -UseBasicParsing -TimeoutSec 5); $advanceStatus = 200 }
        catch { if ($_.Exception.Response) { $advanceStatus = [int]$_.Exception.Response.StatusCode; $advanceBody = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } else { throw "Could not reach the clock-advance route ($when): $_" } }
        if ($hostMode -eq 'normal') {
            $expectedAdvance = $(if ($ClockControl) { 403 } else { 404 })
            if ($advanceStatus -ne $expectedAdvance) { throw "The clock-advance route answered $advanceStatus without a token $when, not $expectedAdvance; the walkthrough was not run." }
            return $(if ($ClockControl) { "Clock control: ON for this run (route refuses a request without the token: 403)" } else { "Clock control: disabled (advance route answers 404)" })
        }
        if ($ClockControl) { throw "Clock control is not supported in startup mode '$hostMode' $when; the walkthrough was not run." }
        $expectedBody = '{"error":"' + $modeCodes[$hostMode] + '"}'
        if ($advanceStatus -ne 503 -or $advanceBody.Trim() -ne $expectedBody) { throw "The clock-advance route answered $advanceStatus '$($advanceBody.Trim())' without a token $when, not 503 '$expectedBody'; the walkthrough was not run." }
        return "Clock control: disabled (startup mode $hostMode refuses /api with 503 $expectedBody; real clock confirmed; checked again after any setup restart)"
    }
    # ALV-N028 A-H1: measured, never assumed: the host serves exactly the verified build (ClientServingCheck.mjs); checked again after every setup restart.
    function Assert-ClientServing([string]$when) {
        if ($Serving -ne 'host') { return }
        $checkArgs = @((Join-Path $RepoRoot 'scripts\stage2\ClientServingCheck.mjs'), '--dist', $clientDist, '--base', $chainUrl, '--when', $when)
        if ($ClientIdentity) { $checkArgs += @('--expect', $ClientIdentity) }
        $ErrorActionPreference = 'Continue'
        & node @checkArgs | ForEach-Object { Write-Host $_ }
        $code = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        if ($code -ne 0) { throw "The host does not serve the verified client build ($when); the walkthrough was not run." }
    }
    Assert-ClientServing 'at start-up'
    $startupModeFor = @{ 'SetUp' = 'normal'; 'Fresh' = 'setup'; 'UpgradeRequired' = 'upgrade_required'; 'NotInstalled' = 'installation_incomplete' }
    Write-Host (Assert-ClockAdvanceRoute $startupModeFor[$DatabaseState] 'at start-up')
    if ($ConfirmationReminderPollSeconds) { Write-Host "Confirmation reminder poll: $ConfirmationReminderPollSeconds s (this run only)" }
    if ($LateNoShowPollSeconds) { Write-Host "Late and no-show poll: $LateNoShowPollSeconds s (this run only)" }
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
        if ($JsonReport) {
            $pwInfo.Arguments += ' --reporter=list,json'
            $pwInfo.EnvironmentVariables['PLAYWRIGHT_JSON_OUTPUT_NAME'] = $JsonReport
        }
        Write-Host ("Run flags: config {0}; browser {1}; database state {2}; clock {3}; clock control {4}; serving {6}; JSON report {5}" -f $Config, $(if ($env:ALV_E2E_BROWSER) { $env:ALV_E2E_BROWSER } else { 'chromium' }), $DatabaseState, $(if ($injected) { $InjectedClockUtc } else { 'real' }), $(if ($ClockControl) { 'on' } else { 'off' }), $(if ($JsonReport) { $JsonReport } else { 'none' }), $Serving)
        $pwInfo.WorkingDirectory = $clientDir
        $pwInfo.UseShellExecute = $false
        $pwInfo.EnvironmentVariables.Remove('E2E_CHAIN_CONTROL_TOKEN')
        $pwInfo.EnvironmentVariables['ALV_WALKTHROUGH_SERVING'] = $Serving   # ALV-N028 A-H1: the configs read the mode from here (playwright.browsers.ts)
        if ($ClockControl) { $pwInfo.EnvironmentVariables['E2E_CHAIN_CONTROL_TOKEN'] = $controlToken }   # ALV-N031 S4: only the spec's process gets it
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
                try { Write-Host (Assert-ClockAdvanceRoute 'normal' "after restart $restarts"); Assert-ClientServing "after restart $restarts" }   # ALV-N028 Stage 2: the restarted host must be Normal with no advance route (404)
                catch { Write-Warning "$_"; $hostFailed = $true; try { & taskkill /PID $walk.Id /T /F | Out-Null } catch { Write-Warning "Could not stop the walkthrough: $_" } }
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
    $controlToken = $null
    if ($OutputVariable) { Remove-Item "Env:$OutputVariable" -ErrorAction SilentlyContinue }
    if ($api -and -not $api.HasExited) {
        try { Stop-Process -Id $api.Id -Force } catch { Write-Warning "Could not stop the API process $($api.Id): $_" }
        [void]$api.WaitForExit(15000)
    }
    # ALV-N028 A-H1: server diagnostics only for a failed run; a passing run leaves nothing behind
    if (Test-Path -LiteralPath $requestLog) {
        if ($exitCode -ne 0) {
            try {
                Copy-Item -LiteralPath $requestLog -Destination (Join-Path $OutputDir 'server-requests.jsonl')
                $entries = @(Get-Content -LiteralPath $requestLog | Where-Object { $_ } | ForEach-Object { $_ | ConvertFrom-Json })
                $notable = @($entries | Where-Object { $_.status -ge 400 -or $_.aborted -or $_.exception })
                Write-Host "SERVER DIAGNOSTICS: $($entries.Count) API requests; $($notable.Count) answered 4xx/5xx, aborted or raised an exception (last 80 below; all in server-requests.jsonl)"
                foreach ($e in ($notable | Select-Object -Last 80)) {
                    Write-Host ("  {0} [{1}] {2} {3} -> {4} {5}ms{6}{7}{8}" -f $e.atUtc, $e.walk, $e.method, $e.route, $e.status, $e.ms, $(if ($e.responseStarted) { ' started' } else { '' }), $(if ($e.aborted) { ' ABORTED' } else { '' }), $(if ($e.exception) { " exception $($e.exception)" } else { '' }))
                }
            }
            catch { Write-Warning "Could not summarise the server diagnostics: $_" }
        }
        Remove-Item -LiteralPath $requestLog -Force -ErrorAction SilentlyContinue
        if (Test-Path -LiteralPath $requestLog) { Write-Warning "Could not remove $requestLog; remove it by hand." }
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
