# R28 harmless handle probe: starts ONE long-lived fake child (powershell Start-Sleep 300), writes its pid, and exits 7 - the shape of the
# start script (children keep running after it exits). Mode 'inherit' = the current form (UseShellExecute=$false, no redirection);
# mode 'shell' = the proposed form (UseShellExecute=$true, hidden window: no inherited handles). No product, database or port is used.
param([ValidateSet('inherit','shell')][string]$Mode)
$psi = New-Object System.Diagnostics.ProcessStartInfo 'powershell.exe', '-NoProfile -Command "Start-Sleep -Seconds 300"'
if ($Mode -eq 'inherit') { $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true }
else { $psi.UseShellExecute = $true; $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden }
$c = [System.Diagnostics.Process]::Start($psi)
"fake child pid $($c.Id) ($Mode)"
$c.Id | Set-Content -LiteralPath (Join-Path (Split-Path -Parent $PWD.ProviderPath) "child-$Mode.pid")
exit 7
