# Driver self-test: a script that succeeds and echoes its arguments (proves argument passing through the encoded launch).
param([string]$Text)
Write-Host "pass.ps1 got: $Text"
