<#
.SYNOPSIS
  ALV-N027 owner walkthrough: starts a FRESH, throwaway DentalKeep installation for a person to walk through by hand, and leaves it running.
.DESCRIPTION
  0. Refuses, before anything is created: an unsafe database name; a path inside Dev-Data or the repository; a session folder that already exists;
     a reparse point (junction or link) on the session or database path; ports 5072 or 5173 in use; no PDF engine in Test-Data.
  1. Creates the NEW session folder <root>\Test-Data\Temp\owner-walkthrough\<id> and writes session.json (names and paths only, no secret) BEFORE
     the database, and checks the file exists. If this stage fails, only the folder this run created is removed (exact path, no reparse point),
     and the result is reported truthfully (exit 1 removed / nothing created, exit 3 folder left). Each process is added to session.json as soon
     as it starts.
  2. Creates AlveraWalk_owner_<id> (files in <root>\Test-Data\Database) and applies every migration, leaving it FRESH (Setup mode).
  3. Starts the PRODUCT API (src\Alveara.Api; no test-support routes) on http://127.0.0.1:5072 (loopback only) with the settings from
     Get-WalkApiSettings (the same ones Show-OwnerSetupToken.ps1 uses), under Watch-OwnerWalkApi.ps1, which starts it again when it exits
     with the restart-request code 75 after setup completes; and requires GET /api/setup/status -> mode "setup".
  4. Starts the client dev server on http://localhost:5173 (--strictPort).
  It does NOT issue a setup token (review R14): the owner issues it with Show-OwnerSetupToken.ps1 in their own interactive window.
  On any failure it runs the verified teardown (OwnerWalkthroughSession.ps1, Invoke-WalkTeardown) and says exactly what remains; exit 1 if the
  teardown was clean, 3 if something remains (the session file is then kept for Stop-OwnerWalkthrough.ps1).
.NOTES
  Guide: docs/design/ALV-N027_OWNER_WALKTHROUGH_GUIDE.md (review R14). Stop with scripts/Stop-OwnerWalkthrough.ps1 -SessionFile <path>.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. ([WildcardPattern]::Escape("$PSScriptRoot\DevEnvironment.ps1"))
. ([WildcardPattern]::Escape("$PSScriptRoot\OwnerWalkthroughSession.ps1"))

$id         = [Guid]::NewGuid().ToString('N').Substring(0, 8)
$exp        = Get-WalkExpected $id
$settings   = Get-WalkApiSettings $id
$apiProject = Join-Path $RepoRoot 'src\Alveara.Api'
$apiDll     = Join-Path $apiProject 'bin\Debug\net10.0\Alveara.Api.dll'
$clientDir  = Join-Path $RepoRoot 'src\alveara-client'
$pdfEngine  = $settings['Pdf__EngineDirectory']

# ---------- 0. refusals before anything is created ----------
if ($exp.Database -cnotmatch '^AlveraWalk_owner_[0-9a-f]{8}$') { throw "Unsafe database name '$($exp.Database)'." }
$subFolders = @($settings['StorageRoot'], $settings['DataProtectionKeysPath'], $settings['Backup__Root'], $settings['Pdf__WorkDirectory'])
foreach ($p in @($script:WalkDbDir, $exp.Root) + $subFolders) {
    $full = [IO.Path]::GetFullPath($p)
    if (Test-PathInside $full $DevData) { throw "Refusing: $full is inside Dev-Data." }          # R19: path containment, not a -like wildcard
    if (Test-PathInside $full $RepoRoot) { throw "Refusing: $full is inside the repository." }
}
if (Test-Path -LiteralPath $exp.Root) { throw "Refusing: the session folder $($exp.Root) already exists; it is never reused." }
Assert-NoReparseOnPath $exp.Root
Assert-NoReparseOnPath $script:WalkDbDir
foreach ($f in $exp.DbFiles) { if (Test-Path -LiteralPath $f) { throw "Refusing: $f already exists." } }
if (Test-DbExists $exp.Database) { throw "Refusing: database $($exp.Database) already exists." }
if (Test-PortInUse 5072) { throw 'Port 5072 is in use (a dev API or a walkthrough?). Stop it first.' }
if (Test-PortInUse 5173) { throw 'Port 5173 is in use (a client dev server?). Stop it first.' }
if (-not (Test-Path -LiteralPath (Join-Path $pdfEngine 'typst.exe'))) { throw "The PDF engine is not provisioned in $pdfEngine; run scripts/Install-PdfEngine.ps1 for Test-Data first." }

# ---------- 1. the new session folder and the session file, before anything else ----------
# This stage has its own failure path (R15): no database or process exists yet (the shared parent folder may), so if it fails the only thing to remove is the folder THIS run created
# (tracked by $rootCreated, set only after New-Item succeeded without -Force), after the same exact-path and reparse checks as the teardown.
$session = [ordered]@{
    id = $id; database = $exp.Database; sqlServer = $SqlServer; sessionRoot = $exp.Root; databaseFiles = $exp.DbFiles
    api = $null; client = $null; apiUrl = $script:WalkApiUrl; clientUrl = $script:WalkClientUrl
    state = 'starting'; createdAt = (Get-Date).ToString('o')
}
$rootCreated = $false
try {
    New-Item -ItemType Directory -Force -Path $script:WalkParent | Out-Null
    Assert-NoReparseOnPath $script:WalkParent
    New-Item -ItemType Directory -Path $exp.Root | Out-Null          # no -Force: fails if it appeared meanwhile
    $rootCreated = $true
    Assert-SessionRoot $exp.Root $id
    Save-WalkSession $session
    if (-not (Test-Path -LiteralPath $exp.File -PathType Leaf)) { throw "The session file $($exp.File) was not written." }
}
catch {
    Write-Host "Start failed before the database was created ($($_.Exception.GetType().Name)): $($_.Exception.Message)"
    if (-not $rootCreated) { Write-Host "This start created no session folder, database or process. Nothing to remove. (The parent folder $script:WalkParent may have been created; it is shared and is left in place.)"; exit 1 }
    try {
        Assert-SessionRoot $exp.Root $id
        Assert-NoReparseInside $exp.Root
        Remove-Item -LiteralPath $exp.Root -Recurse -Force
        if (Test-Path -LiteralPath $exp.Root) { throw 'it still exists after the delete.' }
        Write-Host "The session folder this start created ($($exp.Root)) was removed; confirmed gone. No database or process was created. (The shared parent folder $script:WalkParent is left in place.)"
        exit 1
    }
    catch {
        Write-Warning "The session folder $($exp.Root) was NOT removed: $($_.Exception.Message) No database or process was created. Report it; do not delete it by hand without the owner."
        exit 3
    }
}

$api = $null; $client = $null
try {
    foreach ($f in $subFolders) { New-Item -ItemType Directory -Path $f | Out-Null }
    New-Item -ItemType Directory -Force -Path $script:WalkDbDir | Out-Null

    # ---------- 2. the database: created, migrated, left Fresh ----------
    $mdf = $exp.DbFiles[0].Replace("'", "''"); $ldf = $exp.DbFiles[1].Replace("'", "''")
    Invoke-DevSql "CREATE DATABASE [$($exp.Database)] ON (NAME = N'$($exp.Database)_data', FILENAME = N'$mdf') LOG ON (NAME = N'$($exp.Database)_log', FILENAME = N'$ldf'); ALTER DATABASE [$($exp.Database)] SET READ_COMMITTED_SNAPSHOT ON; ALTER DATABASE [$($exp.Database)] SET ALLOW_SNAPSHOT_ISOLATION ON;" | Out-Null
    Write-Host "Database $($exp.Database) created in $script:WalkDbDir"
    Push-Location -LiteralPath $apiProject
    try {
        $ErrorActionPreference = 'Continue'
        & dotnet build --nologo -v q
        if ($LASTEXITCODE -ne 0) { throw 'dotnet build failed.' }
        & dotnet ef database update --no-build --connection $settings['ConnectionStrings__Alveara']
        if ($LASTEXITCODE -ne 0) { throw 'dotnet ef database update failed.' }
    }
    finally { $ErrorActionPreference = 'Stop'; Pop-Location }
    if (-not (Test-Path -LiteralPath $apiDll)) { throw "The built API was not found at $apiDll." }

    # ---------- 3. the product API under its supervisor (Watch-OwnerWalkApi.ps1): loopback; the API's console output is not captured ----------
    # The supervisor restarts the API when it exits with the restart-request code 75 after setup (as the Windows service does in a real
    # installation); the API is its child, so the recorded process is the supervisor and the teardown's taskkill /T stops both.
    # Launched with -Command + Set-Location -LiteralPath + &, never -File: -File fails on the invalid wildcard '[Alveara-Dental]' in the path (R23).
    $apiPsi = New-Object System.Diagnostics.ProcessStartInfo
    $apiPsi.FileName = 'powershell.exe'
    $apiPsi.Arguments = '-NoProfile -ExecutionPolicy Bypass -Command "Set-Location -LiteralPath ''' + $PSScriptRoot.Replace("'", "''") + '''; & ''.\Watch-OwnerWalkApi.ps1'' -SessionId ''' + $id + '''; exit $LASTEXITCODE"'
    # R28: started through ShellExecute in a hidden window, so it does NOT inherit this script's output handles (an inherited handle kept the
    # caller's output pipe open until teardown in start attempt 3). Its output (and the API's) goes to that hidden console only; nothing is saved.
    $apiPsi.UseShellExecute = $true; $apiPsi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $api = [System.Diagnostics.Process]::Start($apiPsi)
    $session.api = Get-ProcessRecord $api; Save-WalkSession $session
    $status = $null
    for ($i = 0; $i -lt 40 -and -not $status; $i++) {
        if ($api.HasExited) { throw "The API supervisor exited at start-up (exit code $($api.ExitCode))." }
        try { $status = Invoke-RestMethod "$script:WalkApiUrl/api/setup/status" -TimeoutSec 3 } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $status) { throw 'The API did not answer /api/setup/status within 80 s.' }
    if ($status.mode -ne 'setup') { throw "The API is not in Setup mode (mode '$($status.mode)')." }
    Write-Host "API on $script:WalkApiUrl in Setup mode, database $($exp.Database)"

    # ---------- 4. the client dev server ----------
    $cpsi = New-Object System.Diagnostics.ProcessStartInfo
    $cpsi.FileName = 'cmd.exe'; $cpsi.Arguments = '/d /c npm run dev -- --port 5173 --strictPort'; $cpsi.WorkingDirectory = $clientDir
    $cpsi.UseShellExecute = $true; $cpsi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden   # R28: no inherited output handles; output is not saved
    $client = [System.Diagnostics.Process]::Start($cpsi)
    $session.client = Get-ProcessRecord $client; Save-WalkSession $session
    $up = $false
    for ($i = 0; $i -lt 30 -and -not $up; $i++) {
        if ($client.HasExited) { throw "The client dev server exited at start-up (exit code $($client.ExitCode))." }
        try { [void](Invoke-WebRequest $script:WalkClientUrl -UseBasicParsing -TimeoutSec 3); $up = $true } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $up) { throw 'The client dev server did not answer within 60 s.' }

    $session.state = 'running'; Save-WalkSession $session
    Write-Host ''
    Write-Host "Ready. Session file: $($exp.File)"
    Write-Host "Open a FRESH private browser window at $script:WalkClientUrl/setup"
    Write-Host 'The setup token is NOT issued here. The owner issues it in their own PowerShell window (guide section 1.4):'
    Write-Host "  .\scripts\Show-OwnerSetupToken.ps1 -SessionFile `"$($exp.File)`""
    Write-Host "Stop with: scripts\Stop-OwnerWalkthrough.ps1 -SessionFile `"$($exp.File)`""
    exit 0
}
catch {
    Write-Host "Start failed ($($_.Exception.GetType().Name)): $($_.Exception.Message)"
    $session.state = 'failed-start'
    try { Save-WalkSession $session } catch { Write-Warning "Could not update the session file: $($_.Exception.Message)" }
    $t = Invoke-WalkTeardown $session
    if ($t.Clean) { Write-Host 'Everything this start created was stopped and removed (each step confirmed).'; exit 1 }
    Write-Warning 'The cleanup did NOT finish. What remains:'
    $t.Remaining | ForEach-Object { Write-Warning "  $_" }
    Write-Warning "The session file is kept at $($exp.File) (if its folder still exists). Report this; recover with Stop-OwnerWalkthrough.ps1 -SessionFile on that path after the owner's say-so."
    exit 3
}
