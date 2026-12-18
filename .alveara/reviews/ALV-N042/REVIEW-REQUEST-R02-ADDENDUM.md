# ALV-N042 — Implementation review addendum R02

**Answers:** the two findings from the independent review of `REVIEW-REQUEST-R01.md`. That request, brief R02 and the R01 evidence (`[private evidence ALV-N042-EV-R01]`) are unchanged.

**State:**
- Branch `feature/alv-n042-prescribing-workflow`. Base `c0177c1b54e9aa91f1f0f895ba6458d58348c18a`.
- Uncommitted working tree with nothing staged. Not committed, not pushed, no PR.
- `.colaberry/` untouched. N042 not marked complete.
- N037 and N039 not started; integrated regression not run.

**Scope:** client only. No API, schema or server workflow change, and no compensating write.

## 1. Changed paths in this round

| Path | Change |
|---|---|
| `src/alveara-client/src/pages/prescription/workflow/PrescriptionsListPage.tsx` | **Finding 1.** A ref records which patient's list is mounted. `amend()` notes the patient it started for; when the answer arrives, success or error, it acts only if that list is still mounted. Otherwise it does nothing: no navigation, no status change, no focus move. A draft the server already made stays in that patient's Drafts list. |
| `src/alveara-client/src/pages/prescription/workflow/PrescriptionWorkflow.css` | **Finding 2.** `.alv-rx .alv-clinical__status { position: static; }`. On the Prescriptions list and composer only, the status line sits in the page flow instead of sticking to the top. This follows the precedent of ALV-N028 G5 / U-002 (odontogram). `role="status"` and `aria-live="polite"` are unchanged, so announcements are unchanged. |
| `src/alveara-client/src/pages/prescription/workflow/PrescriptionsWorkflow.test.tsx` | New test, "ALV-N042 R02: a late Amend answer". The stub's `amend` may now return a held promise. |
| `src/alveara-client/e2e/prescription-workflow-real-backend.spec.ts` | The 390 px step is extended (section 3), with new helpers `focusObscured`, `focusedName` and `keyTo`. |

## 2. Finding 1: late Amend response

The new unit test uses two synthetic patients, p1 and p2:
1. On p1's list, Amend is pressed and the response is held.
2. The user navigates to p2's list and focuses p2's "New prescription".
3. The response is released, with a draft created.

It asserts:
- the URL stays on p2's list;
- no composer is shown;
- no amendment message appears;
- focus is still on p2's "New prescription";
- the new draft is never requested;
- there is exactly one `/amend` POST, so no compensating write.

Returning to p1's list then offers "Continue draft Amoxicillin".

| Check | Result |
|---|---|
| New test | pass |
| Negative control: the two guards commented out | the test **fails**; source restored and re-checked |
| Existing success proof, unit test ("starts an amendment as a draft…") | still passes |
| Existing success proof, walkthrough step "AMENDING…" (real backend: opens the correct draft URL for the same patient) | still passes |

Not covered: a user who leaves for another tab of the *same* patient is handled by the same unmount guard, but no separate test proves it.

## 3. Finding 2: 390 px

### Reproduction, before the fix

The run was in the live 390×844 viewport, on the R01 build `75d70af93d88cea4` with the new probe. It **reproduced the overlap live**: it does not occur only in the full-page screenshot. Shift+Tab back up the list left the focused "New prescription" button under the sticky status line.

The failure text, verbatim from that run:

```
Error: no focused list control is hidden by the status line or off screen
+   Object {
+     "name": "New prescription",
+     "obscured": "covered by p.alv-clinical__status \"Nothing is final until you finalize a draft.\"",
+   },
```

Disclosure: the console output of that run was not captured in its log; only the runner preamble was. Playwright's error-context file was cleared by the later runs. The quote above is the failure text as returned in the session. The run's screenshots are kept privately under `repro-before-fix\`.

### After the fix

Build `573da88afb4d4c38`, viewport 390×844. The probe checks two points on every focused element, its top edge and its centre. Each must be inside the viewport, and `elementFromPoint` there must be the element itself.

| Check | Result |
|---|---|
| List, Tab forward from New prescription to the last record action (11 stops) | none covered or off screen |
| List, Shift+Tab back (12 stops, ending on New prescription) | none covered or off screen |
| "Prescriptions on record" scrolled to the top of the viewport (worst case for a sticky line) | visible and uncovered (`16b`) |
| First record action reached by Shift+Tab from the end of the list | uncovered (`16c`) |
| **Safety acknowledgement control** "I have read the changes" | details below; uncovered (`17a`) |
| **Own-words prompt** "This patient's allergies are not established. Confirm in your own words…" | details below; uncovered (`17b`) |
| No sideways scroll: list, composer, composer with the safeguards showing | pass |
| Desktop axe scan, light and dark (`composer-problems`) | 0 violations in each |

Safety acknowledgement control:
- **Setup:** an allergy (Sulfonamide) is added to Bo through the API after his Fluconazole draft was saved, so the draft opens with the changed-list alert.
- **Reached:** 2 Tab presses from the focused composer heading; Enter pressed.
- **Result:** "You have acknowledged…" is shown and the alert is gone.

Own-words prompt:
- **Setup:** Tab to Finalize…, then Enter.
- **Reached:** 10 Tab presses from the composer heading.
- **Result:** typing into it works. The box is then cleared, so nothing is left unsaved for later steps.

Neither safeguard is reached with `.focus()`, and neither is checked through the problems list. The earlier `.focus()` on the "Entries to correct" list was removed.

Trade-off: on the Prescriptions list and composer, the status line now scrolls away with the page instead of staying in view. It is a single line under the banner, and its announcements are unchanged.

## 4. Focused verification (this round)

| Check | Result |
|---|---|
| Client build | `573da88afb4d4c38`; the runner confirmed "11 of 11 files match build 573da88afb4d4c38" in both runs |
| Prescription unit tests (`src/pages/prescription`) | 66/66 |
| Route and workspace tests (`App.prescriptionRoutes`, `App.patientWorkspaceRoutes`, `PatientWorkspace.grouping`) | 22/22 |
| `workspaceLayouts` and `clinicalNotesContrast` | 62/62 |
| `tsc -b`, e2e typecheck, oxlint on the changed files | pass, no warnings |
| `prescription-workflow` walkthrough, run 1 | 20/20, 63 s |
| `prescription-workflow` walkthrough, run 2 (final) | 20/20, 68 s |

Run 2 followed a fix to the probe itself, not to the product. In run 1 the heading probe used `li.alv-rx__item`, which also matches draft cards, so it measured "Continue draft" instead of the record heading. Run 2 targets the heading and the "Prescriptions on record" list directly.

Not run this round, as ordered: the full client suite, repo checks, the `prescriptions` and `a3-display` walkthroughs, chain stages 8 and 13, and the integrated regression. R01 ran the full suite and those walkthroughs before these two changes.

## 5. PDF evidence scope (unchanged from R01)

- **Success:** browser proof. In the walkthrough PRINTING step, Print issues on the server and the server's PDF is opened; the R01 and R02 runs both pass.
- **Refusal (nothing printed):** unit proof ("says nothing was printed and closes the tab when the server refuses"; "…when the PDF engine is unavailable") and API proof. There is no real-browser refusal step.

## 6. Private evidence

`[private evidence ALV-N042-EV-R02]`, outside the repository. `MANIFEST.sha256` lists 24 files. The main ones:

```
023c3a69924a91192a9142119ebe1d8a2f5c459f0078d5b463584a998ef9ce92  prescription-workflow.log (final run)
f780e994008979d63d2769782ade8f8a5257f4b9144f179f5afd2313bf22baca  prescription-workflow/prescription-workflow-evidence.json
68334ba67e7cf25afe83f9dd193d0ce7ddde54fa8bdb13842d0afb4623e3afdf  prescription-workflow-run1.log
05d97e57db3400c96d84d3c8cc20d93edba85060e6f2d7eb8ba4e9fb8c082c36  repro-before-fix.log (preamble only, see 3)
28a3460a2ea500cc9e1b65be6c615a8c725aa77e43076aed06c318dbb58e04f1  vitest-prescription.log
b20950ffce7ca6476223d7ab5e368a0351c7344ff98689c614264fd497115e55  vitest-routes.log
3b8618fbcdb7fb0f97be0e2c1515d388d12348a5ad5b39b67eb710b3b4e4126d  vitest-layout-styles.log
a80a92c7229dd5ca6282bf28687afdcad8485add15a2d15b9f1ae474d1c13772  static.log
b1f52bdac9d560880760b0aec282ffe1507466da8f8324e270f25b2d8b394640  build.log
```

Screenshots 16, 16b, 16c, 17, 17a and 17b from the final run are hashed in the manifest as well. All data is synthetic.
