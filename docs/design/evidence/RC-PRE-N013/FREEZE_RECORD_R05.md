# RC-PRE-N013 freeze record, revision 05

**The candidate is the commit that adds this file.** A commit can't contain its own SHA, so the candidate is read from `HEAD` and reported outside the commit. Its direct parent is the R04 candidate **`77a17a55d36fcc3b56549ff54b9fdf0a8b1d991e`**. Branch: `rc/pre-n013-freeze-r05` (local only). R04 (`rc/pre-n013-freeze-r04`) and its passed Window 1 run are kept unchanged.

## Authority

The owner's approval of 2026-12-22 of Option A (reviewed in `CARRY_FORWARD_PREP_R01.md` and `CARRY_FORWARD_PREP_R02.md`) covers:
- this local freeze;
- reusing the R04 build;
- carrying R04's passed Window 1 forward;
- one official Window 2 on this candidate.

It does **not** authorize rerunning Window 1 or any of its steps. `FREEZE_RECORD_R01.md` to `FREEZE_RECORD_R04.md` stay in force for everything this record doesn't change.

## Why a successor

- **Chrome drift.** Google Chrome updated itself from 159.0.8154.112 to 159.0.8154.113 during R04's Window 1, after that window's E1 had checked the .112 pin. R04's Window 2 gate would therefore fail on the Chrome version.
- **Window 1 is unaffected.** No Window 1 step launches installed Chrome: E1 only reads its version, R-5 uses Playwright's own Chromium, and C-5 runs in jsdom.
- **Build reuse.** The .NET build embeds the commit, so step X's own `dotnet build` would produce different chain-host binaries on any successor. X therefore runs the verified R04 build.

## Change against R04 (10 paths, exactly the carry-forward record's `allowedChangedPaths`)

| Path | Change |
|---|---|
| `docs/design/evidence/RC-PRE-N013/expectations/environment.json` | `versions.chrome` `159.0.8154.112` → `159.0.8154.113`; nothing else (the U-149 product exceptions and every other pin unchanged) |
| `docs/design/evidence/RC-PRE-N013/stage2-plan-R05-w2.json` (new) | the Window 2 plan: the original plan with `-SkipBuild` appended to step X's `args`, and no other byte changed |
| `docs/design/evidence/RC-PRE-N013/carry-forward/W1-R04-chrome-113.json` (new) | the carry-forward record (source R04, the Window 1 run, both plan hashes, the 8 pinned Window 1 record hashes, the browser change) |
| `scripts/stage2/carryForward.mjs` (new) | the fail-closed carry-forward verifier |
| `scripts/stage2/Invoke-Stage2Window.ps1` | opt-in `-CarryForward <record>`; unchanged without it |
| `scripts/stage2/Evaluate-Stage2.mjs` | `carry-forward` mode and `stage2 --carry-forward`; unchanged without them |
| `scripts/stage2/stage2Checks.mjs` | `checkStage2(…, carry)`; with `carry = null` unchanged |
| `scripts/stage2/selftest/carry-forward.test.mjs` (new) | synthetic self-test (42 tests), outside every plan step |
| `docs/design/evidence/RC-PRE-N013/FREEZE_RECORD_R05.md` | this record |
| `PROGRESS.md` | entry |

## Pinned values

- **Original plan** (Window 1, unchanged): `docs/design/evidence/RC-PRE-N013/stage2-plan.json`, SHA-256 `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685`.
- **Successor plan** (Window 2): `docs/design/evidence/RC-PRE-N013/stage2-plan-R05-w2.json`, SHA-256 `d164c0c30a7a774a6f9c42f8bf7f25bab9b37c8e3936785e6c5a81a8f371eb4b`. In X, `-RequireNoBlocking`, the script, the check, `X.json`, the estimate and the 60-minute cap are unchanged, as are every other step and every step identity.
- **Window 1 carried forward:** run `20261221-225159-w1-fdc1f361` on R04 `77a17a55d36fcc3b56549ff54b9fdf0a8b1d991e`, original plan, **PASS 34 of 34**. It stays labelled R04.
- **Browser pin:** Chrome `159.0.8154.112` → `159.0.8154.113`. Edge stays `159.0.4402.72`.
- **Build reuse:** Window 2 runs the R04 build: the .NET Debug outputs and the client `dist`, copied unchanged. They must equal Window 1's recorded build identity at the frozen `build-identity` and `build-identity-end` steps. X still builds its own temporary client, which must equal Window 1's client identity.

## Unchanged

Unchanged:
- product code (the two U-149 files stay as pinned), test sources and test expectations;
- the original plan, the caps, the chain manifest and `X.json`;
- migrations, the R26 records and local `main`.
