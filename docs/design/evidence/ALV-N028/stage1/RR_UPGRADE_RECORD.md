# ALV-N028 Stage 2: authorized react-router security exception (owner Option A, 2026-12-14)

Session CC-20261123-q4vn. This record does not change any acceptance criterion. The original freeze record
(`FREEZE_RECORD.md`, candidate ebbaef5) and the failed Window 1 evidence are kept unchanged.

## 1. Why

Stage 2 Window 1, run `20261214-102859-w1-825a1ac5` on candidate ebbaef5, stopped at step P-2
(`npm audit --omit=dev --audit-level=high`, which must report "found 0 vulnerabilities"). Two high advisories
were published against react-router after the freeze:

| Advisory | Package | Vulnerable range | Fixed in |
|---|---|---|---|
| GHSA-2rq8-3rm6-2w8f | react-router (reached via react-router-dom) | >=7.0.0 <7.18.5 | 7.18.5 |
| GHSA-qhgm-jj2j-75wj | react-router (reached via react-router-dom) | >=7.0.0 <7.18.5 | 7.18.5 |

The 15 steps before P-2 passed (E1, L1-start, R-1..R-7, P-1a, P-1b). The run took about 3 minutes, from
10:28:59 to 10:31:55 local time. The leak comparison showed no change. Edge 159.0.4402.55 and Chrome 158.0.8127.108
were unchanged before and after the run. The evidence is in the window folder and in
`C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\` (`browsers-before-w1.json`, `browsers-after-w1.json`,
`leak-after-w1.json`, `w1-driver-console.log`). P-2 is not weakened, and the window is not resumed from the failed step.

## 2. Version choice

- **Registry:** 7.18.5, 7.18.6 and 7.18.7 exist. 7.18.7 is the latest 7.18.x release.
  - react-router-dom 7.18.7 depends on react-router 7.18.7 exactly.
  - react-router 7.18.7 depends on cookie ^1.0.1 and set-cookie-parser ^2.6.0.
- **Release notes (CHANGELOG in the 7.18.7 package):**
  - 7.18.5 fixes both advisories: bounded route-manifest processing and turbo-stream decoding validation.
  - 7.18.6: improvements to path generation and URL validation, HEAD responses and hydration.
  - 7.18.7: `@types/react` becomes an optional peer dependency; `matchPath` rejects patterns with more than 12 optional markers.
- **Selected:** react-router and react-router-dom 7.18.7. This is the same patch release for both, within the
  existing major and minor version, with no known vulnerability.

## 3. Dependency diff (commit db87782, versus 9e580f1)

Only `src/alveara-client/package.json` and `src/alveara-client/package-lock.json` change. The diff is 2 files,
15 lines added and 11 removed; the full diff is in `rr-upgrade\dependency.diff` (sha256 prefix a95e1637…).

- `package.json`: react-router-dom `^7.18.4` becomes `^7.18.7`.
- `package-lock.json`:
  - react-router and react-router-dom move from 7.18.4 to 7.18.7.
  - react-router's new optional peer `@types/react` is recorded.
  - `node_modules/@types/react` and `node_modules/csstype` change from `dev: true` to `devOptional: true`.
- set-cookie-parser is kept at its original 2.7.2 entry. npm proposed 2.7.3, which was rejected as unnecessary.
- There are no other upgrades, no major-version changes and no `npm audit fix`.

Committed-blob sha256 values:

| File | sha256 |
|---|---|
| `package.json` | fe98dadc8e9c72b537509e840da8ea4dfebdebcc6fdcde6d07af431b34325532 |
| `package-lock.json` | c95ffdffc454d8aa94d86be7de14c6b9c7b036331fcae341fee07852a19bcb05 |

## 4. Verification

Logs are in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\rr-upgrade\`.

| Check | Result |
|---|---|
| `npm ci` and `npm ls` | react-router-dom 7.18.7 → react-router 7.18.7 → set-cookie-parser 2.7.2 |
| `npm audit --omit=dev --audit-level=high` (the P-2 command) | found 0 vulnerabilities, exit 0 |
| `npx tsc -b` | exit 0 |
| `npx vitest run` (full client unit suite) | 232 files, 3,006 of 3,006 passed, exit 0 (matches the C-5 expectation) |
| `npx vite build` | exit 0 |
| `npx oxlint` | exit 0, 115 warnings and 0 errors (see section 6) |
| Focused routing unit tests: the 9 test files that import react-router and concern routing, navigation, guards or the shell | 9 files and 42 tests passed |

The full audit, including development dependencies, reports 5 dev-only findings: @vitest/mocker, source-map-js,
undici and vite (2 moderate, 3 high). They are outside P-2's scope (`--omit=dev`). They are not fixed here and are
recorded for later work.

## 5. Exception to product-source equality

The environment check (`scripts/stage2/CheckEnvironment.mjs`) still requires every product path to be byte-equal
to 9e580f1, with two exceptions listed in `expectations/environment.json`, `authorizedProductExceptions`. Those two
files are excluded from the equality diff and must instead match their pinned committed sha256 above.

Negative controls on db87782 (`rr-upgrade\envcheck\`):

- **Original pins:** product equality FAILS, and both files are reported outside the allowed paths.
- **New pins:** product equality passes, and both exception checks pass.
- **Lockfile hash altered by one byte group:** the exception check FAILS.

The equality logic for every other product path is unchanged.

## 6. Finding that needs a decision: C-4 summary line under an AI-agent environment

C-4 requires the log line `Found N warnings and 0 errors`. oxlint 1.85.0 checks for AI-agent environment variables
(its binary contains `AI_AGENT`, `CLAUDECODE`, `CLAUDE_CODE`, `GEMINI_CLI`, `CODEX_*` and others). When it finds
one, it switches to a compact output that has no summary line.

| Captured as the driver does (`cmd /d /s /c "npx oxlint > log 2>&1"`) | Summary line |
|---|---|
| From the agent session | missing |
| From the agent session, original 9e580f1 lockfile (2 runs) | missing |
| After removing the `CLAUDE*` and `AI_AGENT` variables | `Found 115 warnings and 0 errors.` |
| With `--format default` | `Found 115 warnings and 0 errors.` |

This does not come from the upgrade. A window started from an agent session would fail C-4 on any candidate.
Nothing has been changed for it: the plan, its expectations and the driver are as frozen. Options for the owner:

- **(a)** The owner starts each window from their own terminal.
- **(b)** The driver removes the AI-agent variables from step processes. This is a harness change and would need a new candidate.
- **(c)** C-4 passes `--format default`. This is a plan change.

## 7. Decision: owner Options (c) and (c2), 2026-12-14

- **The change:**
  - C-4 now runs `npx oxlint --format default`.
  - That format prints source snippets, and four of them contain `controller.signal.aborted`. The generic abort check (`\bAborted\b`, case-insensitive) would therefore fail C-4 on our own code.
  - For C-4 only, the abort check is now `Test Run Aborted` anywhere, or a line that starts with `Aborted`.
  - Exit code 0 and the `Found N warnings and 0 errors` line are still required. The driver's time cap still applies.
- **Scope:** in `stage2-plan.json`, only step C-4 differs. The plan is still 133 steps, and its sha256 is now `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e`. No other step changed, and every expectation file is unchanged.
- **Real output:** the real lint log, captured from the agent session the way the driver does, passes the evaluator: "Found 115 warnings and 0 errors."
- **Evaluator controls:** in `rr-upgrade\optc2\` (evidence folder):

  | Log tested | Result |
  |---|---|
  | The real log | PASS |
  | The source expression alone | PASS |
  | Exit code 1 | FAIL |
  | `Test Run Aborted` | FAIL |
  | A line `Aborted` | FAIL |
  | `  Aborted (core dumped)` | FAIL |
  | 2 lint errors, exit 1 | FAIL |
  | 2 lint errors, exit 0 | FAIL |
  | Truncated, with no summary line | FAIL |

- **Committed test:** `tests/stabilization/stage2-c4-abort-scope.test.mjs` repeats these controls. It also proves that C-3 still rejects the same source expression and that the narrowed check exists only on C-4.
