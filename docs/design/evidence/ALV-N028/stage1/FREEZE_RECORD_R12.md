# ALV-N028 Stage 1 freeze record, revision 12 (Window 2 walkthroughs aligned with approved ALV-N027 product changes)

**The candidate is the commit that adds this file.** Its parent is `5da1ab899cb323145ca393399509df084df724f4`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `ccf5cdec879fcbacffbdab4d197332f3812f2b9f` (`FREEZE_RECORD_R11.md`).
  - Its Window 1 run, `20261214-211456-w1-bc5857fa`, passed 56 of 56.
  - Its Window 2 run, `20261214-215154-w2-d38c7564` (21:51:54 to 21:55:20), passed 7 steps, including W03 with the R11 runner fix.
  - It stopped at W05: the statement template version was expected to be 4, but the server returned 5.
  - Browsers were unchanged, and so was the leak inventory. All evidence is kept.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R11.md` are kept unchanged.
- **Authority:** owner approvals of 2026-12-14 (the W05 change plus a standalone sweep; W27 and W38; W27 test 5). Window 1 reruns, and Window 2 follows directly if it passes. Window 3 needs separate approval.

## Standalone sweep (before any further change)

All 59 Window 2 walkthroughs (W05 to W63) ran one at a time, each with its frozen configuration, database state, clock and browser, its cap and the evaluator. Evidence is in `alv-n028-f3-proof\r12-sweep\`.

- **Results:** 57 PASS; W27 and W38 FAIL. No step hit its cap, and there were no unexpected skips.
- **Cause of all three failures:** the walkthrough was outdated against an approved ALV-N027 product change. No product defect was found.

## Changes (test only; no product change)

**W05, `billing-integrity-real-backend.spec.ts`**
- It expects statement template version 5. Commit `465b05e` (ALV-N027 slice 8, Amendment 01 A4) made version 5 current: its content is identical to version 4 except for the version number, and only its PDF prints dates differently ("14 Jan 2030").
- The reversed-line, PDF and CSV assertions are unchanged.

**W27, `identity-audit-integrity-real-backend.spec.ts`**
- **Test 1:** the registration panel shows the MRN only (`0c9c868`, U-024). The patient id is now read from the "Open patient workspace" link and must be an RFC 4122 version-4 GUID.
  - A patient search by the displayed MRN must return exactly that id, with the registered names and birth date.
  - The search is used rather than `GET /api/patients/{id}`, because an open is audited and ACCESS TRAIL counts those rows.
  - The MRN assertion is unchanged.
- **Test 5:** Details is read-only (`37d06ae`, F6 row 12), so the test clicks "Edit details" before setting City to "Round Rock". The Save click, the saved status, the audit-history link and the auditor refusal are unchanged. A new check reads the stored city back by MRN search.

**W38, `patient-portability-real-backend.spec.ts`**
- The imported names are read exactly from the read-only Details First name and Last name facts. The page must have no editable First name field.

## Checks

Evidence is in `alv-n028-f3-proof\r12-verify\` and `r12-verify2\`.

- **Full runs, evaluator PASS on each:**
  - W05: 7 of 7.
  - W38: 7 of 7, including tests 6 and 7, which never ran before.
  - W27: 6 of 6, including tests 2 to 6, which never ran before. Test 6 needed no change.
- **The first W27 verification** stopped at test 5, which led to the test 5 change. That run is kept.
- **Negative controls** (temporary spec edits, never committed; the specs were restored and equal the parent):
  - the old "Patient ID:" check fails on the current panel (the sweep's W27 run);
  - a malformed link id fails;
  - a search naming another patient id fails;
  - a wrong imported name fails ("De" against "Dee");
  - no "Edit details" click fails at test 5;
  - a wrong stored city fails.
- **Self-tests:** R-1 PASS 58, R-2 PASS 163.
- **Leak inventory:** unchanged after the runs.
- **Consistency:** plan `--check` PASS, 133 steps (sha256 unchanged); coverage `--check` current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `src/alveara-client/e2e/billing-integrity-real-backend.spec.ts` | `2242f9e10133176b3317a2f1545d52fcaca0586009cc2968e8e47189522bfcb2` |
| `src/alveara-client/e2e/identity-audit-integrity-real-backend.spec.ts` | `358ed0066c4eb20a59a59ca8f7228549de306f21244ce50a5850757f441d55ae` |
| `src/alveara-client/e2e/patient-portability-real-backend.spec.ts` | `6840493092f3ec110ec9cb17004fe25bcde7adbad085bc7f49b24c591b8568d4` |
| `scripts/Invoke-RealBackendWalkthrough.ps1` | `a0ea6707c8e0ac83ddcf4c30d164cb9066e046f2bb3bf3ae90015682a395adc1` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `26f8ec20d8c61e82b78202964675241b1e61dc22113a63214b9a47fa48df4951` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
