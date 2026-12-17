# Driver self-test: a script that throws. The driver must record exit 1 and STEP-THREW, never exit 0.
param([string]$Message = 'deliberate self-test failure')
Write-Host 'about to throw'
throw $Message
