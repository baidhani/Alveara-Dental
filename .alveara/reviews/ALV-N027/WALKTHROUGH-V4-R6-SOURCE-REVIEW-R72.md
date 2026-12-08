# ALV-N027 — V4 R6 source review (R72)

Date: 2026-12-08

## Decision

**R6 source and its independent manifest are approved for Q4-r6 consideration.** This is a static source approval, not a Q4 Go. V4 execution, the application commit and BR-7 remain blocked.

## Independent verification

- `v4-r6-source.zip`: 19,177 bytes, SHA-256 `43acba2a0da5faa3215b2d8998a9a804742da1935d4cf9b6c503dd2f5b89d2fd`. Its six entries match the reported sizes and SHA-256 hashes.
- `v4.sh`: 28,195 bytes, SHA-256 `22f056372aa848ca1eabfc149eef94369a9f431c0e0df9af714dc912edce1ff3`, with no CR bytes. The other three source files are byte-identical to R5. The independent `v4-r6.sha256` manifest has SHA-256 `6bd469f888804013e59df01fe0e6572de5027f135236210c46c5de47713fb3c9` and pins exactly those four files. The submitted R5-to-R6 diff has SHA-256 `3bee38ad6a8e1f5c4870717ff752bcdde7d6963293023f1e55e97a051d69caed`.
- The one functional change inserts `Where-Object { $_.ProcessId -ne $PID }` in the inventory PowerShell pipeline before row formatting. Bash escaping preserves the PowerShell `$` variables. This excludes only the inventory process's own live PID; it does not exclude other PowerShell commands, `Get-CimInstance` commands, or processes whose command lines contain `Alveara`. Inventory exit and metadata checks, PID-plus-creation-time comparison, and V4-related classification precedence are unchanged.
- The affected paths are Q4 and the eventual V4 run, which take process inventories. Q1–Q3 are records of R5 and do not validate the changed R6 source. Q4-r6 is needed to verify the filter in the actual environment.
- Repository HEAD is `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, with the expected 13 working-tree entries. The raw `git diff -- src` SHA-256 is `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. `v4-probes/Q4-r6` is absent.

## Next decision

A separate Q4-only Go may authorize one run of `v4-plan-r6/v4.sh q4` into the fresh `v4-probes/Q4-r6` folder, with `V4_MANIFEST_SHA=6bd469f888804013e59df01fe0e6572de5027f135236210c46c5de47713fb3c9`. Recheck source and manifest hashes and folder absence immediately before execution. Report discovery, both gate phases, both process inventories and their classification, output-directory contents, exit code and evidence hashes. Preserve all previous source sets and failed Q4 evidence. A Q4 pass would not automatically authorize V4.
