# ALV-N027 owner walkthrough: start attempt 2 (STOPPED, failed at launch)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-06 (attempt at 10:27:19 local)
- **Authority:** start Go R22 (`65ee68f7…cdae`), one start only. Failure and launch review R23 (`97579f71…ab743`): stop, no third start yet.
- **Script named in the launch:** `scripts/Start-OwnerWalkthrough.ps1` as committed in `cf1c796` (with the R20 `Test-PathInside` fix).
- **Result:** **failed, exit code 1, after 0 s. The script body never ran. Nothing was created. No setup token was issued.** Kept as a stopped attempt; not a pass and not "unexecuted".

## What ran

1. **Prechecks, all as required** (`prechecks.txt`): HEAD `cf1c796`; the three expected working-tree entries; the 72 `Test-Data/` files matching the frozen inventory; residue `1 0 0`; no owner-walkthrough folder; no owner database files; ports 5072 and 5173 free.
2. **The start, once, with the same `-File` invocation R22 named:** `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-OwnerWalkthrough.ps1`, all output to `start.log`; exit code in `start.exit.txt`.
3. **After the failure, read-only** (`after-failure.txt`): no `AlveraWalk_*` database (residue `1 0 0`); no folder `C:\.alvera-data\Test-Data\Temp\owner-walkthrough`; no `AlveraWalk_owner_*` database file; ports free; HEAD and tree unchanged; the 72 `Test-Data/` files unchanged. Nothing was retried or cleaned up by hand.

## Observed cause (supersedes the cause statement in `start-attempt-1/ATTEMPT_NOTE.md`)

- Windows PowerShell 5.1 `-File` fails **at startup** when a folder in the script's own path is an **invalid** wildcard pattern. `[Alveara-Dental]` is invalid because its range `a-D` runs backwards. The error names only that folder, as both attempts' logs do, and exits 1 before any script line runs.
- **Harmless probes** (`launch-probe.log`, scripts `probe.ps1` and its copies): a one-line script in `probe-[Alveara-Dental]\` fails with the same error under `-File` by relative path (P6), absolute path (P7) and from a working folder with no brackets (P9). The same script runs with `-Command` + `Set-Location -LiteralPath` + `&` (P10). A folder named `[bracket]` (a *valid* pattern) does not reproduce it (P4-P5), which is why the R19-stage probes missed it.
- **Preflight probe** (`probe-preflight.ps1`, `probe-preflight.log`): runs only lines 1-52 of the committed start script in-process (the two helper loads and the refusal checks; nothing is created there). Result: passed. It is not a full start test.
- **Attempt 1 had the same cause.** Its log shows the same folder-only error. The statement in `start-attempt-1/ATTEMPT_NOTE.md` that "the script did run" and failed at the line-42 `-like` check, and its "correction" of the agent's first report, are **wrong**. That file is left unchanged; this note supersedes its cause statement (R23).

## The `-like` defect is separate

- The old `-like` containment checks (lines 41-42 before `cf1c796`) were a real defect: evaluated on its own, the old expression throws a different, full-path pattern error (`start-attempt-1/check-pathinside.log`). It would have stopped the script at the same preflight once a launch got past startup.
- It was **not** the observed cause of attempt 1 or 2. The R20 fix (`Test-PathInside`) remains correct and needed.

## The launch for a future attempt (R23 item 2; not yet authorised)

Outer shell Windows PowerShell 5.1; the child command is in **outer single quotes** (inner quotes doubled), so `$LASTEXITCODE` reaches the child literally:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command 'Set-Location -LiteralPath ''C:\Users\firas\Documents\AI-Project-[Alveara-Dental]''; & ''.\scripts\Start-OwnerWalkthrough.ps1''; exit $LASTEXITCODE'
```

**Exit-code probes (R23 item 3)**, scratchpad scripts only, in `exitprobe-[Alveara-Dental]\` (each prints the command line it received, then exits):

| Log | Wrapper | Child received | Probe exit | Wrapper exit (in log) |
|---|---|---|---|---|
| `exitprobe-7.log` | outer single quotes | `...; exit $LASTEXITCODE` | 7 | **7** |
| `exitprobe-0.log` | outer single quotes | `...; exit $LASTEXITCODE` | 0 | **0** |
| `exitprobe-neg.log` | negative control, outer **double** quotes | `...; exit 0` (expanded by the outer shell) | 7 | **0 (wrong)** |

The negative control shows the defect R23 warned of: an outer double-quoted command loses the child's exit code.

## Files

| File | What | Source SHA-256 | Staged-blob SHA-256 |
|---|---|---|---|
| `prechecks.txt` | prechecks before the attempt | `8c438311584f394efbaf601bd0340103ea372c118957581c4ebaf30259aa0563` | `c7b39fcd76fdf2f95087e670e2d6653c81ea84166653bdbce34ddbcca8326c1b` |
| `start.log` | the start's full output | `99e4782c51aa74160dc9a56eadea411b1099a0b84bc1b844d46560fd42b30883` | `75c08789840f3773f0b4cc9ba66ee9913c54caacb8cae20c94628030383bf0f8` |
| `start.exit.txt` | exit code 1, 0 s | `2bb6fef98bc3653017f77e6ff76ba292171d4044d973143053edce76f45ca55a` | `cbded64230d16ee257cbd1083867a99eebdef71906b3ce49e622f02285617825` |
| `after-failure.txt` | residue checks after the failure | `20340f69b91fb3204718470148d491fed2474699bed920c3f7136e0162b3fea5` | `20340f69b91fb3204718470148d491fed2474699bed920c3f7136e0162b3fea5` |
| `probe.ps1` | one-line launch probe | `e10c93e012780e5bfcffc101f4d4e087b1857d62454767601f1246014262527f` | `e10c93e012780e5bfcffc101f4d4e087b1857d62454767601f1246014262527f` |
| `probe-[Alveara-Dental]/probe.ps1` | identical copy (invalid-pattern folder) | `e10c93e012780e5bfcffc101f4d4e087b1857d62454767601f1246014262527f` | `e10c93e012780e5bfcffc101f4d4e087b1857d62454767601f1246014262527f` |
| `probe-[bracket]/probe.ps1` | identical copy (valid-pattern folder) | `e10c93e012780e5bfcffc101f4d4e087b1857d62454767601f1246014262527f` | `e10c93e012780e5bfcffc101f4d4e087b1857d62454767601f1246014262527f` |
| `launch-probe.log` | probes P1-P10 | `e58ee2e30b1a19498b94d41d5f6281681bf28cfabe7b0459cfc31470aa47bb2a` | `62269f69afd2337233ded764e51bca620b659e5d1c8dc7086b14ec45f11524d9` |
| `probe-preflight.ps1` | preflight-only probe | `960c83e9a4353b615e944d76b24237082130802d045416400e7e52e2d6c71638` | `960c83e9a4353b615e944d76b24237082130802d045416400e7e52e2d6c71638` |
| `probe-preflight.log` | its output | `1d7dceddac4e1b1b683bfbc7c9640ffa8363309c693bfff523b79b25b06a27c5` | `5d9b2542f6209a410bf2516be667bf9cbb174e788fb1b77e622a68223cb44080` |
| `exitprobe-[Alveara-Dental]/exit0.ps1` | exit-0 probe | `136b41fce0e6566d6e5676578a69d33f15d7bc6449faabffc2f4a046b762bed9` | `136b41fce0e6566d6e5676578a69d33f15d7bc6449faabffc2f4a046b762bed9` |
| `exitprobe-[Alveara-Dental]/exit7.ps1` | exit-7 probe | `a76832b0cf28ac615cebf6d3beef19d6532bee250412f4597848721aa86d83b5` | `a76832b0cf28ac615cebf6d3beef19d6532bee250412f4597848721aa86d83b5` |
| `exitprobe-7.log` | wrapper probe, exit 7 | `972109f0bf512d84ecd481065e5bf56c7e317ef70a277f16afdfb8f3f55cb1a8` | `16a071878ccd74e0e510f037e7a0c50c7ddedcc26c3dcffbb53a822864d4f5eb` |
| `exitprobe-0.log` | wrapper probe, exit 0 | `217aea4792c03d285419831bafe4ba3b3e93411efef0c239bc2ff431c5715356` | `4425139609602c61a3b1d20c803569c6414f39e75624769ebdadbdc7be172fad` |
| `exitprobe-neg.log` | negative control (outer double quotes) | `716a70cb8e627c6931c0bf00a21c314ca0e801fbd407fc9e8c930fbfed3f2b53` | `7e452db4805f9ebd5526432746986d05fbf206fc277be41089187c7131ebb1be` |

- Copies are byte-identical to the sources in the agent's scratchpad (`walk-start2\`).
- Files with CR bytes are stored LF-normalised in git (`core.autocrlf=true`); both hashes are listed above (equal where the file has no CR byte). This note itself is recorded by its post-commit blob hash.
- No secret, password, token or patient data is in any file.
