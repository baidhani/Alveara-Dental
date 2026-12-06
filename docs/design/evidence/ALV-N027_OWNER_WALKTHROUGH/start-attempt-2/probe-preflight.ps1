# Read-only diagnosis of start attempts 1 and 2. Runs ONLY the committed Start-OwnerWalkthrough.ps1 lines up to its preflight end
# (before "# ---------- 1. the new session folder"), which load the two helper files and perform refusal checks: Test-Path, a read-only
# SQL DB_ID query, port checks. Nothing in that range creates a folder, database or process. Errors are printed with their script position.
$ErrorActionPreference = 'Stop'
$start = 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]\scripts\Start-OwnerWalkthrough.ps1'
$lines = [IO.File]::ReadAllLines($start)
$end = [Array]::FindIndex($lines, [Predicate[string]]{ param($l) $l.StartsWith('# ---------- 1. the new session folder') })
if ($end -lt 0) { throw 'marker not found' }
$body = ($lines[0..($end - 1)] -join "`n").Replace('$PSScriptRoot', 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]\scripts')
"PWD at start: $((Get-Location).ProviderPath)"
"running Start-OwnerWalkthrough.ps1 lines 1-$end (preflight only)"
try {
    . ([ScriptBlock]::Create($body))
    'PREFLIGHT PASSED (nothing was created)'
} catch {
    "PREFLIGHT ERROR: $($_.Exception.GetType().FullName): $($_.Exception.Message)"
    "position: $($_.InvocationInfo.PositionMessage)"
    "stack: $($_.ScriptStackTrace)"
}
exit 0
