<#
.SYNOPSIS
  ALV-N027 owner walkthrough: issues the first-run setup token for a running walkthrough session and shows it ONLY in the owner's own console.
.DESCRIPTION
  For the OWNER to run, by hand, in a private PowerShell window they opened themselves (guide section 1.4). The agent never invokes it.
  Keeping the token out of any capture or recording is an OPERATIONAL REQUIREMENT on the owner (R15), not something this script can prove:
  the owner opens the window, runs this script directly, and has no transcript (Start-Transcript), screen recording or other capture running.
    - As a guard against accidental misuse only, it MAY reject a launch whose standard streams are redirected or whose host is not the
      PowerShell console host. It cannot establish whether its output is consumed by a pipeline, who opened the console, or whether it is
      being recorded. The owner's direct, private invocation remains the required procedure.
    - Validates the session file exactly as Stop-OwnerWalkthrough.ps1 does (Read-WalkSession), requires the recorded API process to be the
      running, recorded one, and requires GET /api/setup/status -> mode "setup".
    - Runs "Alveara.Api setup issue-token" with exactly the settings the API was started with (Get-WalkApiSettings), holds that command's
      standard output (the token and the installer's surrounding instructions) in memory, and shows it in this console. The script itself
      writes it to no file, and not to the session file; anything recording the console would record it.
  Exit 0 = shown; 1 = refused or failed (no token shown); 2 = setup is already completed (the installer command's own exit 2).
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SessionFile
)

$ErrorActionPreference = 'Stop'
if ([Console]::IsOutputRedirected -or [Console]::IsErrorRedirected -or [Console]::IsInputRedirected -or $Host.Name -ne 'ConsoleHost') {
    [Console]::Error.WriteLine('Refused: a standard stream is redirected or this is not the PowerShell console. Run it yourself in a private PowerShell window, with no transcript or recording. No token was issued.')
    exit 1
}
. ([WildcardPattern]::Escape("$PSScriptRoot\DevEnvironment.ps1"))
. ([WildcardPattern]::Escape("$PSScriptRoot\OwnerWalkthroughSession.ps1"))

$s = Read-WalkSession $SessionFile
$api = Get-RecordedProcess $s.api
if (-not $api) { Write-Host 'Refused: the recorded walkthrough API is not running. No token was issued.'; exit 1 }
$status = Invoke-RestMethod "$script:WalkApiUrl/api/setup/status" -TimeoutSec 10
if ($status.mode -ne 'setup') { Write-Host "Refused: the walkthrough API is not in Setup mode (mode '$($status.mode)'). No token was issued."; exit 1 }

$apiDll = Join-Path $RepoRoot 'src\Alveara.Api\bin\Debug\net10.0\Alveara.Api.dll'
$psi = New-WalkApiStartInfo $s.id $apiDll ('"' + $apiDll + '" setup issue-token')
$psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
$p = [System.Diagnostics.Process]::Start($psi)
$errTask = $p.StandardError.ReadToEndAsync()
$out = $p.StandardOutput.ReadToEnd()
if (-not $p.WaitForExit(120000)) { $p.Kill(); $out = $null; Write-Host 'The setup-token command did not finish within 120 s. No token was shown.'; exit 1 }
[void]$errTask.Wait(5000)
$code = $p.ExitCode
if ($code -ne 0) {
    $out = $null
    Write-Host "The setup-token command did not issue a token (exit $code$(if ($code -eq 2) { ': setup is already completed' }))."
    exit $(if ($code -eq 2) { 2 } else { 1 })
}

[Console]::WriteLine('')
[Console]::WriteLine('----- the installer output with the first-run setup token: use it on the setup page; do not share, save or record it -----')
[Console]::WriteLine($out.Trim())
[Console]::WriteLine('-----------------------------------------------------------------------------------------------------')
$out = $null
Write-Host 'Close this window after setup (step A2).'
exit 0
