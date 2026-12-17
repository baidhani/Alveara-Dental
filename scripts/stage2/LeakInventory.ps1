<#
.SYNOPSIS
  ALV-N028 Stage 2 (contract component S2-L): read-only inventory of test-owned resources, written as JSON with concrete identities.
.DESCRIPTION
  Lists, without changing anything:
    - template backups and other files directly in Test-Data\Temp (name, length, last write time UTC);
    - databases named AlveraTest_%, AlveraTemplate_%, AlveraWalk_%, AlveraChain_%, AlveraRehearsal_% on the test instance (name, create date UTC);
    - server logins whose names start with alvera and contain test, or start with AlveraTest (name);
    - folders under Test-Data\Temp, one level, and the run folders inside walkthrough-output and chain-output (relative path).
  The Stage 2 evaluator compares two inventories by identity (Evaluate-Stage2.mjs leak). It never deletes anything and never touches Dev-Data or AlveraDev.
.EXAMPLE
  & ([WildcardPattern]::Escape("$repo\scripts\stage2\LeakInventory.ps1")) -Out C:\.alvera-data\Test-Data\Temp\alv-n028-stage2\<run>\leak-before.json
#>
[CmdletBinding()]
param([Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z]:\\[^*?"<>|]+\.json$')][string]$Out)

$ErrorActionPreference = 'Stop'
. ([WildcardPattern]::Escape("$PSScriptRoot\..\DevEnvironment.ps1"))
if (Test-Path -LiteralPath $Out) { throw "The inventory $Out already exists; each inventory needs a new path." }
$TestData = Join-Path $DataRoot 'Test-Data'
$temp = Join-Path $TestData 'Temp'

function Get-SqlRows([string]$Sql) {
    @(Invoke-DevSql $Sql | Where-Object { $_ -and $_.Trim() } | ForEach-Object { $_.Trim() })
}

$files = @(Get-ChildItem -LiteralPath $temp -File -Force | Sort-Object Name | ForEach-Object {
    [ordered]@{ name = $_.Name; length = $_.Length; lastWriteUtc = $_.LastWriteTimeUtc.ToString('o') } })
$folders = @(Get-ChildItem -LiteralPath $temp -Directory -Force | Sort-Object Name | ForEach-Object { $_.Name })
$runFolders = @(foreach ($parent in 'walkthrough-output', 'chain-output') {
    $p = Join-Path $temp $parent
    if (Test-Path -LiteralPath $p) { Get-ChildItem -LiteralPath $p -Directory -Force | Sort-Object Name | ForEach-Object { "$parent/$($_.Name)" } }
})
$databases = @(Get-SqlRows "SET NOCOUNT ON; SELECT name + '|' + CONVERT(varchar(33), create_date, 126) FROM sys.databases WHERE name LIKE 'AlveraTest[_]%' OR name LIKE 'AlveraTemplate[_]%' OR name LIKE 'AlveraWalk[_]%' OR name LIKE 'AlveraChain[_]%' OR name LIKE 'AlveraRehearsal[_]%' ORDER BY name" |
    ForEach-Object { $n, $c = $_ -split '\|', 2; [ordered]@{ name = $n; createDate = $c } })
$logins = @(Get-SqlRows "SET NOCOUNT ON; SELECT name FROM sys.server_principals WHERE (name LIKE 'alvera%test%' OR name LIKE 'AlveraTest%') ORDER BY name")

$inventory = [ordered]@{
    schema = 'alv-n028-leak-inventory/1'
    takenAtUtc = (Get-Date).ToUniversalTime().ToString('o')
    sqlServer = $SqlServer
    tempFolder = $temp
    files = $files
    folders = $folders
    runFolders = $runFolders
    databases = $databases
    logins = $logins
}
$json = $inventory | ConvertTo-Json -Depth 5
[IO.File]::WriteAllText($Out, $json + "`n", (New-Object Text.UTF8Encoding($false)))
Write-Host ("Inventory written: {0} files, {1} folders, {2} run folders, {3} databases, {4} logins -> {5}" -f $files.Count, $folders.Count, $runFolders.Count, $databases.Count, $logins.Count, $Out)
