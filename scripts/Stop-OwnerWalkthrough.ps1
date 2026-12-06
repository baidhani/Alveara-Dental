<#
.SYNOPSIS
  ALV-N027 owner walkthrough: stops ONE throwaway installation started by Start-OwnerWalkthrough.ps1 and removes everything it created.
.DESCRIPTION
  Reads the session file and VALIDATES it before stopping or deleting anything (Read-WalkSession in OwnerWalkthroughSession.ps1); any failed check
  stops the script with nothing done:
    - the id is 8 hex; the database is exactly AlveraWalk_owner_<id>, not the dev database, on the configured SQL Server;
    - the session file is exactly <root>\Test-Data\Temp\owner-walkthrough\<id>\session.json, and no part of that path is a reparse point;
    - the recorded database files are exactly <root>\Test-Data\Database\<database>.mdf and _log.ldf;
    - each recorded process still running has the recorded id AND start time AND name (a reused id is never killed).
  Then the verified teardown (Invoke-WalkTeardown), each step only if the one before succeeded: stop the processes (taskkill exit code checked,
  each confirmed gone, ports 5072 and 5173 confirmed free); drop the database only after the server's own files match the expected two, and
  confirm it is gone; re-check the folder (exact path, no reparse point on or inside it), delete it, confirm it is gone.
  Exit 0 = clean and residue 1 0 0; 1 = a step failed (the session file is kept; nothing after the failed step was touched); 2 = clean but the
  residue is not 1 0 0. It touches nothing else.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SessionFile
)

$ErrorActionPreference = 'Stop'
. ([WildcardPattern]::Escape("$PSScriptRoot\DevEnvironment.ps1"))
. ([WildcardPattern]::Escape("$PSScriptRoot\OwnerWalkthroughSession.ps1"))

# ---------- validate the record; nothing is done if any check fails ----------
$s = Read-WalkSession $SessionFile
$exp = Get-WalkExpected $s.id
foreach ($rec in @($s.api, $s.client)) { if ($rec) { [void](Get-RecordedProcess $rec) } }    # throws on a reused id
if (Test-DbExists $exp.Database) {
    $onServer = Get-ServerDbFiles $exp.Database
    if (($onServer -join '|') -ne ($exp.DbFiles -join '|')) { throw "The server's files for $($exp.Database) are not the recorded ones. Nothing was done." }
}

# ---------- the verified teardown ----------
$t = Invoke-WalkTeardown $s
if (-not $t.Clean) {
    Write-Warning 'The stop did NOT finish. What remains:'
    $t.Remaining | ForEach-Object { Write-Warning "  $_" }
    Write-Warning "The session file is kept at $($exp.File) if its folder still exists. Report this; do not delete anything by hand without the owner."
    exit 1
}

$r = Get-WalkResidue
Write-Host "Residue (AlveraTest_ AlveraWalk_ AlveraChain): $r"
if ($r -ne '1 0 0') { Write-Warning 'Residue is not 1 0 0. Report it; do not delete anything else by hand without the owner.'; exit 2 }
exit 0
