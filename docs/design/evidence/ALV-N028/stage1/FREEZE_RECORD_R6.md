# ALV-N028 Stage 1 freeze record, revision 6 (U-096 mitigation extended to the walkthroughs)

**The candidate is the commit that adds this file.** Its parent is `e13ae8cf45bf2378a6f8f2df3f918c998bae8c72`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `9799f75c3df54b4d1735eec423f1b14059eeaabc` (`FREEZE_RECORD_R5.md`).
  - Its Window 1 run, `20261214-130622-w1-1d4abe4a` (13:06:22 to 13:28:29), passed 36 steps, including the corrected F-firefox-W26.
  - It then stopped at F-firefox-W32. Test 6, "LINK", failed in its CSRF request with `connect ETIMEDOUT ::1:5173`.
  - Browsers were unchanged (Edge 159.0.4402.55, Chrome 158.0.8127.108), and the leak inventory was unchanged.
  - The evidence is kept: the window folder, plus `browsers-before-w1-r5.json`, `browsers-after-w1-r5.json`, `leak-after-w1-r5.json` and `w1-r5-driver-console.log`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R5.md` are kept unchanged.
- **Authority:** owner Option 2, 2026-12-14; no further review round. Window 1 starts again from E1 under the owner's Go.
- **U-096:** recorded in `docs/stabilization/UNASSIGNED_FINDINGS.md` as a recurring harness issue whose root cause is not resolved.
  - If it recurs on IPv4, stop and investigate with a production-built walkthrough client, as was done for the chain.
  - Do not keep restarting the window.

## Change (harness only; 68 paths since R5)

- **Walkthrough configs:** all 62 real-backend `src/alveara-client/playwright.*.config.ts` files now use `baseURL` and readiness `url` `http://127.0.0.1:5173`.
  - The dev server starts with `npm run dev -- --port 5173 --host 127.0.0.1`.
  - The serving mode is unchanged (Vite dev server), and so are the timeouts, retries and `reuseExistingServer`.
- **API side:** already on IPv4. The runner starts the API on `127.0.0.1:5072`, and the Vite proxy targets `127.0.0.1:5072`.
  - Auth cookies are host-only. They follow the base URL that the browser opens, which is now always `127.0.0.1`.
  - No spec hardcodes a host.
- **Self-test** `tests/stabilization/stage2-evaluator.test.mjs`: the frozen serving-mode pin now requires the IPv4 command and URL, and rejects `localhost` in any walkthrough config. The test name is unchanged, so R-2 stays at 159.
- **Environment and contract:** `environment.json` adds the allowed prefix `src/alveara-client/playwright.` for these harness configs; they are not product paths. Contract section 1.1 says the same.
- **Not changed:** product code, every walkthrough assertion, every expectation except `environment.json`, and the plan (sha256 unchanged).
- **Remaining `localhost` references, none on a walkthrough path:**
  - A comment in `playwright.chain.config.ts`.
  - A spec assertion that error text does *not* contain `localhost`.
  - The mocked suite `playwright.config.ts` (step M): a preview server on `4173` with no API, outside this mitigation's scope.
  - Manual developer and owner scripts that the plan never calls.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r6\`.

- **Notifications walkthrough (W32), captured as the driver does:**
  - Firefox, 3 runs: 13 of 13 each, evaluator PASS each.
  - Branded Chrome, 1 run: 13 of 13, evaluator PASS.
  - Branded Edge, 1 run: 13 of 13, evaluator PASS.
- **IPv4 proof:** about 414,000 socket samples were taken during those runs (`netstat-5173.log`).
  - The only listener was `127.0.0.1:5173`.
  - Every connection had 127.0.0.1 at both ends.
  - No IPv6 socket appeared.
- **Self-tests:**
  - R-1: PASS 58.
  - R-2: PASS 159 (158 passed, 1 accepted skip).
  - Negative control: one config switched back to `localhost` fails the serving-mode guard.
- **Consistency:**
  - Plan `--check`: PASS, 133 steps.
  - Coverage `--check`: current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `a169aabccaff864f7f58ea2b088fdf6c0ff6fd998a3bc15857409275c9c1e68f` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `cb6466e4688db1f7eb8d789e9346e08feb342211a482a91e8dac8a50d4c4bbd0` |
| `docs/design/ALV-N028_STAGE1_CONTRACT.md` | `98133d8c567d92422b939d546ef87d8e79524842cfee72cb9d753048f5d0e1f1` |
| `tests/stabilization/stage2-evaluator.test.mjs` | `c279e1a327a2d4c1cd65d6679a24a11fb663d2255352423903678cf56e2136b9` |
| `src/alveara-client/playwright.notifications.config.ts` | `e67e3a73dd3b6426762ac4266da0f6a43f814a4eb017cba089359a91e425064c` |
| `docs/stabilization/UNASSIGNED_FINDINGS.md` | `6c6244a3e3a64411db6458f2b4890a0942cda5a947a1d5fc4db568a2825f1958` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
