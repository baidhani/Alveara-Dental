# ALV-N027 — V4 R76 correction proposal review (R77)

Date: 2026-12-08

## Decision

The two correction proposals are **accepted for narrow source edits and focused checks**. This is a Go for step 2 of the proposal only. No finding append, R7 driver change, Q5, V4 rerun, staging, commit or BR-7 work is authorized by this review.

## Evidence checked

The proposal file `ALV-N027_V4_R76_PROPOSALS.md` is 9,403 bytes, SHA-256 `849618a54586531e1fd7e862e18e49c6d6bb10978e3f5a0cd7e9cf1b4ba5c7aa`. The current `ConfigEntityPanel.tsx` renders the shared list table without a containing scroll region; its CSS gives the table width 100% and no containment. The U-099 working diff moves flex from the actions `<td>` to an inner `<div>` and does not add width rules. Whether the old table rendered narrower is unproven. `global.css` already defines `.alv-table-scroll` with `max-inline-size: 100%`, `overflow-x: auto` and a focus ring. `AdminUsersPage.tsx` and `PatientAppointmentsTab.tsx` already use a labelled, focusable region around a table. The runner hash is `4841f8210b4399d3a9e69ffda8c0210a60a7272412105eeb47d1d9c420a4efc2`, and its build line is `dotnet build $hostProject --nologo -v q`.

Microsoft documents `-nr:false`/`-nodeReuse:false` as disabling MSBuild node reuse, and states that `dotnet build` passes MSBuild switches through. This supports the proposed explicit switch at the runner's one build command. Sources: https://learn.microsoft.com/en-us/visualstudio/msbuild/msbuild-command-line-reference and https://learn.microsoft.com/en-us/azure/devops/pipelines/troubleshooting

## Authorized step 2

1. Add the existing `.alv-table-scroll` wrapper around the table in `ConfigEntityPanel.tsx`, with `role="region"`, a name derived from `nounPlural` and `tabIndex={0}`. Preserve table semantics, the U-099 actions-cell fix and the existing matrix assertions. Keep this change scoped to `ConfigEntityPanel`; list the five other bare tables as unverified, without claiming they pass.
2. Add `-nr:false` to the single `dotnet build` invocation in `scripts/Invoke-RealBackendWalkthrough.ps1`. Do not change database, test-run or cleanup behavior. Keep the R58 process-classification rule unchanged. The new build command is a proposed fix until a controlled Q5 build demonstrates its behavior in this environment.
3. Parse the changed PowerShell script without executing it. Run one focused existing `ConfigEntityPanel.test.tsx` vitest invocation, one TypeScript check and oxlint on the changed TypeScript file, each once and each capped at five minutes. Stop on any failure and report it without retry. Do not add a unit test that merely asserts the wrapper's literal markup; the existing matrix's no-page-overflow check is the meaningful browser verification.
4. Submit the exact working-tree diff, full file hashes, check commands/logs and the updated source-diff and working-tree inventory. Preserve failed V4 and earlier evidence. Do not stage or commit.

## Deferred decisions

U-103 is a sensible separate candidate because the observed page overflow differs from U-099's row-divider defect. Its exact row and scope need review before append. Q5 must verify the build leaves neither a new reuse node nor an unclassified compiler-server process, with no automatic process cleanup. R7 must pin the reviewed runner hash, updated allowed paths and application diff. Each remains unapproved here. A full V4 rerun is needed to establish that the wrapper actually prevents sideways page scrolling at all six Staff cells; static inspection cannot do so.
