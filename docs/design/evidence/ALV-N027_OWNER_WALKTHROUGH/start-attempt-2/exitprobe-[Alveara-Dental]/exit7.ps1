# R23 harmless exit-code probe: prints its own process command line, then exits 7. Creates, starts and changes nothing.
"child command line: $([Environment]::CommandLine)"
"probe ran; PWD=$((Get-Location).ProviderPath); exiting 7"
exit 7
