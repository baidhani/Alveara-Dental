# ALV-N027 BR-7 final tree: attempt 2 addendum to the frozen manifest (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-08
- **Status:** **DRAFT, not frozen.** Prepared under R126. Freezing it needs your approval of this file's SHA-256. It is then committed byte-unchanged as `docs/design/ALV-N027_BR7_FINAL_ATTEMPT2_ADDENDUM.md` with PROGRESS.md, in one documents-only commit whose only parent is `88136c369e6337cf15c79645a3c0a211c31a1157`. That commit's full SHA is recorded externally, and the run's Go quotes it.
- **The base manifest is unchanged:** `docs/design/ALV-N027_BR7_FINAL_MANIFEST.md` revision 2, SHA-256 `1d2f5ce2…0260`, frozen at `caf9071`. Every rule in it still applies except the four replacements in §2. This addendum governs **attempt 2 only**.
- **Attempt 1 stays its own record:** `4bf710c`, under `docs/design/evidence/ALV-N027_BR7_FINAL/attempt-1-failed/`. So do the U-104 diagnostic (`88136c3`), the MSBuild watches (a, a2) and the fixture runs. Their verdicts are not merged with attempt 2.

## 1. Why an addendum

Since the freeze `caf9071`, HEAD gained only evidence and document commits: `4bf710c` (attempt 1 and U-104), `88136c3` (U-104 diagnostic evidence), and the ledger and `.gitattributes` changes they carry.

- **Unchanged:** `git diff --name-only caf9071 88136c3 -- src scripts` is empty, so the tree under test (`src`, `scripts`) is the same as the one the manifest froze.
- **Why the old freeze checks now fail:**
  - P1 (HEAD = `caf9071`) and P2 (the diff from `fbf3d12` is exactly the four freeze paths) can no longer hold.
  - Table B's `.gitattributes` pin changed: the two evidence `-text` rules were added.

## 2. Replacements for attempt 2 (everything else as in manifest revision 2)

| Item | Manifest revision 2 | Attempt 2 |
|---|---|---|
| P1 | HEAD = `caf9071`, sole parent `fbf3d12` | HEAD = the externally recorded attempt-2 freeze SHA (quoted by the run's Go); sole parent `88136c369e6337cf15c79645a3c0a211c31a1157` |
| P2 | diff from `fbf3d12` = the four freeze paths; manifest and companion pins | diff from `88136c3` = exactly `PROGRESS.md` and this addendum; the committed addendum equals the approved SHA-256 (quoted by the run's Go). **Also:** at HEAD, the frozen manifest is still `1d2f5ce2…`, `expected-axe-keys.txt` `5838db14…` and `expected-screenshots.txt` `f54829dd…` |
| P2c `.gitattributes` | `4e7c6b16…0c52` | `3f1004c66981f34d929fb2b325795504231393c23b20276b5caf6fb98b6fb6de` (the same three earlier rules plus the two scoped evidence rules) |
| `<S>` and sibling files | `scratchpad\br7-final-run` | `scratchpad\br7-final-run-2`, with `br7-final-run-2.driver.out` and `br7-final-run-2.driver.exit.txt`; all three must be absent |

**Unchanged:**
- P2a: the 16 `src`/`scripts` blobs pinned, still the exact set differing from `4c971ad`;
- P2b: the K4 skip list;
- the configs, Playwright 1.63.0, P3 (the three exclusions), P4 to P8;
- B, M and X with their counts, skip identity and caps;
- the process boundary (§3.2), including the baseline-inventory launch guard;
- fresh output and every §4 evidence check;
- the stop rules, the elapsed-time rule, finalization, and the provisional versus authoritative status.

## 3. Quiet-window coordination (R126)

1. **Before the run Go:** you finish or pause known build-producing work in other chats and tools, for example Codex sessions that run `dotnet build` or `dotnet run` in this repository.
2. **The process boundary stays unchanged.** Pre-existing processes are baseline and are disclosed. A new MSBuild reuse node, compiler server or unidentified process during X makes the boundary NOT_VERIFIED, **whatever its ancestry**. Codex ancestry is no exemption.
3. **Nothing is stopped or removed** by the run, before it or after it.
4. **The U-104 temporary client files** (`src/alveara-client/diag-u104.config.ts`, `src/alveara-client/e2e/diag-u104-patient-load.spec.ts`) must be absent. P3's three-entry tree check enforces this; both were confirmed absent at drafting.

## 4. Scope

This is the frozen BR-7 scope with no diagnostic capture: no trace, API log, extra reporter, retry or U-104 listener. The U-104 diagnosis and its non-recurrence stay separate findings.
