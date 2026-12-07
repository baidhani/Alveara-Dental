# R28 harmless handle probe runner. For each mode it runs the SAME outer wrapper form as the real start
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '<Set-Location -LiteralPath ...>; & ''.\fakestart.ps1'' ...; exit $LASTEXITCODE' *> log
# in a background job, waits up to 30 s for the wrapper to return, then records: did it return, its exit code, and whether the fake child is
# still alive. Finally it stops ONLY the fake children it recorded (scratchpad Start-Sleep processes). No product, database, token or port.
$ErrorActionPreference = 'Stop'
$base = 'C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\walk-handle-probe'
foreach ($mode in 'shell', 'inherit') {
    $log = "$base\wrapper-$mode.log"
    $t0 = Get-Date
    $job = Start-Job -ArgumentList $mode, $log -ScriptBlock {
        param($mode, $log)
        powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ('Set-Location -LiteralPath ''C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\walk-handle-probe\probe-[Alveara-Dental]''; & ''.\fakestart.ps1'' -Mode ' + $mode + '; exit $LASTEXITCODE') *> $log
        "wrapper exit code: $LASTEXITCODE"
    }
    $done = Wait-Job $job -Timeout 30
    $secs = [int]((Get-Date) - $t0).TotalSeconds
    $childPid = [int](Get-Content -LiteralPath "$base\child-$mode.pid")
    $alive = [bool](Get-Process -Id $childPid -ErrorAction SilentlyContinue)
    if ($done) { "== $mode : wrapper RETURNED after ~$secs s; $(Receive-Job $job); fake child $childPid alive: $alive" }
    else { "== $mode : wrapper did NOT return within 30 s (hung on the inherited output handle); fake child $childPid alive: $alive" }
    "   wrapper log: $((Get-Content -LiteralPath $log) -join ' | ')"
    Stop-Process -Id $childPid -Force -ErrorAction SilentlyContinue
    $late = Wait-Job $job -Timeout 15
    if (-not $done) { "   after stopping the fake child: wrapper $(if ($late) { "returned: $(Receive-Job $job)" } else { 'still not returned' })" }
    Remove-Job $job -Force
}
