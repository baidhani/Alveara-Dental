# ALV-N037 evidence: private, referenced by identifier and SHA-256

Per the owner's closure order (2026-12-18), raw run logs, full run output, evidence JSON and the manifests are not published. They name local machine paths, generated test-database names and the loopback host address. They stay in the owner's private backup, outside the repository.

## Evidence identifiers

| Identifier | What it holds | Its manifest (SHA-256 of the manifest itself) |
|---|---|---|
| `ALV-N037-EV-BRIEF` | Brief capture run: log and current-screen captures. 5 files listed. | `a6e44156a040575b5812e693fd52ab7d9229a8f85acfbf8d894259b9d21aba02` |
| `ALV-N037-EV-IMPL` | Implementation verification. **81 files** listed. This manifest supersedes the original 62-file manifest (`5e8d8c51110143b99e3fc7e8a6d81cd7125e6127c4921ddb8d730436a615d8ef`) named in R01. Contents: Safety runs 1–2 (locator and encoding diagnosis), run 3 (before F-1: 390 px focus covered by the status line), run 4 (16/16), and the access-fix run (16/16, log `8be68a489051044f328f63d95e8668aa60f38a99e2cf22cf5a4089d8ee94966a`); encounter-chart 2/2; full vitest 3067/3067. | `910b3e81c01f19944d48f12e70f6ce7ec6356fc87dd0df662e9ebdf0f9cc379d` |
| `ALV-N037-ORIGINALS` | Byte-exact copies of `.alveara/reviews/ALV-N037/` and `.alveara/reviews/ALV-N037-BRIEF/` before redaction (after the ordered addendum wording correction). 18 files listed. | `135a7a55f3e9e6f527942418edc557392da9086c6f5be665fd958e740ea597ed` (`ORIGINALS.sha256`) |

## Redactions in the committed copies

| File | Redaction |
|---|---|
| `REVIEW-REQUEST-R01.md` | The private folder name is replaced by `ALV-N037-EV-IMPL`. |
| `REVIEW-REQUEST-R01-ADDENDUM-01.md` | The private folder name is replaced by `ALV-N037-EV-IMPL`. |

Nothing else was changed. The hashes are in `../R01.md`.

The brief folder needed no redaction. The six committed screenshots in this folder show synthetic data only: the patient "Cy Clear", a 555 telephone number, and generated user names. They are copies of files in `ALV-N037-EV-IMPL` (run 4).
