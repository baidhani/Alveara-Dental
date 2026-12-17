# ALV-N028 Stage 1 freeze record, revision 15 (walkthrough readiness helper tracks individual requests)

**The candidate is the commit that adds this file.** Its parent is `38aabd8556f23646d540cdc3d652e8cf82494ed1`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `0a76c506b13e57dd090549d13eaad7899b206f4e` (`FREEZE_RECORD_R14.md`).
  - Its Window 1 run `20261215-083847-w1-c7662c01` passed 41 steps and stopped at F-msedge-W04 test 6: `afterLoadsSettle` read "loads of /api/auth/users: 3 of 2 finished". The page itself had loaded. Window 2 did not start. Browsers and leak inventory unchanged.
  - Failure evidence kept: the window folder and a copy in `alv-n028-f3-proof\r14-w1-w04-failure\` (log, report, verdict). `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R14.md` are kept unchanged.
- **Authority:** owner approval of 2026-12-15 (helper fix, nine W04 runs, Go to restart Window 1 from E1 and continue to Window 2 if it passes). Window 3 needs separate approval.

## Cause

The R9 helper counted every start and every finish of the watched GET with aggregate counters. A request already in flight before its listeners were installed (an earlier load of the same data) was counted as finished but never as started, so the counts could not meet (the R14 failure), and an earlier load ending while a relevant one was still pending could also release readiness too early. Test-harness defect only; no product involvement.

## Change (commit `38aabd8`, test only)

- `e2e/support/loadsSettle.ts` (moved out of `auth-real-backend.spec.ts`, which now imports it): each GET to the path seen starting is held in a set and removed only when that request finishes or fails; a request not seen starting is ignored. Readiness still requires at least one load to have started and every seen load to have ended, within the unchanged default poll timeout, followed by the two-animation-frame wait. Listeners are installed before `navigate` and removed in `finally`. All callers and their assertions are unchanged.

## Verification

- **Control** (temporary spec, never committed; copy and logs in `alv-n028-f3-proof\r15-control\`), Chromium, Edge and Firefox, all PASS:
  - new helper: an earlier load ending after the listeners were installed causes no failure; an earlier load ending while the relevant load is pending does not release readiness (both loads finished on return); an unfinished relevant load holds readiness until it ends; a load that never ends fails within the bounded timeout ("1 of 1 still loading"); no load at all is still refused.
  - old helper: reproduces "2 of 1 finished", and returns while the relevant load is still pending.
  - Earlier control drafts that did not reproduce the old failure are kept (`r15-control\*.log`, `run2\`).
- **W04:** three rounds of F-chrome-W04, F-msedge-W04, F-firefox-W04, sequential, evaluator PASS 16/16 each (`alv-n028-f3-proof\r15-w04\`).
- **Self-tests:** R-1 PASS 58, R-2 PASS 163 (162 + 1 skip). Client `tsc --noEmit` PASS. Plan `--check` 133 steps (sha256 unchanged); coverage current.
- **Leak inventory:** 33 databases, 9 files, 16 folders, 211 run folders, 0 logins (unchanged). SecretScan 0 hits.
- **Environment check on the parent:** PASS 33 of 33.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `src/alveara-client/e2e/auth-real-backend.spec.ts` | `b6cf3e0f19ab6e57f4c076022aca2d6bc46db9cf3423e9ae04873c4a60a39d34` |
| `src/alveara-client/e2e/support/loadsSettle.ts` | `eaffd5544e4c90d3f67f7e0d04af01df48878f914e09d51caa35b8b857ab0856` |
| `src/Alveara.Api/Architecture/FollowUps/FollowUpService.cs` | `6d4a281f31c0804094ee319c4a3bc7068245fc8f40015864c286af792fd2f29e` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B.json` | `fab40fab63f797956fc0dba31e80792ee5b379c9224413e219cf6c7c60612e6e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `6f1f28a96ce483fe0c68b6f6a7fd3e7af27f5036073799d811c37b7983518890` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `330735587e54677f8d4ac4ad5c462c6a9f76a0a061a3e44a63d1fab3e3ddbb79` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
