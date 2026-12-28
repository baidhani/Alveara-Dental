Written for: the independent reviewer of RC-PRE-N013.

# R05 resume: review note (evidence package, not a verdict)

Session CC-20261219-usk5, 2026-12-22. No test, window, chain or closing step was run for this note, and no verdict is issued.

## Manifest

- Private evidence identifier `r05-resume/manifest-final-R01.json`, SHA-256 `83a8608fe8e866516ac5223624e8596a495f7710c53130218a47ac9795340896`. Its bytes are unchanged.
- Resume verifier, final config, `verify --require-complete`: **PASS**. 135 covered = 131 reused + 4 fresh, 0 owed. 135 entries, each `(window, step ID)` exactly once.

| Evidence source | Run | Steps |
|---|---|---|
| R04 official Window 1 (approved carry-forward) | `20261221-225159-w1-fdc1f361` | 34 reused |
| R05 official Window 2 | `20261222-105620-w2-a4e74819` | 73 reused |
| R05 diagnostics | `20261222-121452-diag-w2-e9c6096b` | 24 reused (W42–W63, G, X) |
| R05 resume run (`RESUME-not-a-window/1`) | `20261222-145358-resume-w2-d7f1f775` | 4 fresh (W41, build-identity-end, L2-end, S2) |

The official R05 Window 2 verdict remains **FAIL, stopped at W41**. The later W41 pass is recorded separately, from the resume run, in W41's history beside the official failure.

## Supplemental scan of saved evidence (official Window 2, 73 reused steps)

**Existing coverage:** none.
- Window 2 stopped before S2, so it holds no secret scan and no S2 record.
- The resume run's S2 covered only its own 35-file folder.
- No other scan covered these files.

**Scope:**
- Every file the final manifest hashes for the 73 official entries.
- The Window 2 records the verifier reads (`window.json`, `steps.jsonl`, `window-verdict.json`, `reports/build-identity.json`, `reports/leak-start.json`).
- The environment report used for browser and pin equivalence.
- 993 files in all, every one inside the run folder. Every pinned file matched the manifest (0 missing, 0 altered).
- They were copied byte-verified into private scratch storage, and the scan ran on the copy. Nothing was written to the official folder.
- Scope list: private evidence `r05-resume/w2-scan/scope-list.txt`, list SHA-256 `5e3f1be6bf6b6f66589df6c724e6fe70d3b3ea878635721394ca1cdedd99cd78`. Per-file digests are in `scope.json`.

**Scanner:** the frozen R05 `scripts/stage2/SecretScan.mjs`, unchanged. These are the same patterns as stop rule S-8.

| Scan (private evidence) | SHA-256 | Scanned | Unscanned | Hits |
|---|---|---|---|---|
| `r05-resume/w2-scan/supplemental-scan.json` | `edf62e981aa6f4cb39d32663beb62389414dceb0f4a45fdc796a5ed529283e9e` | 991 | 2 | 0 |
| `r05-resume/w2-scan/supplemental-scan-zip-contents.json` | `fc64dccb51c3c3c07a958941dc492f2c351d5e44acc19b178843c94266acf87d` | 50 | 0 | 0 |

- The 2 files left unscanned in the first pass are W36's patient export packages (`out/W36/*.zip`). The scanner does not read compressed files as text.
- Copies of both packages were extracted in private scratch and their 50 entries scanned (40 JSON, 3 HTML, 2 TXT, 2 PDF, 3 PNG): 0 hits.

**Limitation**, the same as the official S-8 rule: binary formats (PNG screenshots, PDF streams) are scanned as raw bytes, not decoded. This applies equally to every official S-8 scan in this programme.

**Result:** the 73 reused official Window 2 passes have complete supplemental scan coverage, with 0 hits. There is no open gap. Window 2's original S2 status is left intact: it never ran.

The separate W41 diagnostic traces contain session cookies. They are not part of this package and stay private.

## Unchanged

- R04 Window 1: 208 files. R05 Window 2: 1,073 files. Both match their preflight hash lists, 0 differ.
- The diagnostic run (454 files) and the resume run (38 files) are intact, and the manifest verify passes.
- R04 and R05 worktrees are clean at `77a17a55…` and `bd413ad5…`. Local `main` is still `8361b154`. `.colaberry/` is untouched.

## For decision

What is established: **135 steps have verified, hashed evidence.** The 73 reused official Window 2 steps now also have supplemental secret-scan coverage.

What is not decided here: **whether to accept this combined evidence as the RC-PRE-N013 Stage 2 result.** That decision belongs to the independent review.
