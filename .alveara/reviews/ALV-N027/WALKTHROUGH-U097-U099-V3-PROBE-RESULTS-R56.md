# ALV-N027 U-097–U-099 V3 probe results — R56

Date: 2026-12-07
Decision: both R55 probes passed; V3 remains on hold for its separate Go.

## Execution and results

The reviewed scripts matched their R55 hashes before execution: `v3.sh` `7598830b7412aaba2005e94d97265c6dbb9beb700a121e47310f68fa958818bd` and `v3-test5-run.ps1` `12eff0410b64435d5be5f2ee22d4919202f19422092fd226b1296b6f8a4880c3`. Both output folders were absent. Git Bash was launched via `C:\Program Files\Git\bin\bash.exe`.

| Probe | Marker in `runner.out.log` | Child code in `V3.log` | Outer code | Driver verdict | Error log |
| --- | --- | ---: | ---: | --- | --- |
| 7, run once | exactly one `LASTEXITCODE=7` | 7 | 7 | `AGREES` | empty |
| 0, run once after probe 7 passed | exactly one `LASTEXITCODE=0` | 0 | 0 | `AGREES` | empty |

The child-command log for each probe shows native `cmd.exe /c exit N`, the marker command after it, and the wrapper's `exit $LASTEXITCODE`. Neither probe created the temporary Playwright config. The repository remains at `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, with the same 13 status entries and the revision-4 spec hash `c3786028e80b259c117b4cced0d073d7a48ffb4f5889aa9abc31260d1097a646`.

## Saved output hashes

| Probe | File | SHA-256 |
| --- | --- | --- |
| 7 | `v3-probe7/runner.out.log` | `67fc6c194dfb29f0b7ff063c42f5a4834dc2bce4311ce26aaf420a01f59edac3` |
| 7 | `v3-probe7/V3.log` | `b35f41b45733fbc9e27728933178f352a4300a044ce9484472467b349716b026` |
| 0 | `v3-probe0/runner.out.log` | `1380fb769d8f25bc3115198069a7712c087474fd5fd5deacbdabcdaa448ba8bb` |
| 0 | `v3-probe0/V3.log` | `376c5f322fdc95ef583e8bf7dd5993c2883e286690f6c83d7aeeefbdb1998223` |

The error logs are empty (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`). No diagnostic browser run, database operation, commit or push was performed.

