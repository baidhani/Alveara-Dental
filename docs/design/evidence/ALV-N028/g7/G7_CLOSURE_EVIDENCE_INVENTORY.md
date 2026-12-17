# ALV-N028 G7 closure: qualifying evidence inventory

Session CC-20261123-q4vn, 2026-12-13. Raw evidence of qualifying run 2 is retained privately and unchanged at `C:\.alvera-data\Test-Data\Temp\chain-output\273329a3499746bcb375f433ffeb1d06` (not committed: it is outside the repository and holds run artefacts such as traces). This file pins its exact hashes. The committed, sanitized copy `QUALIFYING_RUN_2_STEP_OUTCOMES.json` holds only run counts and per-step ids, outcomes, implementation SHA, clock mode and finding ids (no page text, names, URLs, tokens or credentials; checked by text search).

The independent review's hash table matches these values; it shows three of them with some upper-case hex letters (meta.json, playwright-report.json, runner-steps.json), which are the same values case-insensitively.

| File | SHA-256 |
|---|---|
| meta.json | 8c7066addd48baaa0e20acd5722590ba32948586c5b29ec6b99a8a98a039cfb4 |
| evidence.json | f0d7f419c961897e1fbebcd0edc58edb8c7ee549ce8538123d38434f41531d08 |
| playwright-report.json | b6a176dd98bbc515fad7218a27c3812a518923208d5febd03a53421d7dcdcbc6 |
| runner-steps.json | 071bdc7fdec9bef1e918cf74cf563e81a70619d74f9d63c802ba3b320499f653 |
| scan-14ef.jsonl | 582a2c7ff047bd398ea75bcfc2ec198de467b53702165dcc3212e2ddaeda3485 |
| client-build.json | f27d9d3e6a3be4760d921c4c0542237e9c44152ea30e80fe61569feb09231adb |
| stage-14-evidence.json | e87a89af8fdd848016ed0cfea6705106e391c2eefd8aaa8c9c4e69efe514e765 |
| restore-record.json | 5db3ece8c6911bc3b23cc1f2c627722fb63f599c605313e18fc0bcfcd7f26200 |
| checkpoint-stage9-content.json | 1336f2a55015fa6983ec3c5e505e8016265ebea2aa206b892b9db3c15c6e5ee9 |
| post-restore-content.json | 1336f2a55015fa6983ec3c5e505e8016265ebea2aa206b892b9db3c15c6e5ee9 |
| pre-restore-content.json | 029c82c69ffeeda364482c7ff89e27d667f565866166ae7fe3814a7a09bec728 |
| e10-before.json | cb0969fda8711b826a917bf780f40636c256fa245bc07a8c7aa57717317c82a5 |
| e10-after.json | f96f910327a9c4f961a48439772d79768880a9c08ef05042360e7beb3e819a42 |

checkpoint-stage9-content.json equals post-restore-content.json (identical hashes), as the review notes.

| Committed file | SHA-256 |
|---|---|
| `TRACKED_EXCEPTIONS_PRE_CLOSURE.json` | 6a11609e7411d26b8024d6c95d243f1ab4a123a3c26ceca7c739e6b7d333ce72 |
| `QUALIFYING_RUN_2_STEP_OUTCOMES.json` | 3292dcf9c0768e56607a2b6ab185b2e8de8bcc56b16242e1669bf1694dbaa971 |
