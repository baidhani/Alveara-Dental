<#
.SYNOPSIS
  ALV-N028 Stage 2 (contract F-3): run one window of the frozen Stage 2 plan, serially, and stop at the first step that does not pass.
.DESCRIPTION
  Reads the plan (docs/design/evidence/ALV-N028/stage1/stage2-plan.json by default), takes the steps of -Window in order, and for each step:
    1. writes its exact command to <S>\steps\<id>.cmd.txt (tokens {S}, {REPO}, {CANDIDATE}, {RUN} filled in);
    2. runs it as its own process: "exe" steps through cmd.exe, "ps" steps through a child powershell.exe -File on a wrapper written to <S>\steps\<id>.ps1 (no quoting of the bracketed
       repository path, the script path escaped with [WildcardPattern]::Escape as the established in-process launch). Output and errors go to <S>\logs\<id>.log through
       the process handles, so every grandchild (npx, dotnet, the walkthrough's Playwright) is captured;
    3. takes the TRUE exit code: a "ps" step that throws is exit 1 and its log says STEP-THREW (a thrown script never reads as exit 0);
    4. enforces the step's cap: past cap + grace it stops the step's own process tree (taskkill /T on the PID it started) and records INCOMPLETE;
    5. runs the evaluator (scripts/stage2/Evaluate-Stage2.mjs) on the step's raw results; its verdict goes to <S>\verdicts\<id>.json and <S>\steps.jsonl.
  The window stops at the first step whose verdict is not PASS (contract section 6, S-2): nothing is retried and no later step starts.
  <S> = <OutRoot>\<yyyyMMdd-HHmmss>-w<window>-<8 hex>, which must not exist. The driver never deletes anything outside <S> and stops only processes it started.
.PARAMETER DryRun
  Writes <S>\steps\*.cmd.txt and prints every command of the window without running any of them.
.EXAMPLE
  Set-Location -LiteralPath '<repo>'
  & ([WildcardPattern]::Escape('<repo>\scripts\stage2\Invoke-Stage2Window.ps1')) -Window 1 -Candidate <full sha>
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidateRange(0, 9)][int]$Window,
    [Parameter(Mandatory = $true)][ValidatePattern('^[0-9a-f]{40}$')][string]$Candidate,
    [string]$Plan,
    [ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+$')][string]$OutRoot = 'C:\.alvera-data\Test-Data\Temp\alv-n028-stage2',
    # Windows 2 and 3: the folder of the passed window 1 run. Token {W1} in the plan; its reports\leak-start.json is the Stage 2 starting inventory
    # every later inventory is also compared with, and its reports\build-identity.json the identity later builds must equal.
    [ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+$')][string]$FirstWindowFolder,
    # C3 (R02 review): windows after the second also name the passed run of the window just before (window n-1), on the same candidate and plan.
    [ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+$')][string]$PreviousWindowFolder,
    # RC-PRE-N013 (owner order 2026-12-22, reviewed record only): the window directly after window 1 may name a passed window 1 run on ANOTHER candidate
    # only through this repo-relative carry-forward record (docs/design/evidence/RC-PRE-N013/carry-forward/*.json), which scripts/stage2/carryForward.mjs
    # verifies fail-closed against git and the window 1 folder before anything runs. Without it the same-candidate rule below is unchanged.
    [ValidatePattern('^docs/design/evidence/RC-PRE-N013/carry-forward/[A-Za-z0-9._-]+\.json$')][string]$CarryForward,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).ProviderPath
if (-not $Plan) { $Plan = Join-Path $repo 'docs\design\evidence\ALV-N028\stage1\stage2-plan.json' }
if (-not (Test-Path -LiteralPath $Plan)) { throw "The plan $Plan does not exist." }
$planJson = Get-Content -LiteralPath $Plan -Raw -Encoding UTF8 | ConvertFrom-Json
$planSha = (Get-FileHash -LiteralPath $Plan -Algorithm SHA256).Hash.ToLowerInvariant()
$steps = @($planJson.steps | Where-Object { $_.window -eq $Window })
if ($steps.Count -eq 0) { throw "The plan has no steps for window $Window." }
$LeakBaseline = $null
if ($Window -ne $planJson.firstWindow) {
    if (-not $FirstWindowFolder) { throw "Window $Window needs -FirstWindowFolder (the passed window $($planJson.firstWindow) run)." }
    $fw = Get-Content -LiteralPath (Join-Path $FirstWindowFolder 'window-verdict.json') -Raw | ConvertFrom-Json
    if ($fw.verdict -ne 'PASS' -or $fw.dryRun) { throw "The first window run $FirstWindowFolder did not pass." }
    $fwRecord = Get-Content -LiteralPath (Join-Path $FirstWindowFolder 'window.json') -Raw | ConvertFrom-Json
    if ($CarryForward) {
        if (($Window - 1) -ne [int]$planJson.firstWindow) { throw "-CarryForward is only for the window directly after window $($planJson.firstWindow)." }
        $ErrorActionPreference = 'Continue'
        $cfOut = & node (Join-Path $repo 'scripts\stage2\Evaluate-Stage2.mjs') carry-forward --plan $Plan --record $CarryForward --candidate $Candidate --first-window $FirstWindowFolder 2>&1
        $cfExit = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        foreach ($line in @($cfOut)) { Write-Host "$line" }
        if ($cfExit -ne 0) { throw "The Window 1 carry-forward $CarryForward was refused (exit $cfExit); nothing was run." }
        $cfDoc = Get-Content -LiteralPath (Join-Path $repo $CarryForward) -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($fwRecord.candidate -ne $cfDoc.sourceCandidate) { throw "The first window ran on $($fwRecord.candidate), not on the carry-forward source $($cfDoc.sourceCandidate)." }
    }
    elseif ($fwRecord.candidate -ne $Candidate) { throw "The first window ran on $($fwRecord.candidate), not on $Candidate." }
    # Under a carry-forward window 1 ran the original plan the record pins; this window runs the record's successor plan (checked by the verifier).
    $firstPlanSha = $(if ($CarryForward) { $cfDoc.planSha256 } else { $planSha })
    if ($fwRecord.planSha256 -ne $firstPlanSha) { throw "The first window ran plan $($fwRecord.planSha256), not this plan $firstPlanSha." }
    if ([int]$fwRecord.window -ne [int]$planJson.firstWindow) { throw "$FirstWindowFolder is a window $($fwRecord.window) run, not window $($planJson.firstWindow)." }
    $prevNumber = $Window - 1
    if ($prevNumber -eq [int]$planJson.firstWindow) {
        if ($PreviousWindowFolder) { throw "Window $Window follows the first window directly; give only -FirstWindowFolder." }
    }
    else {
        if (-not $PreviousWindowFolder) { throw "Window $Window needs -PreviousWindowFolder (the passed window $prevNumber run)." }
        $pv = Get-Content -LiteralPath (Join-Path $PreviousWindowFolder 'window-verdict.json') -Raw | ConvertFrom-Json
        if ($pv.verdict -ne 'PASS' -or $pv.dryRun) { throw "The window $prevNumber run $PreviousWindowFolder did not pass." }
        $pvRecord = Get-Content -LiteralPath (Join-Path $PreviousWindowFolder 'window.json') -Raw | ConvertFrom-Json
        if ([int]$pvRecord.window -ne $prevNumber) { throw "$PreviousWindowFolder is a window $($pvRecord.window) run, not window $prevNumber." }
        if ($pvRecord.candidate -ne $Candidate) { throw "The window $prevNumber run was on $($pvRecord.candidate), not on $Candidate." }
        if ($pvRecord.planSha256 -ne $planSha) { throw "The window $prevNumber run used plan $($pvRecord.planSha256), not this plan $planSha." }
    }
    $LeakBaseline = Join-Path $FirstWindowFolder 'reports\leak-start.json'
}
elseif ($FirstWindowFolder) { throw "-FirstWindowFolder is only for windows after window $($planJson.firstWindow)." }
if ($CarryForward -and $Window -eq $planJson.firstWindow) { throw "-CarryForward is only for windows after window $($planJson.firstWindow)." }
if ($PreviousWindowFolder -and $Window -eq $planJson.firstWindow) { throw "-PreviousWindowFolder is only for windows after window $($planJson.firstWindow)." }

$run = '{0}-w{1}-{2}' -f (Get-Date -Format 'yyyyMMdd-HHmmss'), $Window, ([Guid]::NewGuid().ToString('N').Substring(0, 8))
$S = Join-Path $OutRoot $run
if (Test-Path -LiteralPath $S) { throw "The window folder $S already exists." }
foreach ($d in $S, (Join-Path $S 'logs'), (Join-Path $S 'steps'), (Join-Path $S 'verdicts'), (Join-Path $S 'reports')) { [void](New-Item -ItemType Directory -Path $d) }
$utf8 = New-Object Text.UTF8Encoding($false)

function Expand-Tokens([string]$text) {
    $text.Replace('{S}', $S).Replace('{REPO}', $repo).Replace('{CANDIDATE}', $Candidate).Replace('{RUN}', $run).Replace('{W1}', $(if ($FirstWindowFolder) { $FirstWindowFolder } else { '{W1}' }))
}
function ConvertTo-PsLiteral([string]$a) {
    if ($a -match '^-[A-Za-z][A-Za-z0-9]*$') { return $a }   # a parameter name
    return "'" + $a.Replace("'", "''") + "'"
}
function Write-Jsonl([string]$path, $obj) {
    [IO.File]::AppendAllText($path, (($obj | ConvertTo-Json -Depth 6 -Compress) + "`n"), $utf8)
}

$windowRecord = [ordered]@{
    schema = 'alv-n028-stage2-window/1'; window = $Window; run = $run; folder = $S; candidate = $Candidate
    plan = $Plan; planSha256 = $planSha; dryRun = [bool]$DryRun; firstWindowFolder = $FirstWindowFolder; leakBaseline = $LeakBaseline
    startedUtc = (Get-Date).ToUniversalTime().ToString('o'); steps = @($steps | ForEach-Object { $_.id })
}
if ($CarryForward) {
    # Only when used, so a normal window.json is unchanged. The window 1 run keeps its own record and label; this names what it was accepted from.
    $windowRecord['carryForward'] = [ordered]@{
        record = $CarryForward; note = 'Window 1 accepted from ' + $cfDoc.sourceLabel; sourceCandidate = $cfDoc.sourceCandidate
        firstWindowRun = $cfDoc.firstWindow.run; firstWindowPlanSha256 = $cfDoc.planSha256; successorPlan = $cfDoc.successorPlan
        environmentChange = $cfDoc.environmentChange
    }
}
[IO.File]::WriteAllText((Join-Path $S 'window.json'), ($windowRecord | ConvertTo-Json -Depth 4) + "`n", $utf8)
Write-Host "Stage 2 window $Window run $run on candidate $Candidate ($($steps.Count) steps) -> $S"

$stopped = $null
foreach ($step in $steps) {
    $log = Join-Path $S "logs\$($step.id).log"
    if ($step.kind -eq 'exe') {
        $commandText = Expand-Tokens $step.command
        $arguments = '/d /s /c "' + $commandText + ' > "' + $log + '" 2>&1"'
    }
    elseif ($step.kind -eq 'ps') {
        $scriptPath = Join-Path $repo $step.script
        $argText = (@($step.args) | ForEach-Object { ConvertTo-PsLiteral (Expand-Tokens $_) }) -join ' '
        $commandText = "& ([WildcardPattern]::Escape('$($scriptPath.Replace("'", "''"))')) $argText"
        $inner = @(
            "Set-Location -LiteralPath '$($repo.Replace("'", "''"))'",
            "`$ProgressPreference = 'SilentlyContinue'",
            "`$global:LASTEXITCODE = 0",
            "try { $commandText; `$rc = `$LASTEXITCODE; if (`$null -eq `$rc) { `$rc = 0 } }",
            "catch { Write-Host ('STEP-THREW: ' + `$_); `$rc = 1 }",
            'exit $rc'
        ) -join "`n"
        # The wrapper goes to <S>\steps\<id>.ps1 (no brackets in that path) and runs with -File: an -EncodedCommand child writes its host output as CLIXML.
        $wrapper = Join-Path $S "steps\$($step.id).ps1"
        [IO.File]::WriteAllText($wrapper, $inner + "`n", (New-Object Text.UTF8Encoding($true)))
        $arguments = '/d /s /c "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $wrapper + '" > "' + $log + '" 2>&1"'
    }
    else { throw "Step $($step.id) has an unknown kind '$($step.kind)'." }

    $envText = (@($step.env.PSObject.Properties) | ForEach-Object { "$($_.Name)=$(Expand-Tokens ([string]$_.Value))" }) -join '; '
    $cwd = Join-Path $repo $step.cwd
    [IO.File]::WriteAllText((Join-Path $S "steps\$($step.id).cmd.txt"), ("cwd: $cwd`nenv: $envText`ncommand: $commandText`n"), $utf8)
    Write-Host ("[{0}] {1} {2}: {3}" -f (Get-Date -Format 'HH:mm:ss'), $step.id, $step.component, $commandText)
    if ($DryRun) { continue }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'cmd.exe'
    $psi.Arguments = $arguments
    $psi.WorkingDirectory = $cwd
    $psi.UseShellExecute = $false
    foreach ($name in 'ALV_E2E_BROWSER', 'PLAYWRIGHT_JSON_OUTPUT_NAME') { $psi.EnvironmentVariables.Remove($name) }
    foreach ($p in @($step.env.PSObject.Properties)) { $psi.EnvironmentVariables[$p.Name] = Expand-Tokens ([string]$p.Value) }
    $started = Get-Date
    $proc = [System.Diagnostics.Process]::Start($psi)
    $capSeconds = [double]$step.capMinutes * 60
    $graceSeconds = [double]$(if ($step.graceMinutes) { $step.graceMinutes } else { 0 }) * 60
    $incomplete = $false
    while (-not $proc.WaitForExit(2000)) {
        if (((Get-Date) - $started).TotalSeconds -gt ($capSeconds + $graceSeconds)) {
            Write-Warning "$($step.id) passed its cap ($($step.capMinutes) min + $($graceSeconds / 60) min); stopping the process tree it started (PID $($proc.Id))."
            & taskkill.exe /T /F /PID $proc.Id | Out-Null
            [void]$proc.WaitForExit(30000)
            $incomplete = $true
            break
        }
    }
    $exit = $(if ($incomplete) { -1 } else { $proc.ExitCode })
    $ended = Get-Date
    $verdictFile = Join-Path $S "verdicts\$($step.id).json"
    $evalArgs = @((Join-Path $repo 'scripts\stage2\Evaluate-Stage2.mjs'), 'step', '--plan', $Plan, '--step', $step.id, '--out', $S, '--exit', "$exit", '--candidate', $Candidate, '--write', $verdictFile)
    if ($LeakBaseline) { $evalArgs += @('--leak-baseline', $LeakBaseline, '--first-window', $FirstWindowFolder) }
    $ErrorActionPreference = 'Continue'
    $evalOut = & node @evalArgs 2>&1
    $evalExit = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    $verdict = $(if ($incomplete) { 'INCOMPLETE' } elseif ($evalExit -eq 0) { 'PASS' } else { 'FAIL' })
    $record = [ordered]@{
        stepId = $step.id; component = $step.component; startedUtc = $started.ToUniversalTime().ToString('o'); endedUtc = $ended.ToUniversalTime().ToString('o')
        durationSeconds = [math]::Round(($ended - $started).TotalSeconds, 1); estimateMinutes = $step.estimateMinutes; capMinutes = $step.capMinutes
        exitCode = $exit; incomplete = $incomplete; verdict = $verdict; evaluator = ($evalOut -join "`n")
    }
    Write-Jsonl (Join-Path $S 'steps.jsonl') $record
    Write-Host ("[{0}] {1} {2} exit {3} in {4} s: {5}" -f (Get-Date -Format 'HH:mm:ss'), $step.id, $verdict, $exit, $record.durationSeconds, ($evalOut | Select-Object -Last 1))
    if ($verdict -ne 'PASS') { $stopped = $step.id; break }
}

$final = [ordered]@{ window = $Window; run = $run; dryRun = [bool]$DryRun; endedUtc = (Get-Date).ToUniversalTime().ToString('o'); stoppedAt = $stopped }
if (-not $DryRun) {
    $ErrorActionPreference = 'Continue'
    $wOut = & node (Join-Path $repo 'scripts\stage2\Evaluate-Stage2.mjs') window --plan $Plan --window "$Window" --out $S 2>&1
    $wExit = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    $final.verdict = $(if ($wExit -eq 0 -and -not $stopped) { 'PASS' } else { 'FAIL' })
    $final.evaluator = ($wOut -join "`n")
}
[IO.File]::WriteAllText((Join-Path $S 'window-verdict.json'), ($final | ConvertTo-Json -Depth 4) + "`n", $utf8)
Write-Host ("Window {0} {1}{2}. Evidence: {3}" -f $Window, $(if ($DryRun) { 'DRY RUN (nothing ran)' } else { $final.verdict }), $(if ($stopped) { " (stopped at $stopped)" } else { '' }), $S)
exit $(if ($DryRun -or $final.verdict -eq 'PASS') { 0 } else { 1 })
