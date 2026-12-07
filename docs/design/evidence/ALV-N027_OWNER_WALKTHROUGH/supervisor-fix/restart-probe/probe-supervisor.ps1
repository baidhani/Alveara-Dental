# R27 harmless restart probe. Defines ONLY Invoke-WalkSupervisorLoop, taken by AST from the working-copy scripts\Watch-OwnerWalkApi.ps1
# (the real loop, not a copy), and drives it with FAKE children: powershell.exe -Command "exit <n>". No product API, token script, database or
# live port is used (the port check is a stub). Writes only this scratchpad's probe-supervisor.log.
$ErrorActionPreference = 'Stop'
$src = 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]\scripts\Watch-OwnerWalkApi.ps1'
"source: $src sha256 $((Get-FileHash -LiteralPath $src -Algorithm SHA256).Hash.ToLower())"
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput([IO.File]::ReadAllText($src), [ref]$t, [ref]$e)
$fn = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Invoke-WalkSupervisorLoop' }, $false) | Select-Object -First 1
. ([ScriptBlock]::Create($fn.Extent.Text))

function Invoke-Case([string]$Name, [int[]]$Codes, [scriptblock]$PortFree, [int]$Expected, [int]$ExpectedStarts) {
    $script:queue = [System.Collections.Queue]::new($Codes); $script:starts = 0; $script:lines = @()
    $start = { $script:starts++; $c = $script:queue.Dequeue()
               $psi = New-Object System.Diagnostics.ProcessStartInfo 'powershell.exe', "-NoProfile -Command `"exit $c`""
               $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true; [System.Diagnostics.Process]::Start($psi) }
    $log = { param($m) $script:lines += $m }
    $got = Invoke-WalkSupervisorLoop -StartChild $start -PortFree $PortFree -Log $log -PortWaitTries 2
    $ok = ($got -eq $Expected -and $script:starts -eq $ExpectedStarts)
    Write-Host "== $Name : fake exits $($Codes -join ','); returned $got (expected $Expected); children started $script:starts (expected $ExpectedStarts) -> $(if ($ok) {'PASS'} else {'FAIL'})"
    $script:lines | ForEach-Object { Write-Host ('   ' + ($_ -replace 'pid \d+', 'pid <n>')) }
    return $ok
}
$free = { $true }; $busy = { $false }
$r = @(
    (Invoke-Case 'restart request then clean exit (75 -> 0)' @(75, 0) $free 0 2)
    (Invoke-Case 'crash, no restart (3)' @(3) $free 3 1)
    (Invoke-Case 'restart cap (75 x4)' @(75, 75, 75, 75) $free 1 4)
    (Invoke-Case 'port never frees (75)' @(75, 0) $busy 1 1)
)
$fails = @($r | Where-Object { $_ -ne $true }).Count
"cases: 4, failures: $fails"
exit $fails
