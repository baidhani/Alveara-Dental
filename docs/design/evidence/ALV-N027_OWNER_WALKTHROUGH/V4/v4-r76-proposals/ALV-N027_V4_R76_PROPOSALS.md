# ALV-N027: correction proposals after the failed V4 run (answer to R76)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-08
- **Status:** proposal only. Read-only diagnosis; nothing edited, staged, built, run or committed. No finding appended.
- **Evidence read:** `v4-test5/` (54 files, `hashes.txt` `0f9e6fef…4c7`), `ConfigEntityPanel.tsx/.css` (working copy and `HEAD`), `PeopleTabs.tsx`, `global.css`, `AdminUsersPage.tsx`, `scripts/Invoke-RealBackendWalkthrough.ps1`.

## 1. Staff and configuration table overflow at 390 px

### What the code shows (static, no browser)

- `ConfigEntityPanel.tsx:355` renders every configuration list as a bare `<table className="alv-config-panel__table">` with no wrapper element.
- `.alv-config-panel__table` is `width: 100%; border-collapse: collapse` (identical at `HEAD` and in the working copy). Nothing limits or contains its width. A table cannot shrink below the sum of its columns' minimum content widths, so when those exceed the panel (358 px at a 390 px viewport) the table grows wider (right edge at 468 px). Every ancestor is `overflow-x: visible`, so the page scrolls sideways.
- The Staff list (`PeopleTabs.tsx:116-118`) has five columns: Name, Job title, Login account, Status and Actions. Actions holds the Edit and Deactivate buttons, the owner note and row actions.

### Did the U-099 edit cause it?

The working diff for this area only moves the flex layout from the `<td>` to a `<div>` inside it. It adds a comment to the CSS and changes no widths. Before and after, the actions content is a wrapping flex row (`flex-wrap: wrap`). The containment gap (a bare table, all ancestors `visible`) is the same at `HEAD`. So the mechanism does not depend on U-099. Whether the old flex `<td>` happened to give a smaller minimum width cannot be settled without rendering the committed code. That stays **not established**, and this proposal does not rely on it.

Revision 4 is the first matrix version to open the Staff tab at 390 px (`05-configuration-staff`), so the overflow is newly observed, not necessarily new.

### Proposed product change (the pattern the project already uses)

The project already has a reviewed pattern for exactly this case (ALV-N027, F-162):

- `global.css:75-77`: `.alv-table-scroll { max-inline-size: 100%; overflow-x: auto; }` plus a `:focus-visible` ring;
- used as `<div className="alv-table-scroll" role="region" aria-label="… (table)" tabIndex={0}>` around the table in `AdminUsersPage.tsx:171` and `PatientAppointmentsTab.tsx:55`.

Proposed diff (one file, `src/alveara-client/src/components/ConfigEntityPanel.tsx`; indentation abbreviated):

```diff
           {visibleRows.length > 0 && (
+            <div className="alv-table-scroll" role="region" aria-label={`${nounPlural} (table)`} tabIndex={0}>{/* ALV-N027 (U-103 proposed): scrolls inside, never the page */}
             <table className="alv-config-panel__table">
               …
             </table>
+            </div>
           )}
```

- **Table semantics** stay the same (same `<table>`, `<th>`, `<td>`; the U-099 actions-cell `<div>` stays).
- **Accessible name:** the region is named "<list name> (table)" from the panel's own `nounPlural` (for example "staff members (table)"). That matches the existing "User accounts (table)" wording.
- **Keyboard:** the region takes focus with `tabIndex={0}`, so a keyboard user can scroll it with the arrow keys. The buttons inside stay in the normal tab order.
- **Visual affordance:** the browser's own horizontal scrollbar, plus the existing `:focus-visible` ring on the region. No new CSS is needed.
- **Scope:** one change in `ConfigEntityPanel` covers every list built from it, i.e. the configuration lists in `PeopleTabs.tsx`, `SimpleTabs.tsx` and `ConfigurationHubPage.tsx`, including Staff.
- **Deliberately out of scope** (other bare `alv-config-panel__table` uses, not measured by the matrix): `backup/ArchivePanel.tsx:25`, `backup/BackupLists.tsx:54,177`, `configuration/AvailabilityTab.tsx:404` and `configuration/BlockOverlapNotice.tsx:33`. I propose listing them in the new finding as "same pattern, not verified". The reviewer can widen the scope instead.

### Tests that would come with it (designed, not written)

- **Unit (vitest, `ConfigEntityPanel` test):** the rendered table's parent is a `region` named "<nounPlural> (table)" with `tabIndex` 0 and class `alv-table-scroll`. Failure path: with no rows, no region or table is rendered (the empty state as now).
- **Browser:** the existing matrix test 5 already checks for no sideways scroll at 1280, 390 and 200% zoom, in light and dark, on Staff. A full V4 run is the proof. Nothing is loosened.

### How to record it

I propose a **new finding, U-103** ("Configuration lists scroll the page sideways at 390 px; the table is not contained"), not an extension of U-099. U-099 is about row-divider alignment, which passed in every cell measured; this is a different defect with a different fix. The finding would cite V4 evidence `v4-test5/out/slice2-matrix-evidence.json` (`05-configuration-staff/390/light/sideways-overflow-px` = 78) and the culprit line. Not appended until approved.

## 2. MSBuild node reuse after the runner's build

### What the code shows

- `scripts/Invoke-RealBackendWalkthrough.ps1:94`: `& dotnet build $hostProject --nologo -v q` (skipped only with `-SkipBuild`). With no switch, MSBuild keeps a reuse node alive after the build; V4 observed exactly that (PID 50280, `MSBuild.dll … /nodemode:1 /nodeReuse:true`, started 00:58:27, during X).
- The runner is pinned at SHA-256 `4841f8210b4399d3a9e69ffda8c0210a60a7272412105eeb47d1d9c420a4efc2` (last changed in `c5f86af`).

### Proposed change (preferred: the explicit switch)

```diff
-            & dotnet build $hostProject --nologo -v q   # the chain host project builds the API and the test-support library with it
+            & dotnet build $hostProject --nologo -v q -nr:false   # … ; -nr:false: no MSBuild node stays running after the build (ALV-N027 V4, R76)
```

- `dotnet build` passes MSBuild switches through, and Microsoft documents `-nodeReuse:false` (short form `-nr:false`) as turning node reuse off.
- I prefer this to the environment variable `MSBUILDDISABLENODEREUSE=1`: the switch is visible in the command and scoped to this one build, and it doesn't rely on an environment variable the MSBuild documentation calls possibly unsupported.
- **The R58 rule is unchanged:** any new MSBuild process still counts as NOT_VERIFIED.

### A second risk this does not cover (disclosed, not proposed)

The C# compiler server (VBCSCompiler, run by `dotnet.exe`) can also stay running after a build. In V4 none appeared as new, presumably because none was started or one was already running. If one appears in a later run, R6 classifies it as UNIDENTIFIED, so NOT_VERIFIED. The build property `-p:UseSharedCompilation=false` would prevent it, at the cost of slower builds. I suggest the controlled check below decides whether it is needed, rather than adding it now.

### Pins that would change

- `scripts/Invoke-RealBackendWalkthrough.ps1` gets a new hash. It sits outside `src/`, so it adds a **14th working-tree entry** (` M scripts/Invoke-RealBackendWalkthrough.ps1`).
- The driver's frozen values must then change, as a reviewed **R7** source: `ALLOWED` (14 entries) and `EXP_DIFF` (the `src` diff gains the `ConfigEntityPanel.tsx` wrapper). The runner itself is not hash-pinned by the driver today; I propose R7 adds `EXP_RUNNER` (the new runner hash) as a gate check, so the run proves it used the reviewed runner.
- The BR-7 manifest revision (later) must list both files.

### Proposed controlled verification (before any full V4)

A new probe **Q5** (needs its own Go). It runs only the build, the same command the runner uses (`dotnet build <hostProject> --nologo -v q -nr:false`), under the same before and after gates and process inventories as Q4, into the fresh folder `v4-probes/Q5`. It passes only if the build exits 0, all gates pass and classification is 0, meaning no new MSBuild and no new compiler-server process. If a compiler server appears, Q5 fails, and that decides the `UseSharedCompilation` question with evidence. Q5 touches no database, no browser and no port.

## 3. Plan and freeze (nothing below is done yet)

| Step | What | Needs |
|---|---|---|
| 1 | Review of these proposals | reviewer |
| 2 | Product edit: `ConfigEntityPanel.tsx` wrapper and its unit test; runner `-nr:false` | approval; then vitest on the touched files, `tsc`, oxlint (each ≤ 5 min) |
| 3 | Append U-103 to `docs/stabilization/UNASSIGNED_FINDINGS.md` | approval |
| 4 | Driver R7 (`ALLOWED` 14, new `EXP_DIFF`, `EXP_RUNNER`, Q5 mode), new manifest, diff, ZIP | static review |
| 5 | Q5 build probe into `v4-probes/Q5` | separate Go |
| 6 | V4 again into a fresh folder (R7 would name it `v4-test5-r7`; `v4-test5` stays as the failed record) | separate Go |
| 7 | Only after a V4 PASS: application commit, BR-7 manifest revision, BR-7 | separate decisions |

**Preserved as is:** V3, Q1, Q1-r5, Q2, Q3, Q4, Q4-r6 and the failed V4 folder `v4-test5`. The Playwright error context the runner left at `src/alveara-client/test-results/` (gitignored) also stays untouched.

**Stop rules:** no edit, build, browser, probe, stage or commit until each step's approval. Any failure stops the sequence and is reported without retry.
