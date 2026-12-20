# ALV-N039 Phase B evidence: private, referenced by identifier and SHA-256

Per the owner's closure order (2026-12-19), raw run logs, JSON reports, console output, traces, negative-control output and the manifest are not published. They name local machine paths, generated test-database names and the loopback host address. They stay in the owner's private backup, outside the repository.

## Evidence identifier

| Identifier | What it holds | Manifest (SHA-256 of the manifest itself) |
|---|---|---|
| `ALV-N039-PB-IMPL` | All Phase B implementation verification. **395 files** are listed. | `266373d97831f3af07973f4c03818675f1d4ecdb981d09b7336e281ff037a300` |

The manifest covers these folders:
- R01 walkthrough runs 1 to 5;
- the dependent walkthroughs;
- the repository-check rerun;
- the R02 review-fix material: the negative-control output, the pre-fix and fixed `workspaceCounts.ts`, and the `patient-workspace` and `prescription-workflow` runs (`ALV-N039-PB-R02`);
- the R02-B finalize run (`ALV-N039-PB-R02-B`).

## Key reports

| Run | Result | Report SHA-256 |
|---|---|---|
| R01 `patient-workspace` (run 5, build `7ead41cbfc752ef8`) | 20/20 | `dd724b948a04ceee7f953c56b43b0c032736b32f1615f23c9cd5029f724e801d` |
| R02 `patient-workspace` (build `219813a9f048a9dc`) | 20/20 | `de535506322314531208b4bcb2424e7698e5f2a33944fba5453e3f493d1cdccd` |
| R02 `prescription-workflow` (`1 → 0`, build `219813a9f048a9dc`) | 20/20 | `0d70d1a0c5888af6a26ef465f3f44d1610268db437d40801f44c1456c7be4aeb` |
| R02-B `prescription-workflow` (`2 → 1`, build `219813a9f048a9dc`) | 20/20 | `2d01c8aa5456b53d27fd12951fc98c1ce03e517161c8dc084b07148af306f2f9` |

## Committed images

All of the following show synthetic data only:
- `../screenshots/` (implementation): the walkthrough patient "Gus Hale", 555-010 telephone numbers and generated user names such as `dentist-<number>`.
- `../../ALV-N039-PHASE-B-BRIEF/sketches*/`: invented patients and figures.

None of the 30 PNG files carries a text, EXIF or time chunk (checked at closure).

## Redactions

None. No committed review document contains a private path.
