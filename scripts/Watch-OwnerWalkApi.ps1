<#
.SYNOPSIS
  ALV-N027 owner walkthrough: the API supervisor. Runs the product API for session <id> and starts it again when it asks to be restarted.
.DESCRIPTION
  Started by Start-OwnerWalkthrough.ps1 (never by hand). It stands in for the Windows service that supervises a real installation:
  when setup completes, the product API sets exit code 75 (StartupModeState.RestartRequestedExitCode, ALV-N030) and stops, so its supervisor
  starts it again in Normal mode. Here (Invoke-WalkSupervisorLoop):
    - exit code 75  -> wait until port 5072 is free (up to 30 s), then start the API again with the same settings (at most 3 restarts);
    - any other exit -> no restart (a crash must not loop); the supervisor ends with the API's exit code.
  The API is this process's child, so the session teardown (taskkill /T on this process) stops both. It logs only exit codes, process ids and
  times to <session>\api-supervisor.log: no secret, no API output.
#>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$SessionId)

# The restart loop. $StartChild returns a started System.Diagnostics.Process; $PortFree returns $true when the port is free; $Log takes one line.
# Returns the exit code the supervisor ends with. Kept free of session state so a harmless probe can drive it with a fake child.
function Invoke-WalkSupervisorLoop([scriptblock]$StartChild, [scriptblock]$PortFree, [scriptblock]$Log, [int]$RestartCode = 75, [int]$MaxRestarts = 3, [int]$PortWaitTries = 60) {
    $restarts = 0
    while ($true) {
        $child = & $StartChild
        & $Log "child started pid $($child.Id)"
        $child.WaitForExit()
        $code = $child.ExitCode
        & $Log "child pid $($child.Id) exited with code $code"
        if ($code -ne $RestartCode) { & $Log 'not a restart request; supervisor ends'; return $code }
        if ($restarts -ge $MaxRestarts) { & $Log "restart requested but the cap of $MaxRestarts restarts is reached; supervisor ends"; return 1 }
        $restarts++
        $free = $false
        for ($i = 0; $i -lt $PortWaitTries -and -not $free; $i++) { $free = [bool](& $PortFree); if (-not $free) { Start-Sleep -Milliseconds 500 } }
        if (-not $free) { & $Log 'port still in use after the exit; not restarting; supervisor ends'; return 1 }
        & $Log "restart $restarts of $MaxRestarts (restart requested by the child)"
    }
}

$ErrorActionPreference = 'Stop'
. ([WildcardPattern]::Escape("$PSScriptRoot\DevEnvironment.ps1"))
. ([WildcardPattern]::Escape("$PSScriptRoot\OwnerWalkthroughSession.ps1"))

$exp = Get-WalkExpected $SessionId
Assert-SessionRoot $exp.Root $SessionId
$apiDll = Join-Path $RepoRoot 'src\Alveara.Api\bin\Debug\net10.0\Alveara.Api.dll'
$logFile = Join-Path $exp.Root 'api-supervisor.log'

$code = Invoke-WalkSupervisorLoop `
    -StartChild { [System.Diagnostics.Process]::Start((New-WalkApiStartInfo $SessionId $apiDll ('"' + $apiDll + '"'))) } `
    -PortFree { -not (Test-PortInUse 5072) } `
    -Log { param($m) "$((Get-Date).ToString('o')) $m" | Add-Content -LiteralPath $logFile -Encoding utf8 }
exit $code
