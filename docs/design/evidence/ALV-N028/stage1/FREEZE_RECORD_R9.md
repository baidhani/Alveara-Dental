# ALV-N028 Stage 1 freeze record, revision 9 (auth walkthrough waits for settled dev-mode loads)

**The candidate is the commit that adds this file.** Its parent is `c42461a43c0d719ec51dd698c5d3a6371d8bab47`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `a90e1021167f15b6c522684c05b853476f1598bf` (`FREEZE_RECORD_R8.md`).
  - Its Window 1 run, `20261214-180957-w1-e53b5a5e` (18:09 to 18:43), passed 48 steps, including Firefox and Edge W04 with the R8 fix.
  - It stopped at F-chrome-W04, test 9 "practice configuration…": "Save practice information" stayed disabled for 30 s. The failure snapshot shows an empty Practice name field.
  - Browsers were unchanged (Edge 159.0.4402.55, Chrome 159.0.8154.59), and so was the leak inventory. The evidence is kept: the window folder, `browsers-*-w1-r8.json`, `leak-*-w1-r8.json`, `w1-r8-driver-console.log`, and the copied snapshot `alv-n028-f3-proof\r8\w1-r8-failure\`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R8.md` are kept unchanged.
- **Authority:** owner approvals of 2026-12-14 (Option 3 with conditions; then F2/F3). No further review round. Window 1 restarts from E1; every browser step runs again.

## Cause (measured)

The walkthroughs run the Vite dev client, which runs under React StrictMode (`src/main.tsx`). StrictMode mounts each load effect twice, so `PracticeTab` requested the practice information twice before either answer arrived. The second answer reset a name typed after the first, so the form was no longer changed and Save stayed disabled.

A temporary instrumented run (never committed) recorded:
- **Dev client:** request, request, response, response.
- **Production build** served by `vite preview`: request, response. W04 passed 16/16 on it.

## Change (test only; no product change, no retries, no timeout change)

**`src/alveara-client/e2e/auth-real-backend.spec.ts`, helper `afterLoadsSettle(page, pathname, navigate)`**
- It counts GET requests to `pathname` while `navigate` runs.
- It returns only when at least one such request has started, every started one has finished, and two animation frames have passed.
- If no load started, it fails rather than finishing early.

**F1, test 9:** waits on `/api/config/practice`, then types. It then asserts the typed value (new) and the enabled Save (new) before the existing click and the "Practice information saved." check.

**F2, test 10:** waits the same way before the existing saved-value check and the edit. Every assertion is unchanged.

**F3, test 6:** the click path is unchanged. The View link passes the user in the navigation state, so that page makes no request and has no race. After "Session timeout updated.", the value 45 is read back from the server twice:
- from `GET /api/auth/users`;
- from a fresh visit to `/admin/users/<id>`, preceded by `about:blank`. In Chromium, going to the same URL keeps the navigation state and would show the old data. The visit waits with `afterLoadsSettle`.

**Finding logged:** `docs/stabilization/UNASSIGNED_FINDINGS.md` U-130 (`DelegationAdminPanel`, development-mode scope, not fixed).

## Read-only survey (before the F2/F3 change)

- **Loading races:** pages whose load writes into an editable field were checked against the walkthroughs that edit them. Only `PracticeTab` (tests 9 and 10) is affected. `AdminUserDetailPage` is not affected on the View-link path, as corrected above.
  - Guarded (cancel, abort or sequence): the setup wizard, `PatientFormView`, `DraftComposer`, `TreatmentPlanRevisions`, `ConfigEntityPanel`, `AvailabilityTab`.
  - Unguarded but unused by walkthroughs: `DelegationAdminPanel` (U-130).
- **Ambiguous selectors:** no other unscoped username or role text matches header content.
- **Premature assertions:** none found. The `permission-policy-admin` zero-count checks follow a positive wait for the loaded table.
- **Limit:** this was a static survey.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r9\`. Every attempt is kept.

- **First F3 draft:** `final\` and `final2\` failed with "no load started", because the click and the same-URL navigation make no request. They are kept as evidence for the correction above.
- **Final spec, W04 captured as the driver does (`final3\`):** Chrome 159.0.8154.59 three runs, Edge 159.0.4402.55 one run and Firefox one run: 16 of 16 each, evaluator PASS each.
- **Production-built client (`vite preview`), Chrome:** 16 of 16.
- **Controls** (temporary edits, never committed; the source was restored and equals the parent):
  - test 9, original sequence with the second load landing after typing: Save not enabled, timeout. This reproduces R8.
  - test 9 with the fix, input lost after typing: the value assertion fails (expected "E2E Dental", received "").
  - test 10 without the helper, with the second load landing after the edit: no leave dialog (expected 1, received 0).
  - test 10 with the fix, edit lost: no leave dialog.
  - test 6, value changed to 30 after typing (the update message still appears): the API read-back fails (expected 45, received 30).
  - test 6, a reload instead of the fresh visit: the helper fails with "no load started".
- **R-2:** PASS 163.
- **Consistency:** plan `--check` PASS, 133 steps (sha256 unchanged); coverage `--check` current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `424292d916c5ab759b2ee14767418d8c08d8eab26d915fa67b9a63d4cd927597` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |
| `src/alveara-client/e2e/auth-real-backend.spec.ts` | `b7d600bb4a7cb27a488b1fc43f692c288be36253192b579a3acdebee592aca96` |
| `docs/stabilization/UNASSIGNED_FINDINGS.md` | `21df355c3a41524bc4592dc35a6a470cf0933999dcbb80c66da2de6327daca55` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
