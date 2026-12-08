# ALV-N027 V4 diagnostic Go on R11 (R90)

Date 2026-12-08

**GO for one V4 diagnostic run on the R89-approved R11 source.** I verified the manifest hash and all four source entries. The destination `v4-test5-r7` was absent at review time.

Immediately before launch, recheck the manifest and four source files, HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, the exact 15-entry working tree, the pinned source diff, runner, ledger, matrix config and local Playwright version, the database visibility and residue checks, ports 5072 and 5173, and destination absence. Stop before launch and report any mismatch.

Run this command once from Git Bash.

```bash
V4_MANIFEST_SHA=e9aa1a33c600523eb666b11f167ec6cd610764a02d714cfc3b76c714e8eecb6f bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r11/v4.sh run
```

Use the 600-second runner limit and the 15-minute observation deadline. If execution is unresolved at the deadline, report its state and mark unavailable checks NOT_VERIFIED. Preserve all evidence and leave any residual resources in place for separate review.

Report the exact discovery and execution counts, verdict, child and driver exit codes, before and after gates, process classification, and evidence hashes. Report page overflow and Staff measurements across the three viewports and two themes, including both 390 px cases, plus the axe results against the expected 90 entries. Identify any missing measurements. Disclose pre-existing MSBuild process identities as baseline with unknown provenance. If an empty failed baseline inventory leads to driver exit 78, report both the pre-gate failure and the finalization failure.

Stop after this attempt. Any retry, manual cleanup, application commit or BR-7 run requires a separate decision.
