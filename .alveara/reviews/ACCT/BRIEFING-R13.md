# ALV-N030-C02 Briefing R13 — Independent Review

**Decision:** CHANGES_REQUIRED

**Reviewed package:** `Alveara_Briefing_ALV-N030-C02_67bfb35_ADDENDUM-R13.zip`  
**Package SHA-256:** `ADEAE392AC2B3030DCBEEB2142F9ED0A647E33A76BE85E023A17A4E53D8E7F5D`  
**Brief commit:** `67bfb3583c781b58bdb3c40b93e88c88b0afb76c`  
**Scope reviewed:** R13 dependency-boundary amendment to section 19 only

## Integrity result

- All 18 files listed by `MANIFEST.json` are present and match their SHA-256 values.
- `SECRET_SCAN.md` reports no matches.
- The package states that both temporary project-reference edits were reverted and that no implementation code was written or committed.

## Substantive dependency decision

The owner's decision to accept QRCoder `1.9.0` with its two restored transitives is acceptable in principle:

- `QRCoder` `1.9.0` directly references `System.Drawing.Common` `6.0.0` for its `net6.0` asset;
- `System.Drawing.Common` `6.0.0` brings `Microsoft.Win32.SystemEvents` `6.0.0`;
- QRCoder's SVG renderer is the selected product path and does not require the bitmap/System.Drawing renderers;
- the packages are identified as MIT-licensed, and the captured restore reported no vulnerable packages; and
- S53 now requires exact restore-graph, publish-output, source-usage, licence, vulnerability and working-SVG evidence.

No architectural redesign, client-side QR generation, or hand-written QR encoder is required by this review.

## Required correction

### CR-1 — make every controlling dependency statement describe the same four-package graph

R13's table and evidence correctly describe four packages in the approved restore boundary: two direct package additions and two transitive packages. Two controlling statements still contradict that boundary:

1. Section 19.1 D1 still says QRCoder has **“no further dependencies.”**
2. Section 19.1a still says **“Exactly two packages are added. No third package is added.”**

Those statements cannot coexist with the R13 table or with the stop rule. They could cause implementation or review to treat the accepted transitives as a violation, or incorrectly describe the shipped dependency surface.

Revise them to state, in substance:

- exactly **two direct PackageReferences** are added: QRCoder `1.9.0` to `Alveara.Api` and ZXing.Net `0.16.11` to `Alveara.Api.Tests`;
- the complete approved new restore graph contains exactly **four packages**: those two direct packages plus `System.Drawing.Common` `6.0.0` and `Microsoft.Win32.SystemEvents` `6.0.0` transitively through QRCoder;
- ZXing.Net has no additional transitive package in the observed restore graph; and
- any new package or version outside those four stops implementation and requires review.

The table, 19.1c and S53 may otherwise remain as written.

## Authorization state

R12's Stage 1 approval remains the last effective authorization, but slice 1 must remain paused because its approved dependency boundary was exceeded and R13 is not yet approved. Stage 2 remains unauthorized.

## R14 route

Submit a records-only R14 package correcting the two contradictory statements above and mapping the correction in `REVIEW_REQUEST.md`. Do not add product code, package references, tests, migrations or configuration before approval. No new owner decision is needed unless the dependency graph changes again.
