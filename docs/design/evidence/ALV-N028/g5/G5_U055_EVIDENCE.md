# G5 evidence: U-055 (what the open system status check discloses)

- Date: 2026-12-12. Session CC-20261123-q4vn. Owner assignment: OD-5 ("U-055 reviewed, and any anonymous sensitive disclosure corrected; full security readiness stays in ALV-N014").

## Field review of `GET /api/systemstatus` (no sign-in required)

| Field | Decision |
|---|---|
| `appVersion` | Kept. The product version, which the status page and support need. It is low sensitivity on a practice LAN; whether to hide versions from unauthenticated callers is a hardening choice for ALV-N014. |
| `localServerReachable`, `database.reachable` | Kept. Booleans, the purpose of the check. |
| `backgroundRunner.status`, `lastPollUtc` | Kept. Health state and a timestamp; no identifiers. |
| `deployment.state` | Kept. The operator must be able to see that data requests are refused and why. |
| `deployment.mismatches[].setting` | Kept. Names which setting differs (`PracticeTimeZone`, `DataProtectionApplicationName`). |
| `deployment.mismatches[].recorded` / `current` | **Corrected.** These are configuration values. They are now `null` unless the caller is a signed-in Administrator. Sign-in (`/api/auth`) stays open during a mismatch (`DeploymentGuardMiddleware` allowed list), so the person who must apply the setting can still read the values here. The server log (`DEPLOYMENT MISMATCH`, critical) names only the settings. |

The administrator sections (`/api/systemstatus/admin`) were already role-protected and are unchanged. `The_open_health_check_carries_no_administrator_section_for_anyone` still passes.

## Tests

| Run | Result |
|---|---|
| New `SystemStatusAdminAccessTests.A_deployment_mismatch_names_the_setting_to_everyone_but_its_values_only_to_the_administrator` (anonymous and FrontDesk: setting named, values null, neither value anywhere in the item; Admin: both values) | pass |
| `SystemStatusAdminAccessTests` + `SystemStatusTests` | 11/12. The 1 failure is pre-existing and unrelated, see U-118 below. |
| Backend NC: controller reverted to HEAD | red (values sent to the anonymous caller), restored |
| vitest `SystemStatusPage` (2 new: values shown when sent; setting named with "Sign in as an administrator to see the values." when withheld) + hooks | 20/20; tsc clean |

## Found on the way: U-118 (logged, not changed)

`SystemStatusTests.Reports_database_reachable_false_without_crashing_when_the_database_is_unreachable` fails with 503, and it fails the same way with the controller at HEAD. Cause: since ALV-N030 (c5f86af), a server that cannot reach its database starts in a non-Normal startup mode. In that mode, `StartupModeMiddleware` answers every `/api` route except `GET /api/setup/status` and `GET /api/health` with 503 `{ error }`, by design. U-043 then moved the client's liveness check to `/api/health`. The test predates that design and still expects 200 from `/api/systemstatus`. Deciding whether to retarget the test at the startup-mode behaviour or to allow `/api/systemstatus` in those modes is a test-versus-design question. I did not loosen the test.

- Not run: `BackupRecoveryHardeningTests` (the recovered-server mismatch test signs in as an Admin and reads `recorded`; the Admin path is the one the new test covers). It is listed for the final manifest.
- Regression obligations: `SystemStatusAdminAccessTests`, `SystemStatusTests` (with U-118 open), `BackupRecoveryHardeningTests`; vitest `SystemStatusPage`.

## U-118 resolution (owner order 2026-12-12)

- The test is now `An_unreachable_database_starts_the_server_not_installed_status_refused_health_alive_setup_status_says_so`. It checks that `/api/systemstatus` returns 503 with only `{ error: "installation_incomplete" }` and no status body, that `/api/health` returns 200, and that `/api/setup/status` returns 503 `{ mode: "installation_incomplete" }` with nothing else in it. `StartupModeMiddleware` is unchanged.
- `SystemStatusTests` 2/2 (1.1 min). NC: `/api/systemstatus` temporarily allowed through the middleware: red, restored (no diff).
