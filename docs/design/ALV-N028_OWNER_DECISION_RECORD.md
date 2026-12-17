# ALV-N028 owner decision record

Decisions for the ALV-N028 preflight, answering the decision packet in `docs/design/ALV-N028_PREFLIGHT_PROPOSAL.md` (revision 2, `b238211`, section 5). The reviewer's recommendations are in `.alveara/reviews/ALV-N028/PREFLIGHT-R01.md`.

## 2026-12-11: decision packet OD-1 to OD-8

**Owner's words:** "I accept OD-1 to OD8 with one addition to OD1. Add support to Firefox as well."

Each decision below is recorded as accepted on the terms of proposal revision 2 and the reviewer's conditions. The only change is the Firefox addition to OD-1.

| Id | Decision | Conditions carried into the work |
|---|---|---|
| OD-1 | **Supported browsers for this release: Chrome, Edge and Firefox** (owner addition: Firefox). Safari and every other browser are recorded as unverified. | Firefox becomes tested scope: a Firefox Playwright project, the mocked suite under Firefox, and a Firefox set of real-backend walkthroughs, including the time fields (F-068, ledger row L028). This is proposal group G10, and Stage 2 component S2-F. Firefox defects found are fixed before the freeze, like any other release blocker |
| OD-2 | U-019: apply the existing PD-24 clinical read rule to document names in the readable export | Prove authorized and unauthorized output, including any other existing document visibility restriction |
| OD-3 | U-108: fix before the freeze | Bind replay to the normalized submitted request and reject a different body. Cover existing/legacy replay records, identical retries and differing details. Do not log private staff data or passwords |
| OD-4 | U-003: if it reproduces, fix before the freeze | The editor is unavailable until its note loads. Test the delayed-load case without discarding the user's intended input, then correct the timing-sensitive tests |
| OD-5 | Retained 16: as recommended in proposal section 5 | Routine test fixes and watch dispositions adopted. U-069 fixed; U-058 fixed; U-055 reviewed, and any anonymous sensitive disclosure corrected (full security readiness stays in ALV-N014). U-056 stays in ALV-N044, U-057 in ALV-N045. U-086 per OD-8 |
| OD-6 | Untriaged findings: as recommended | U-001, U-002, U-007, U-094 and U-095 fixed before the freeze if narrowly scoped (server dates as structured fields, never parsed prose). U-004 and U-005 go to **ALV-N046** (clinical-record links), unless a verified integrity issue needs a fix before the freeze. U-006: keep the current grantable editing permission (question a); move catalogue management to a practice-level page in **ALV-N047** (question b). U-100 to U-102 stay in ALV-N039 |
| OD-7 | Recorded clinical limits kept, explicitly unresolved at the release gate, with no clinical sign-off implied | Medication-reference limitation and warning preserved. Follow-up owners: F-105/PD-12 -> **ALV-N048**; F-091/PD-09d -> **ALV-N049** (display stays in ALV-N043); PD-06/OD-37 -> **ALV-N050** |
| OD-8 | U-086: fix after reproducing the cancellation classification | Show that a genuine SQL fault still reports as a fault |

**Story ids ALV-N046 to ALV-N050:** approved through OD-6 and OD-7. As with ALV-N037 to ALV-N045, the agent writes their plan, status and ledger entries in the preflight records group (G0), and the independent reviewer checks them. Release placement is decided separately.

## Addendum 1 (2026-12-12, session CC-20261123-q4vn): OD-9, U-116

Raised during G5 while proving OD-2 (U-019): the readable export's clinical, form and case sections were not gated by the exporter's permissions (finding
U-116). The owner chose option 2 and set these conditions (recorded as given):

| Id | Decision | Conditions carried into the work |
|---|---|---|
| OD-9 | U-116: **option 2** - fix within the ALV-N028 preflight by applying existing effective permissions to every section of the readable export | Every section, including clinical records, billing, signed forms, documents and external cases. Enforced on the server. No restricted information exposed indirectly through summaries, names, counts or references. A permission-filtered export clearly identified so it cannot be mistaken for a complete patient record. Review the separate complete-package and clinical-record-copy permissions for equivalent authorization gaps, preserve their intended functionality, and report any additional policy decisions needed. Prove with different roles, individually revoked permissions, authorized full access and negative controls. Record the decision, evidence and regression obligations |

Evidence: `docs/design/evidence/ALV-N028/g5/G5_U116_EVIDENCE.md`.

## Addendum 2 (2026-12-12, session CC-20261123-q4vn): OD-10, complete outputs

Settles the two policy decisions reported under OD-9 (clinical-record copy permission and complete-package permission). The owner's words:

> "Go with the clinical-record copy recommendation and apply the same full-access requirement to both complete-package export types. Preserve the completeness of these outputs. Refuse unauthorized requests rather than silently producing incomplete copies. Verify the permissions against every exported data domain, including individually revoked permissions. Recheck authorization before delivering the file and preserve existing audit and export-history safeguards. Record the owner decision, focused tests, negative controls and ALV-N028 regression obligations. Resolve these privacy gaps before the regression freeze, then continue the remaining G5 work."

| Id | Decision | Conditions carried into the work |
|---|---|---|
| OD-10 | The clinical-record copy, the one-patient package and the all-patients package stay **complete** and need **full access**: the exporter must hold the export permission and every permission behind every data domain the output carries. Otherwise the request is refused (403 `complete_record_access_required`), never cut down | Checked against every exported domain, including individually revoked permissions. Rechecked before the file is delivered. Existing audit and export-history safeguards kept. Resolved before the regression freeze |

Evidence: `docs/design/evidence/ALV-N028/g5/G5_OD10_EVIDENCE.md`.
