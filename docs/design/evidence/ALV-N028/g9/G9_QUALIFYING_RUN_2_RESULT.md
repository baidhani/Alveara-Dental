# ALV-N028 preflight G9 - qualifying run 2 result (submitted for independent review)

Session CC-20261123-q4vn, 2026-12-13. Owner approval: corrected launch command, once, from `ef5568e`.

## Launch-failure evidence (not a run result)

The first launch (`powershell -File .\scripts\Invoke-AccumulatedChain.ps1` from the bracketed repo folder) exited within seconds: "The specified wildcard character pattern is not valid: AI-Project-[Alveara-Dental]". A child `powershell.exe` started from the bracketed folder does not get it as its location. No run folder and no chain database were created; nothing executed. Owner ruling: retained as launch-failure evidence, not counted as a regression result.

## Qualifying run 2

- Command (in-process, owner-approved): `Set-Location -LiteralPath '<repo>'` then `& ([WildcardPattern]::Escape('<repo>\scripts\Invoke-AccumulatedChain.ps1'))`; no -OnlyStage, no resume, no -RequireNoBlocking. Run once.
- Run id `273329a3499746bcb375f433ffeb1d06`, label FRESH, 26.4 min, exit 0.
- Tree: clean at `ef5568ea97fd62811900f76beb28c2be82288456` (code identical to the run-75 commit 38a9ff6; the difference is documentation only).
- Client: production build, identity `client-build.json`: buildSha256 `c3f0db4ff8f0a3e24d82b699c3b7999087af4c5fb005dc8773b8b6cafb2a888d`, 11 files, vite 8.3.1, commit ef5568e.
- Verdict (evidence.json counts): **PASS 209, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0**; Playwright 193 passed.
- Manifest check: mode FULL, sha `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250`, problems [].
- SCRIPTS: 9 of 9 tests passed (expected 9).
- 14.e (catalogue-seeded) and 14.f: PASS; scan-14ef.jsonl 193 step records, 0 with a failed 14.e or 14.f.
- E10, CHECKPOINT, RESTORE, CLEAN: PASS.
- Register `docs/stabilization/TRACKED_EXCEPTIONS.json` sha `6a11609e7411d26b8024d6c95d243f1ab4a123a3c26ceca7c739e6b7d333ce72`, 22 OPEN (unchanged). No exception closed.
- Evidence kept in `C:\.alvera-data\Test-Data\Temp\chain-output\273329a3499746bcb375f433ffeb1d06` (evidence.json, runner-steps.json, scan-14ef.jsonl, client-build.json, playwright-report.json, stage-14-evidence.json, checkpoint/restore records). Evidence scanned for tokens and credentials: none found.
- Qualifying run 1 `2c6da8e7` (failed, U-096) preserved unchanged.

Next: independent review of this result before any blocking exception is closed. Push on hold.
