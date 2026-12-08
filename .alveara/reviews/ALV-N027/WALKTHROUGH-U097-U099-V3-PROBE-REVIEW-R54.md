# ALV-N027 U-097–U-099 V3 probe review — R54

Date: 2026-12-07
Decision: revision-4 spec lint accepted; probes held for one driver correction. V3 remains held.

## Reviewed evidence

- `V2d-oxlint-spec-rev4.log`, SHA-256 `dfbd5e029d874f5b039da9bf1ee47932f87fb9e2ec5418a4ac934c834a1558ac`: reports spec SHA-256 `c3786028e80b259c117b4cced0d073d7a48ffb4f5889aa9abc31260d1097a646`, no warnings or errors, exit 0.
- Revised `v3-test5-run.ps1`, SHA-256 `12eff0410b64435d5be5f2ee22d4919202f19422092fd226b1296b6f8a4880c3`.
- Revised `v3.sh`, SHA-256 `a3ea475debe231e57a3fb15cd126bbf7b7e6c56959937343bab107dbc41c82a0`.
- The code diff remains revision 4, SHA-256 `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84` as reported. Neither probe nor V3 has run.

## Finding

The helper now uses native `cmd.exe /c exit N`, prints a marker after it returns, and executes the wrapper's own `exit $LASTEXITCODE`. This addresses R53's probe flaw.

The Bash driver's probe branch checks the marker, child code and helper code, but ends with `exit $rc` whether it prints `AGREES` or `DISAGREES`. If the exit-0 probe has a missing marker or an incorrect logged child code while the helper returns 0, the branch prints `DISAGREES` and exits 0. A caller could treat that failed probe as successful. The stated stop-on-failure rule is therefore not enforced.

## Required correction

In the `probe` branch, keep `exit $rc` only when all three checks agree. On `DISAGREES`, exit with a distinct nonzero failure code, such as 94. Show the exact revised driver diff and hash. The helper need not change. After review of that correction, run probe 7 once and inspect its marker, logged child code and outer exit code before deciding whether to run probe 0. The diagnostic browser run V3 is still a separate decision after both probes pass.

