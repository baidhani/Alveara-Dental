# R19 read-only check: defines ONLY Test-PathInside, taken from the working-copy OwnerWalkthroughSession.ps1 by AST; no other code runs.
# Pure string comparisons on canonical paths; nothing is created, read from disk or started.
$ErrorActionPreference = 'Stop'
$src = 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]\scripts\OwnerWalkthroughSession.ps1'
$t = $null; $e = $null
$ast = [System.Management.Automation.Language.Parser]::ParseInput([IO.File]::ReadAllText($src), [ref]$t, [ref]$e)
$fn = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Test-PathInside' }, $false) | Select-Object -First 1
. ([ScriptBlock]::Create($fn.Extent.Text))

$repo = 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]'
$dev  = 'C:\.alvera-data\Dev-Data'
$cases = @(
    @('repo root itself',                      $repo,                                       $repo, $true),
    @('repo root, trailing slash',             "$repo\",                                    $repo, $true),
    @('child of the bracketed repo',           "$repo\src\Alveara.Api",                     $repo, $true),
    @('child, other case',                     'c:\users\FIRAS\documents\ai-project-[alveara-dental]\scripts', $repo, $true),
    @('sibling sharing the prefix',            'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]2\x', $repo, $false),
    @('sibling without brackets (old wildcard would match)', 'C:\Users\firas\Documents\AI-Project-A\x', $repo, $false),
    @('walkthrough session folder vs repo',    'C:\.alvera-data\Test-Data\Temp\owner-walkthrough\0123abcd', $repo, $false),
    @('walkthrough database folder vs repo',   'C:\.alvera-data\Test-Data\Database',        $repo, $false),
    @('Dev-Data itself',                       $dev,                                        $dev,  $true),
    @('child of Dev-Data',                     "$dev\Storage",                              $dev,  $true),
    @('sibling Dev-Data2',                     'C:\.alvera-data\Dev-Data2',                 $dev,  $false),
    @('walkthrough session folder vs Dev-Data','C:\.alvera-data\Test-Data\Temp\owner-walkthrough\0123abcd', $dev, $false),
    @('dot-dot normalised into Dev-Data',      'C:\.alvera-data\Test-Data\..\Dev-Data\x',   $dev,  $true)
)
$fail = 0
foreach ($c in $cases) {
    $got = Test-PathInside $c[1] $c[2]
    $ok = ($got -eq $c[3]); if (-not $ok) { $fail++ }
    '{0,-5} expected={1,-5} got={2,-5} {3}' -f $(if ($ok) { 'PASS' } else { 'FAIL' }), $c[3], $got, $c[0]
}
# the R19 defect, reproduced without the script: the old -like form throws on the bracketed root
try { [void]("$repo\x" -like "$repo*"); 'old -like form: no error (unexpected)' } catch { "old -like form reproduces R19: $($_.Exception.Message)" }
"cases: $($cases.Count), failures: $fail"
exit $fail
