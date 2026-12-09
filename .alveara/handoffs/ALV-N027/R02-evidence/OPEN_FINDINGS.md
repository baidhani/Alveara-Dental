# ALV-N027 R02: open findings and proposed dispositions

Source: `docs/stabilization/UNASSIGNED_FINDINGS.md` at `0c4cff2` (unchanged by this package). **Every disposition below is a proposal for the reviewer's and owner's decision; none is applied.**

## A. Findings tied to ALV-N027 surfaces or its verification

| Finding | Ledger status | Summary | Proposed disposition |
|---|---|---|---|
| U-054 | UNASSIGNED | Flaky client MFA enrolment test (two signatures) | Carry to ALV-N028: diagnose before the consolidated client run |
| U-072 | UNASSIGNED | Flaky client backup notification test; it stopped campaign 3 | Carry to ALV-N028, as U-054 |
| U-094 | OPEN (scope question) | Server-built ISO dates, outside slice 8 scope | Owner decision: a follow-up date-format story, or accept as a known limit |
| U-095 | OPEN | Server-built ISO dates (second surface) | As U-094 |
| U-096 | OPEN | W1 calendar data-load error in campaign 2; cause unknown; not recurred | Carry to ALV-N028 as a watch item |
| U-104 | OPEN | Final-tree BR-7 attempt 1, matrix test 7 (390 px dark) patient load error; cause unknown; attempt 2 passed | Carry to ALV-N028 as a watch item, alongside U-096 |
| U-103 | FIXED for Staff; STAYS OPEN | Five related bare tables unverified at 390 px: `ArchivePanel`, `BackupLists` (two), `AvailabilityTab`, `BlockOverlapNotice` | **R02 scope determination:** outside the frozen scope (slice 2 rule: F-162/F-163 tables fixed only if they reproduce; none of the five pages is in the frozen 10-page matrix; none observed failing). Proposed: explicit limitation, checked in ALV-N028's visual run |
| U-091 | OPEN in the ledger; **fixed in R02** (`57ca6fd`) | Sidebar "AD" mark next to "DentalKeep" | `DK`, the design direction approved in R137; component test proof; ledger update at closure |
| U-100 | OPEN | Design request: fixed place for the Tab layout control | New design story (owner request from the walkthrough) |
| U-101 | OPEN | Design request: denser Details layout | New design story |
| U-102 | OPEN | Design question: side-menu group lock (D-05), Expand/Collapse all, styling | New design story; revisit D-05 |
| U-082 | OPEN (decision recorded) | Tooling correction | Keep as recorded |
| U-084 | OPEN (record only) | Owner: record only, no D1 schema change | Keep as recorded |
| U-085 | OPEN (record only) | No permanent trace/API-log capture in the shared walkthrough | Keep as standing rule |

## B. Unassigned findings logged during ALV-N027, not part of its acceptance
U-055 to U-061, U-064, U-065, U-069, U-070, U-073, U-074, U-077, U-080, U-086. **Not individually reviewed for this package.** Proposed: an owner triage before ALV-N028's contract is frozen; flaky-test items among them (for example U-065) go with U-054 and U-072.

## C. Earlier findings outside ALV-N027 scope
U-001 to U-009, U-012, U-018, U-019, U-032, U-033, U-041, U-048, U-051 and the other pre-ALV-N027 rows keep their existing ledger status and assignments (brief section 2 records the out-of-scope rulings). No change proposed.

## Closed by owner recheck in this package's tail
U-097, U-098, U-099 (passed 2026-12-08, `0c4cff2`). Owner note on built-in payment methods: by design, no finding.
