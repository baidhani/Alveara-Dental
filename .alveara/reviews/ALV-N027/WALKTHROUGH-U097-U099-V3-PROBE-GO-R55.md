# ALV-N027 U-097–U-099 V3 probe Go — R55

Date: 2026-12-07
Decision: approve the two exit-code probes in sequence. Hold V3.

## Reviewed

- `v3.sh` SHA-256 `7598830b7412aaba2005e94d97265c6dbb9beb700a121e47310f68fa958818bd`.
- `v3-test5-run.ps1` SHA-256 `12eff0410b64435d5be5f2ee22d4919202f19422092fd226b1296b6f8a4880c3`, unchanged from R54.
- The driver now exits 85 on `DISAGREES`; it preserves exit 7 or 0 only after all three checks agree. Both proposed output folders, `v3-probe7` and `v3-probe0`, are absent at review time.

## Authorized run

1. Run `bash v3.sh probe 7 <fresh v3-probe7 folder>` once. Require exactly one `LASTEXITCODE=7` marker, logged child code 7, outer code 7, and `AGREES`. Exit 7 is expected for this probe. Stop and report if any condition differs.
2. Only if probe 7 agrees, run `bash v3.sh probe 0 <fresh v3-probe0 folder>` once. Require exactly one `LASTEXITCODE=0` marker, logged child code 0, outer code 0, and `AGREES`. Stop and report if any condition differs.

Save the full probe outputs and hashes for result review. This Go covers only the harmless probes. It does not authorize the diagnostic browser run V3, a commit, or a BR-7 rerun.

