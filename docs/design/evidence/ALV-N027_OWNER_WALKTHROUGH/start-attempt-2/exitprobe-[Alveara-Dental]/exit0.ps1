# R23 harmless exit-code probe: prints its own process command line, then exits 0. Creates, starts and changes nothing.
"child command line: $([Environment]::CommandLine)"
"probe ran; PWD=$((Get-Location).ProviderPath); exiting 0"
exit 0
