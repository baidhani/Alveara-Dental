<#
.SYNOPSIS
  ALV-N027 owner walkthrough: the shared session rules for Start-OwnerWalkthrough.ps1, Show-OwnerSetupToken.ps1 and Stop-OwnerWalkthrough.ps1.
.DESCRIPTION
  Dot-sourced after DevEnvironment.ps1. One place for: the session's expected names and paths (derived from the 8-hex id only), the reparse-point and
  containment checks, the API settings (so the token command and the API always get the same ones), session validation, and the verified teardown.
  Nothing here prints or handles a secret.
#>

$script:WalkTestData = [IO.Path]::GetFullPath((Join-Path $DataRoot 'Test-Data'))
$script:WalkParent   = [IO.Path]::GetFullPath((Join-Path $script:WalkTestData 'Temp\owner-walkthrough'))
$script:WalkDbDir    = [IO.Path]::GetFullPath((Join-Path $script:WalkTestData 'Database'))
$script:WalkApiUrl   = 'http://127.0.0.1:5072'
$script:WalkClientUrl = 'http://localhost:5173'

# The expected resources of session <id>, derived from the id alone (never from a session file's own paths).
function Get-WalkExpected([string]$Id) {
    if ($Id -cnotmatch '^[0-9a-f]{8}$') { throw "Invalid session id '$Id'." }
    $db = "AlveraWalk_owner_$Id"
    if ($db -eq $DevDatabaseName) { throw 'Refusing: the session database would be the dev database.' }
    return [pscustomobject]@{
        Id = $Id; Database = $db
        Root = [IO.Path]::GetFullPath((Join-Path $script:WalkParent $Id))
        File = [IO.Path]::GetFullPath((Join-Path $script:WalkParent "$Id\session.json"))
        DbFiles = @([IO.Path]::GetFullPath((Join-Path $script:WalkDbDir "$db.mdf")), [IO.Path]::GetFullPath((Join-Path $script:WalkDbDir "${db}_log.ldf")))
    }
}

# True if $Path is $Root itself or lies under $Root + '\'. Plain ordinal, case-insensitive string comparison of the canonical full paths: no
# wildcard syntax (a '[' in a path is an ordinary character; R19), and a sibling sharing the prefix (e.g. ...\Dev-Data2) is NOT inside.
function Test-PathInside([string]$Path, [string]$Root) {
    $p = [IO.Path]::GetFullPath($Path).TrimEnd('\')
    $r = [IO.Path]::GetFullPath($Root).TrimEnd('\')
    return ([string]::Equals($p, $r, [StringComparison]::OrdinalIgnoreCase) -or $p.StartsWith($r + '\', [StringComparison]::OrdinalIgnoreCase))
}

# Throws if $Path, or any existing ancestor of it up to and including the data root, is a reparse point (junction or symbolic link).
function Assert-NoReparseOnPath([string]$Path) {
    $stop = [IO.Path]::GetFullPath($DataRoot).TrimEnd('\')
    $p = [IO.Path]::GetFullPath($Path).TrimEnd('\')
    while ($p) {
        if (Test-Path -LiteralPath $p) {
            $item = Get-Item -LiteralPath $p -Force
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing: $p is a reparse point (junction or link)." }
        }
        if ($p -ieq $stop) { return }
        $parent = [IO.Path]::GetDirectoryName($p)
        if (-not $parent -or $parent -eq $p) { throw "Refusing: $Path is not under the data root $stop." }
        $p = $parent.TrimEnd('\')
    }
}

# Throws unless $Path is exactly this session's folder: <data root>\Test-Data\Temp\owner-walkthrough\<id>, a direct child of that parent.
function Assert-SessionRoot([string]$Path, [string]$Id) {
    $exp = Get-WalkExpected $Id
    $full = [IO.Path]::GetFullPath($Path).TrimEnd('\')
    if ($full -ne $exp.Root) { throw "Refusing: '$full' is not the session folder '$($exp.Root)'." }
    if ([IO.Path]::GetDirectoryName($full) -ne $script:WalkParent) { throw "Refusing: '$full' is not directly inside '$script:WalkParent'." }
    Assert-NoReparseOnPath $full
}

# Throws if anything inside $Root is a reparse point; never descends into one.
function Assert-NoReparseInside([string]$Root) {
    $stack = New-Object System.Collections.Stack
    $stack.Push($Root)
    while ($stack.Count -gt 0) {
        $dir = $stack.Pop()
        foreach ($entry in [IO.Directory]::EnumerateFileSystemEntries($dir)) {
            $attr = [IO.File]::GetAttributes($entry)
            if ($attr -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing: $entry inside the session folder is a reparse point." }
            if ($attr -band [IO.FileAttributes]::Directory) { $stack.Push($entry) }
        }
    }
}

# The API's settings for session <id>. The token command and the API are both started with exactly these.
function Get-WalkApiSettings([string]$Id) {
    $exp = Get-WalkExpected $Id
    $pdfEngine = Join-Path $script:WalkTestData 'PdfEngine'
    return [ordered]@{
        'ConnectionStrings__Alveara' = "Server=$SqlServer;Database=$($exp.Database);Trusted_Connection=True;TrustServerCertificate=True"
        'StorageRoot'                = Join-Path $exp.Root 'Storage'
        'DataProtectionKeysPath'     = Join-Path $exp.Root 'Keys'
        'Backup__Root'               = Join-Path $exp.Root 'Backup'
        'Pdf__EngineDirectory'       = $pdfEngine
        'Pdf__FontDirectory'         = Join-Path $pdfEngine 'fonts'
        'Pdf__WorkDirectory'         = Join-Path $exp.Root 'PdfWork'
        'SetupPageUrl'               = "$script:WalkClientUrl/setup"
        'ASPNETCORE_ENVIRONMENT'     = 'Development'
        'ASPNETCORE_URLS'            = $script:WalkApiUrl
    }
}

function New-WalkApiStartInfo([string]$Id, [string]$ApiDll, [string]$Arguments) {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = 'dotnet'; $psi.Arguments = $Arguments; $psi.WorkingDirectory = Split-Path -Parent $ApiDll
    $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
    $settings = Get-WalkApiSettings $Id
    foreach ($k in $settings.Keys) { $psi.EnvironmentVariables[$k] = $settings[$k] }
    $psi.EnvironmentVariables.Remove('TestSupport__Enabled')   # the product API has no test-support routes; nothing switches them on
    return $psi
}

function Get-ProcessRecord([System.Diagnostics.Process]$Process) {
    return [ordered]@{ pid = $Process.Id; startTime = $Process.StartTime.ToString('o'); name = $Process.ProcessName }
}

function Save-WalkSession($Session) {
    $exp = Get-WalkExpected $Session.id
    Assert-SessionRoot $exp.Root $Session.id
    $Session | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $exp.File -Encoding utf8
}

# Reads and validates a session file. Throws, having done nothing, if any recorded value is not this session's.
function Read-WalkSession([string]$SessionFile) {
    $file = [IO.Path]::GetFullPath($SessionFile)
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "No session file at $file." }
    $s = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
    $exp = Get-WalkExpected ([string]$s.id)
    if ($file -ne $exp.File) { throw "The session file is not $($exp.File). Nothing was done." }
    Assert-SessionRoot ([IO.Path]::GetDirectoryName($file)) $exp.Id
    if ($s.database -cne $exp.Database) { throw "The recorded database '$($s.database)' is not this session's ($($exp.Database)). Nothing was done." }
    if ($s.sqlServer -ne $SqlServer) { throw "The recorded SQL Server '$($s.sqlServer)' is not the configured one '$SqlServer'. Nothing was done." }
    if ([IO.Path]::GetFullPath([string]$s.sessionRoot) -ne $exp.Root) { throw "The recorded session folder is not $($exp.Root). Nothing was done." }
    if (((@($s.databaseFiles) | ForEach-Object { [IO.Path]::GetFullPath([string]$_) }) -join '|') -ne ($exp.DbFiles -join '|')) { throw "The recorded database files are not this session's. Nothing was done." }
    return $s
}

# $null if the recorded process is gone; the live process if it is the recorded one; throws if the id now belongs to another process.
function Get-RecordedProcess($Record) {
    if (-not $Record) { return $null }
    $p = Get-Process -Id ([int]$Record.pid) -ErrorAction SilentlyContinue
    if (-not $p) { return $null }
    if ($p.ProcessName -ne $Record.name -or $p.StartTime.ToString('o') -ne $Record.startTime) { throw "Process $($Record.pid) is not the recorded $($Record.name) started $($Record.startTime) (the id was reused)." }
    return $p
}

# The server's files for $Database (empty if it does not exist).
function Get-ServerDbFiles([string]$Database) {
    return @(Invoke-DevSql "SET NOCOUNT ON; SELECT physical_name FROM sys.master_files WHERE database_id = DB_ID(N'$Database') ORDER BY file_id" | Where-Object { $_ -and "$_".Trim() } | ForEach-Object { [IO.Path]::GetFullPath("$_".Trim()) })
}

function Test-DbExists([string]$Database) {
    $r = (Invoke-DevSql "SET NOCOUNT ON; SELECT CASE WHEN DB_ID(N'$Database') IS NULL THEN 0 ELSE 1 END" | Select-Object -First 1)
    return ("$r".Trim() -eq '1')
}

function Get-WalkResidue {
    return ("$(Invoke-DevSql "SET NOCOUNT ON; SELECT CONCAT(SUM(CASE WHEN name LIKE 'AlveraTest[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraWalk[_]%' THEN 1 ELSE 0 END),' ',SUM(CASE WHEN name LIKE 'AlveraChain%' THEN 1 ELSE 0 END)) FROM sys.databases" | Select-Object -First 1)").Trim()
}

<#
  The verified teardown of session <id>, in three steps; each runs only if the one before succeeded.
    1. Each recorded process (identity checked) is stopped with its children; taskkill's exit code is checked and the process must then be gone
       (polled for up to 15 s). A non-zero exit code with the process already gone is reported and accepted (it had exited by itself).
       Ports 5072 and 5173 must then be free (the client's node child holds 5173).
    2. The database, looked up by its exact name on the server whatever any flag says: if it exists, its files must be exactly the two expected
       paths, then it is dropped and DB_ID must then be empty.
    3. The session folder: exact path, not a reparse point, nothing inside a reparse point; then deleted, and it must then be gone.
       Step 3 runs only if steps 1 and 2 left nothing behind, database files on disk included (R15).
  Returns @{ Clean = $true|$false; Remaining = @(...) }. On a failure in step 1 or 2 the folder and its session.json are not touched. Only a
  failure inside step 3 itself (the delete) can leave a partly deleted folder; session.json is then deleted last, so it survives unless the
  final removal of the folder itself is what failed.
#>
function Invoke-WalkTeardown($Session) {
    $exp = Get-WalkExpected ([string]$Session.id)
    $remaining = New-Object System.Collections.Generic.List[string]

    # 1. processes
    foreach ($rec in @($Session.client, $Session.api)) {
        if (-not $rec) { continue }
        try { $p = Get-RecordedProcess $rec } catch { $remaining.Add("process $($rec.pid): $($_.Exception.Message) It was not stopped."); continue }
        if (-not $p) { Write-Host "Process $($rec.pid) ($($rec.name)) is not running."; continue }
        $ErrorActionPreference = 'Continue'
        & taskkill.exe /T /F /PID $p.Id 2>&1 | Out-Null
        $kx = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        $gone = $false
        for ($i = 0; $i -lt 30 -and -not $gone; $i++) { try { $gone = -not (Get-RecordedProcess $rec) } catch { $gone = $true }; if (-not $gone) { Start-Sleep -Milliseconds 500 } }
        if (-not $gone) { $remaining.Add("process $($rec.pid) ($($rec.name)) is still running (taskkill exit $kx)."); continue }
        if ($kx -ne 0) { Write-Host "taskkill exited $kx for $($rec.pid), but the process is gone (it had exited by itself)." }
        else { Write-Host "Stopped $($rec.name) $($rec.pid) and its child processes; confirmed gone." }
    }
    if ($remaining.Count -eq 0) {
        foreach ($port in 5072, 5173) {
            $free = $false
            for ($i = 0; $i -lt 20 -and -not $free; $i++) { $free = -not (Test-PortInUse $port); if (-not $free) { Start-Sleep -Milliseconds 500 } }
            if (-not $free) { $remaining.Add("port $port is still listening after the processes stopped.") }
        }
    }
    if ($remaining.Count -gt 0) { $remaining.Add("database $($exp.Database) and folder $($exp.Root) were NOT touched, because a process step failed."); return @{ Clean = $false; Remaining = $remaining.ToArray() } }

    # 2. database
    try {
        if (Test-DbExists $exp.Database) {
            $onServer = Get-ServerDbFiles $exp.Database
            if (($onServer -join '|') -ne ($exp.DbFiles -join '|')) { throw "the server's files for $($exp.Database) ($($onServer -join ', ')) are not the expected ones; not dropped." }
            Invoke-DevSql "ALTER DATABASE [$($exp.Database)] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$($exp.Database)];" | Out-Null
            if (Test-DbExists $exp.Database) { throw "$($exp.Database) still exists after DROP." }
            Write-Host "Database $($exp.Database) dropped; confirmed gone."
        } else { Write-Host "Database $($exp.Database) does not exist." }
    } catch { $remaining.Add("database $($exp.Database): $($_.Exception.Message)"); $remaining.Add("folder $($exp.Root) was NOT touched, because the database step failed."); return @{ Clean = $false; Remaining = $remaining.ToArray() } }
    foreach ($f in $exp.DbFiles) { if (Test-Path -LiteralPath $f) { $remaining.Add("database file $f is still on disk.") } }
    if ($remaining.Count -gt 0) { $remaining.Add("folder $($exp.Root) and its session.json were NOT touched, because database files remain (R15)."); return @{ Clean = $false; Remaining = $remaining.ToArray() } }

    # 3. folder
    try {
        if (Test-Path -LiteralPath $exp.Root) {
            Assert-SessionRoot $exp.Root $exp.Id
            Assert-NoReparseInside $exp.Root
            # everything except session.json first, so a failed delete still leaves the session file for recovery; then the rest
            Get-ChildItem -LiteralPath $exp.Root -Force | Where-Object { $_.FullName -ne $exp.File } | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force }
            Remove-Item -LiteralPath $exp.Root -Recurse -Force
            if (Test-Path -LiteralPath $exp.Root) { throw 'it still exists after the delete.' }
            Write-Host "Session folder $($exp.Root) deleted; confirmed gone."
        } else { Write-Host "Session folder $($exp.Root) does not exist." }
    } catch { $remaining.Add("folder $($exp.Root): $($_.Exception.Message)") }

    return @{ Clean = ($remaining.Count -eq 0); Remaining = $remaining.ToArray() }
}
