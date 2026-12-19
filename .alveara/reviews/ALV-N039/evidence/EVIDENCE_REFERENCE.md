# ALV-N039 evidence: private, referenced by identifier and SHA-256

Per the owner's closure order (2026-12-19), raw run logs, JSON reports, console output, probe output and the manifests are not published. They name local machine paths, generated test-database names and the loopback host address. They stay in the owner's private backup, outside the repository.

## Evidence identifiers

| Identifier | What it holds | Its manifest (SHA-256 of the manifest itself) |
|---|---|---|
| `ALV-N039-EV-BRIEF` | Brief capture run, named in the brief. | not re-hashed at this closure |
| `ALV-N039-EV-IMPL` | Phase A implementation verification, R02 to R05. **487 files** are listed, including the earlier 76-file R02 manifest (`3a84260abf2dd30ca39aa63f5cba6f7234997a2e71be21b2439cb7ab833691da`), which this manifest supersedes. | `8c256df2f58259fa680dea0503cd3f27b2a98118567cc610324f6fdaf47b7036` |
| `ALV-N039-ORIGINALS` | A byte-exact copy of `REVIEW-ADDENDUM-R05.md` before redaction. 1 file listed. | `b138d0d90d944d3918bccaa572a315c09443fbed0807fe6b1e243bd25dc02e7b` (`ORIGINALS.sha256`) |

`ALV-N039-EV-IMPL` holds these run folders:

- **R02:** walkthrough runs r1 to r4, and the History overflow probes against the current and the pre-N039 build.
- **R03:** workspace runs r1 to r3 and registration run r1.
- **R04:** workspace runs r1 and r2.
- **R05:** workspace runs r1 to r5, `r05-negative-control` and `r05-workspace-final` (19/19).

## Redactions in the committed copies

| File | Redaction |
|---|---|
| `REVIEW-ADDENDUM-R05.md` | The absolute private evidence path is replaced by `ALV-N039-EV-IMPL`. |

Nothing else was changed. The hashes are in `../R05.md`. The other review documents in this folder and in `../ALV-N039-BRIEF/` contain no private path and are committed as written.

## Committed screenshots

The committed screenshots are in `screenshots/`, `screenshots-r02/`, `screenshots-r03/`, `screenshots-r04/` and `../ALV-N039-BRIEF/screenshots/`. They show synthetic walkthrough data only:

- the patients "Cal Lee", "Gus Hale" and "Probe Hist…";
- 555-010 telephone numbers;
- `.test` and `example.com` email addresses;
- generated user names such as `desk-<number>`.

They carry no PNG text or EXIF metadata (checked at closure).
