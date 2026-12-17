# ALV-N032 R01: open findings and deferred work

- **Fixed in this story:**
  - S1: `Down` and the guard's line break.
  - S5: the spec was missing from `REAL_BACKEND_SPECS`.
  - Test-setup and fixture defects in S2, S2b, S3b and S4, each kept with its failing log.
- **Assigned to the ALV-N028 preflight (owner):**
  - U-111: two treatment-plan tests that fail on the baseline.
  - U-112: three migration tests that assume their migration is the newest (reproduced on `c646ccd`).
  - U-113: earlier forms flagged by the date-format and form-presentation guards.

  This story's own `LateNoShowSettingsPanel` was classified INL with row 47c and is no longer flagged.
- **U-114:** closed as not a defect (S5 walkthrough r8).
- **Disclosed limitations:**
  - the walkthrough's reversal-without-reason step is weak (the direct server test is the proof);
  - T-12b is proven at unit level only;
  - no test removes only the attempt-level "never checked in" re-check (NC-8 needed both sites removed);
  - `LateNoShowJobTests.cs` is 523 lines.
- **Correction:** my first account of NC7 to the owner was wrong. The fee-off race between the read and the save was already tested through an interceptor, and NC7b survived because of where the control was placed. nc07d is the control of record (S5_RESULTS 2.2).
- **Deferred to ALV-N028:**
  - N32-1: full backend.
  - N32-2: migration on a populated copy.
  - N32-3: full client, lint and the mocked Playwright run.
  - N32-4: walkthroughs in the consolidated run.
  - N32-5: the client full-suite guard items after the preflight.
  - N32-6: repository checks and leak accounting.
