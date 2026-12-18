# ALV-N042 evidence: private, referenced by identifier and SHA-256

Per the owner's closure order (2026-12-18), raw run logs, walkthrough screenshots and evidence JSON are not published. They name:
- local machine paths;
- the local test-database location;
- generated test-database names;
- the loopback host address.

All of it stays in the owner's private backup, outside the repository.

## Evidence identifiers

| Identifier | What it holds | Its `MANIFEST.sha256` (SHA-256 of the manifest itself) |
|---|---|---|
| `ALV-N042-EV-R01` | R01 focused verification: full client vitest 3058/3058, repo checks, walkthroughs `prescription-workflow` 20/20, `prescriptions` 8/8 and `a3-display` 3/3 on build `75d70af93d88cea4`, screenshots, evidence JSON. 11 files listed. | `d2357c61f6a8b761e6eba4d7551c6006b3d55928b442cedcb3c74b1d5873eb4c` |
| `ALV-N042-EV-R02` | R02 verification: the before-fix 390 px reproduction run, the build log, prescription/route/layout unit runs, static checks, walkthrough `prescription-workflow` runs 1 and 2 (20/20 each, build `573da88afb4d4c38`), screenshots 16–17b and evidence JSON. 24 files listed. | `02c4eaae2afc0a35c248bd1090e67a1d8af196571849923268dc72518b16860c` |
| `ALV-N042-ORIGINALS` | Byte-exact copies of `.alveara/reviews/ALV-N042/` and `.alveara/reviews/ALV-N042-BRIEF/` as they stood before redaction. | `397a58e1ae6eb7bff30b8e6ae52f483e48b77e80b4bcdfd48d46b5c7974ffd97` (`ORIGINALS.sha256`) |

The per-file hashes quoted in the review requests (R01 §6, R02 addendum §6) are lines from these manifests and can be matched against the private files.

## Redactions in the committed copies

| File | Redaction | Original SHA-256 | Committed SHA-256 |
|---|---|---|---|
| `REVIEW-REQUEST-R01.md` | 1 absolute private backup path replaced by `[private evidence ALV-N042-EV-R01]` | `e00e7f57…dd751` | `13579853…7263b` |
| `REVIEW-REQUEST-R02-ADDENDUM.md` | 2 absolute private backup paths replaced, by `[private evidence ALV-N042-EV-R01]` and `[private evidence ALV-N042-EV-R02]` | `a2ead185…e58ea` | `02193a4b…a8758` |

Nothing else was changed in either file. Full hashes are in `../R02.md`.

The brief folder (`ALV-N042-BRIEF/`) needed no redaction:
- its requests and `R02.md` contain no local path, user or machine name, or credential;
- its screenshots show synthetic patients only ("Sample Patient", a 555 telephone number, generated user names);
- they are committed unchanged.

## PDF coverage (as approved)

- **Success: browser proof.** In the walkthrough PRINTING step, Print issues on the server (201) and the server's PDF opens in a `blob:` tab with a `%PDF-` body; `window.print` is never called on the application page. This passed in the R01 and R02 runs.
- **Refusal: unit and API proof.** Unit tests cover "says nothing was printed and closes the tab when the server refuses" and "…when the PDF engine is unavailable". The API refuses an incomplete prescription with `print_incomplete`, checked in the walkthrough step for a prescription saved before the workflow. There is no real-browser refusal step.
