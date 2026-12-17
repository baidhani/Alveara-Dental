# ALV-N028 Stage 1 freeze record, revision 11 (walkthrough runner clock-advance check by startup mode)

**The candidate is the commit that adds this file.** Its parent is `b241b0a8f6db8da31f4a79e24d04a922b291906e`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `65a246dcff659ada5acfa01c8774a3720f256848` (`FREEZE_RECORD_R10.md`).
  - Its Window 1 run, `20261214-201707-w1-702cb9d8`, passed 56 of 56 and was accepted by the owner. It is kept, but it belongs to the old candidate, so Window 1 runs again on this one.
  - Its Window 2 run, `20261214-205604-w2-abd3194a` (20:56:04 to 20:57:22), passed 4 steps (E2, L2-start, build-identity, W01, W02).
  - It stopped at W03 (account bootstrap, database state `Fresh`). The runner threw "The clock-advance route answered 503 without a token, not 404" before Playwright started.
  - Browsers were unchanged, and so was the leak inventory. The evidence is kept: the window folder, `browsers-*-w2.json`, `leak-*-w2.json` and `w2-driver-console.log`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R10.md` are kept unchanged.
- **Authority:** owner approval, 2026-12-14. After these checks, Window 1 is rerun and, if all 56 steps pass, Window 2 follows on this candidate with no intermediate approval. Window 3 needs separate approval.

## Cause

`Invoke-RealBackendWalkthrough.ps1` (added in ALV-N031 S4, 2026-12-11) proved the advance route absent by requiring a 404 when clock control is off. Outside Normal mode, `StartupModeMiddleware` (ALV-N030) answers every `/api` route but a few with 503 `{"error":"<mode code>"}` before routing, so a 404 is impossible there.

Five Window 2 steps start in such a state:
- W03, W44 and W45 (`Fresh`);
- W55 (`NotInstalled`);
- W56 (`UpgradeRequired`).

Stage 1 had only listed these walkthroughs and never run them under the runner.

## Change (harness only; no product, spec, assertion, timeout or retry change)

`scripts/Invoke-RealBackendWalkthrough.ps1`, function `Assert-ClockAdvanceRoute`:

- **Startup mode:** it reads the host's mode from `GET /api/setup/status`, which every mode allows. That mode must be the one the `-DatabaseState` asks for:
  - SetUp: normal;
  - Fresh: setup;
  - UpgradeRequired: upgrade_required;
  - NotInstalled: installation_incomplete.
- **Normal mode:** unchanged. A request without a token must get 404, or 403 with `-ClockControl`. The token-protection check for clock-controlled runs is preserved.
- **Other modes:** the request must get exactly 503 with the body `{"error":"setup_required"}`, `{"error":"upgrade_required"}` or `{"error":"installation_incomplete"}`. The real clock is still confirmed first by `/api/chain/clock-mode`. Clock control is refused in these modes.
- **After a setup restart:** a startup refusal does not prove the route is absent, so after each exit-75 restart the probe runs again on the restarted host. That host must report Normal mode and answer 404. If it doesn't, the run fails and the walkthrough is stopped.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r11\`.

- **The five steps, run one at a time exactly as the driver builds them:**
  - W03: 4 passed, 1 accepted skip. Restarted into Normal; 404.
  - W44: 3 of 3. Restarted into Normal; 404.
  - W45: 10 of 10. Restarted into Normal; 404.
  - W55: 1 passed, 1 accepted skip. 503 `installation_incomplete`.
  - W56: 1 passed, 1 accepted skip. 503 `upgrade_required`.
  - Evaluator PASS on each.
- **Negative controls** (temporary runner edits, never committed; the runner was restored and equals the parent). Each one stopped the run, with evaluator FAIL:
  - n1, wrong expected body: W03;
  - n2, wrong expected status: W03;
  - n3, SetUp expecting anything but 404: W01;
  - n4, wrong mode expected after the restart: W03. The run failed after restart 1 and the walkthrough was stopped;
  - n5, wrong startup mode: W03.
- **After the controls:** no listener was left on 5072 or 5173, and the leak inventory is unchanged.
- **Self-tests:** R-1 PASS 58, R-2 PASS 163. No self-test was added or changed. A secret scan of that output: 0 hits.
- **Consistency:** plan `--check` PASS, 133 steps (sha256 unchanged); coverage `--check` current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `scripts/Invoke-RealBackendWalkthrough.ps1` | `a0ea6707c8e0ac83ddcf4c30d164cb9066e046f2bb3bf3ae90015682a395adc1` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-1.json` | `29d2b5414f13e8e6dbaebe9969f4c52948eef118a7b704641353dfb6c098ef18` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `26f8ec20d8c61e82b78202964675241b1e61dc22113a63214b9a47fa48df4951` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
