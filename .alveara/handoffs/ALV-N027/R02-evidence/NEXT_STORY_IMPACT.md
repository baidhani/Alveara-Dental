# ALV-N027 R02: next-story impact

**Next scheduled item:** ALV-N028 (plan item 65), the consolidated accumulated-state chain and stabilization exit evidence. ALV-N028 starts only after ALV-N027's final approval and closure.

## Obligations handed to ALV-N028
Recorded in `.alveara/PROGRAM_REGRESSION_LEDGER.md` (rows N27-1 to N27-6 and the section `ALV-N027`): full backend suite on the final tree; full client vitest/lint/build after `35f475b`; full mocked Playwright and the visual matrix in the consolidated run; every real-backend walkthrough and the chain; populated-database upgrades of the eight migrations; flaky tests U-054, U-065, U-072 and watch items U-096, U-104.

## Interfaces and extension points
- Practice date format: one client store and formatter set; server setting `PracticeSettings.DateFormat`; print templates use the written form ("14 Mar 1985"). Server-built ISO dates (U-094, U-095) are not yet converted.
- `UserPreferences` (tab layout) is per user; theme preference stays client-side (scope lock).
- Shared form presentation (A4) has a guard (`FormFieldInputs`) and an allowlist; new forms must use the shared components.
- Table containment: `.alv-table-scroll` labelled region; five bare tables remain (U-103).
- Provider specialty: standard codes plus "Other / custom" (PD-31).
- Report baseline name-key uniqueness (F-216).

## Migrations
Eight forward-only migrations (see HANDOFF.md). `PrintIssueVersions` Down refuses (51316) when new-version rows exist. Guards from 51312 upward are in use.

## Unresolved decisions
The open-finding dispositions (`OPEN_FINDINGS.md`); acceptance items AC-2, AC-4 and the AC-5 case list (`ACCEPTANCE_EVIDENCE.md`); deferred stories already ruled: U-048 (staff profile), U-051 (staff MFA recovery, after ALV-N027 and before ALV-N028), D-04 and E-01.

## Prompt changes
None proposed for ALV-N028's plan text. ALV-N028 should read the ALV-N027 ledger section before freezing its contract.

## R02 additions
- The mocked suite gains `e2e/mfa-page-spacing.spec.ts` (four desktop tests, four tablet skips): ALV-N028's frozen mocked-suite expectation must include them.
- The five U-103 tables are proposed for ALV-N028's visual run.
