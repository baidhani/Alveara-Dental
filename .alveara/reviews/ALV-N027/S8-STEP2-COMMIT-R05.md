# ALV-N027 slice 8 Step 2 commit — review R05

- Date: 2026-12-04
- Reviewed commit: `016ee811517eac8ee85d2054fe028a94320ef8f5` (150 files; 7 commits ahead of `origin/main`)
- Decision: **Step 2 accepted. GO to write and present Step 3a code under the approved plan. Step 3a runs and commit, later substeps, push and checkpoint need separate decisions.**

The commit includes the client formatter store and session path, settings control, five direct date-site conversions, hooks in the detected rendering components, hard type-aware and per-component checks, form inventory row 47b and allowlist entry, the Step 1 plan correction, evidence and six immutable reviews. The evidence note retains all three failed runs and reports the final full suite as **2797/2798, not green**, with only the exact U-054 line-68 signature. The 117-component renderer list and guard 10/10 output are retained. The exact commit contains the reported 150 files. Sample committed-blob hashes for the evidence note, formatter store, static checker and final full-suite output match the reported values.

**Count correction for the handoff:** the Step 2 evidence folder has 18 files: 16 run outputs, one renderer-list file and one evidence note. The handoff's phrase "17 run outputs and the renderer list, plus the note" overcounts by one. The evidence note's per-file table is accurate, so no evidence file needs rewriting. Record the count correctly in the next PROGRESS entry if repeated.

Step 3a covers the group C calendar, appointment panel and history, schedule, and flow headings and cards. Before its runs, show each display conversion and assertion change tied to its inventory site; keep ISO data, keys, URLs, inputs and comparisons unchanged. The hard date guard and per-component hook check remain gates. ALV-N027 remains open.
