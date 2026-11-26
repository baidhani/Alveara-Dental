# S53 restore-graph comparison

Base `e9718ba` (dependency boundary approved, before slice 1; `src` exported with `git archive`) vs final `23435be`. Source files: `packages_BASE-e9718ba_<project>.txt` and `packages_<project>.txt` (`dotnet list <project> package --include-transitive`).

## Alveara.Api
- packages before: 48, after: 51
- added: `Microsoft.Win32.SystemEvents` 6.0.0, `QRCoder` 1.9.0, `System.Drawing.Common` 6.0.0
- removed: none
- version changes: none

## Alveara.Api.Tests
- packages before: 77, after: 81
- added: `Microsoft.Win32.SystemEvents` 6.0.0, `QRCoder` 1.9.0, `System.Drawing.Common` 6.0.0, `ZXing.Net` 0.16.11
- removed: none
- version changes: none

**Result:** added packages across both projects = the 19.1a four-package graph exactly: **True**; nothing removed or re-versioned: **True**.
