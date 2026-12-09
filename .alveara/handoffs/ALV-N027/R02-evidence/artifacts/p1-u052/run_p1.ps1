$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath 'C:\Users\firas\Documents\AI-Project-[Alveara-Dental]\src\alveara-client'
$out = 'C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\n027pkg\p1'
$css = 'src\pages\MfaSettingsPage.css'
$log = Join-Path $out 'run_p1.log'
function Say($m) { $m | Tee-Object -Append -FilePath $log }

# 1. current code
$env:MFA_SPACING_OUT = Join-Path $out 'current'
$sw = [Diagnostics.Stopwatch]::StartNew()
npx playwright test e2e/mfa-page-spacing.spec.ts --project=desktop *> (Join-Path $out 'playwright-current2.log')
Say "current: playwright exit $LASTEXITCODE; $([int]$sw.Elapsed.TotalSeconds) s"

# 2. isolated negative control: the CSS without the two U-052 rules (the spacing before b4bba77); everything else, including the DK edit, untouched
$before = (Get-FileHash $css -Algorithm SHA256).Hash
Copy-Item $css (Join-Path $out 'MfaSettingsPage.css.backup')
$text = [IO.File]::ReadAllText((Resolve-Path $css))
$cut = $text.IndexOf('/* ALV-N027 (U-052)')
if ($cut -lt 0) { Say 'U-052 block not found; negative control not run'; exit 1 }
[IO.File]::WriteAllText((Resolve-Path $css), $text.Substring(0, $cut).TrimEnd() + "`n")
Say "negative control: CSS hash $before -> $((Get-FileHash $css -Algorithm SHA256).Hash)"
try {
  npm run build *> (Join-Path $out 'build-negative.log'); Say "negative build exit $LASTEXITCODE"
  $env:MFA_SPACING_OUT = Join-Path $out 'negative'
  $sw.Restart()
  npx playwright test e2e/mfa-page-spacing.spec.ts --project=desktop *> (Join-Path $out 'playwright-negative.log')
  Say "negative: playwright exit $LASTEXITCODE (expected non-zero); $([int]$sw.Elapsed.TotalSeconds) s"
}
finally {
  Copy-Item (Join-Path $out 'MfaSettingsPage.css.backup') $css -Force
  $after = (Get-FileHash $css -Algorithm SHA256).Hash
  Say "restored: CSS hash $after (equal to before: $($after -eq $before))"
  npm run build *> (Join-Path $out 'build-restored.log'); Say "restored build exit $LASTEXITCODE"
}
