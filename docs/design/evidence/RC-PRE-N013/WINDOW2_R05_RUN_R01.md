Written for: the independent reviewer of RC-PRE-N013, deciding what follows the failed official Window 2 on R05.

# RC-PRE-N013: R05 freeze and official Window 2 (R01)

2026-12-22, session CC-20261219-usk5, on the owner's approval of Option A. This record is untracked. Raw evidence is private in `<private-evidence-root>\RC-PRE-N013\r05\` and in the run folder.

## Verdict

**Window 2 FAILED at W41**, the periodontal-chart walkthrough, on its 74th step.

- **Recorded:** 74 of 101 steps, 73 PASS.
- **Did not run:** W42–W63, G, X, build-identity-end, L2-end and S2.
- **Not evaluated:** the integrated verdict, because Window 2 did not pass.
- **Not done:** I did not retry anything, rerun Window 1, or change any pin or expectation.

## Freeze and preflight (all PASS)

**Candidate:**
- **R05** = `bd413ad54dc17ff3fe9a3fbad1d36f0bbc7f9feb`, local branch `rc/pre-n013-freeze-r05`, direct parent R04 `77a17a55…`.
- It changes exactly the carry-forward record's 10 paths.
- Its 8 proposal files are byte-identical to the reviewed `preview-r03` contents.
- Plans: original `f819a42d…` unchanged; successor `d164c0c3…`, which differs from the original only by `-SkipBuild` on X (bytes and content).
- Environment: Chrome .112 → .113 only.

**R05 worktree** `<r05-worktree>`:
- byte-exact (11,378 files, 0 mismatches);
- `npm ci` from the frozen lockfile;
- the R04 .NET outputs and `dist` copied in, not rebuilt: identical to R04 (1,094 files, 0 differences) and matching Window 1's recorded identity.

**Checks** (non-elevated runner shell, with the session-only Python PATH):

| Check | Result |
|---|---|
| Environment gate | 32/32 |
| Python | 3.14.6 |
| Edge | 159.0.4402.72 |
| Chrome | 159.0.8154.113; the Playwright Chrome launch opened `C:\Program Files\Google\Chrome\Application\chrome.exe` at .113 |
| Coverage map | current |
| Chain manifest | clean |
| Carry-forward validator against the real Window 1 folder | PASS |
| Leak inventory | equal to Window 1's start (9/17/218/33/0) |
| Ports; disk | free; 304 GB free |

Edge's background startup-boost process, running since login with no window, was left alone. Playwright uses its own profile.

**Dry run** `20261222-105615-w2-17a8bd90`:
- all 101 steps resolved;
- "PASS carry-forward: Window 1 accepted from R04 (run 20261221-225159-w1-fdc1f361 on 77a17a55…)";
- the leak baseline and build-identity compare both point at Window 1;
- X ran `-RequireNoBlocking -SkipBuild`.

**Rechecked immediately before launch:** Chrome .113 (by file version and by a launch), the build identity, and the 1,094-file artifact comparison.

## Official Window 2 `20261222-105620-w2-a4e74819`

- Ran 10:56:20–11:58:10 local (1 h 02 min).
- **Passed:**
  - E2 and build-identity;
  - M, V-1 and V-2;
  - F-firefox, F-msedge and F-chrome (on Chrome .113);
  - all 33 per-browser walkthroughs, **including F-firefox-W46, the official pass for U-149**, and the four F-chrome walkthroughs on .113;
  - W01–W40.
- **First failure: W41** (`playwright.perio.config.ts`, Playwright Chromium, not installed Chrome).
  - Nine of its ten tests passed.
  - "ACCESSIBILITY AND TABLET: axe finds no critical or serious issue … at 768 px the page does not scroll sideways" hit the **30-second Playwright test timeout (31.0 s)**. It failed at `await page.waitForTimeout(300)` once the context had closed.
  - The API answered every request quickly (all 200s, about 0.2 s), and the test had already reached its last screenshot, `07-tablet.png`.

**Diagnosis: a slow machine, not a product regression (likely, not proven).**
- **Earlier durations:** in every earlier passing run I found, this test took 19.5–21.6 s, against its 30 s limit.
- **Slow from W37 on:** this window ran at R26's speed through W30–W36 (ratio about 1.0 against R26's Window 2). From W37 it slowed progressively: W37 1.18, W38 1.16, W39 1.33, W40 1.25, W41 1.38.
- **Slow across the whole walkthrough:** every W41 test was slower than in R26, for example ROLES 301 → 702 ms and ACCEPTANCE 1 786 → 1,228 ms.
- **Cause not found:** the event logs show only Windows background activity near the failure (a Defender health report at 11:57:23, a Software Protection migration at 11:57:49, scheduled tasks at 11:42 and 11:46). None is conclusive. The CPU load afterwards was 1%.
- **Not related to the R05 change:** W41 runs no Chrome, and the build it served was identical to R04's.
- **Long-standing margin problem:** the test is a known tight-margin case (about 20 s of 30 s). That is worth an unassigned finding, but not changed here.

## Cleanup and preservation

- **Cleanup:** the leak inventory after the failure equals Window 1's start inventory in every section, including the 33 databases. The walkthrough dropped its own database. Ports are free and no test processes are running.
- **R05:** clean at `bd413ad5…`, and its build still matches Window 1's identity.
- **R04:** clean at `77a17a55…`.
- **Window 1 folder:** byte-identical (208 files).
- **Untouched:** the dry-run and official run folders (as written), local `main`, `.colaberry/`, the R26 records and the private archive.
- Nothing was pushed.

## Options (each needs the owner's Go)

1. Run **one new official Window 2 on R05**, unchanged, carrying the same R04 Window 1 forward. This needs no new freeze. Before launch, check the machine is idle: no Defender or Update activity, and nothing else running.
2. First record the W41 accessibility-test margin as a U-finding. Its fix (a larger timeout, or splitting the test) would change test code and so need a new freeze, which is not recommended unless the timeout recurs.
