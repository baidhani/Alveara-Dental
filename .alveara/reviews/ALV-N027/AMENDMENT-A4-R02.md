# ALV-N027 Amendment A4 R02 Review — S3-11 Form Presentation

**Review attempt:** AMENDMENT-A4-R02  
**Reviewed artifact:** `docs/design/ALV-N027_AMENDMENT_A4_R02_S3-11_FORM_PRESENTATION.md`  
**Decision:** **CHANGES_REQUIRED — CLERICAL CONSISTENCY ONLY**  
**Date:** 2026-11-28

## Ruling

A4 R02 closes all substantive owner rulings and all five corrections from `AMENDMENT-A4-R01.md`. The form-presentation architecture, scope, shared contracts, permission boundary, accessibility behavior, preservation rules, F1–F7 execution plan and evidence strategy are accepted.

Implementation must not begin from R02 because one superseded row-124 instruction remains in two places and directly contradicts the accepted disposition. No design question is reopened.

## Required clerical corrections

### CR-1 — Remove the row-124 filter fold from F2

Section 1.3 correctly says row 124 is **fully inline and unchanged**, but the F2 membership row still says `124's Filters fold` and still lists `DocumentFilters.tsx` for that fold.

In R03:

- remove `124's Filters fold` from the F2 Rows cell;
- remove `DocumentFilters.tsx` from F2 unless another converted row independently requires that file;
- keep `DocumentsPanel.tsx` only for the actual converted document forms that require its opener/state wiring; and
- state explicitly that U-056 is not implemented by A4.

### CR-2 — Remove the superseded Q-3 recommendation

Section 6.2 repeats the R01 recommendation to include the filter fold in F2 even though section 7 records the binding ruling that it remains inline.

Replace the historical open-question text with a short statement that Q-1 through Q-4 were resolved by `AMENDMENT-A4-R01.md`, or mark each old recommendation visibly as **SUPERSEDED**. There must be no normative instruction anywhere in R03 to fold row 124.

### CR-3 — Qualify the general semantics sentence for non-modal panels

D-6 currently states generally that surfaces use `aria-modal`, inert background and scroll lock, while §2.2 correctly defines the Calendar/Visit Board exception.

Make D-6 explicitly say that modal dialogs, confirmations and modal side panels use those semantics; non-modal Calendar/Visit Board panels follow §2.2 and do not set `aria-modal`, inert the background or lock page interaction except temporarily during discard-confirmation mode.

This is wording alignment only; the behavior and tests already specify the correct rule.

## Substantive corrections confirmed closed

R02 correctly provides:

- the `modal?: boolean` contract and the named Calendar/Visit Board exception;
- safe dirty context replacement for non-modal panels;
- one semantic dialog surface during discard confirmation;
- the `EditPatients` guard on the Patient Details edit route;
- a final presentation guard covering `<form>` and non-`form` field groups, with its limitations disclosed;
- corrected test-preservation wording;
- row 124 as an inline exception;
- immediate actions preserved and U-057 recorded;
- prescriptions deferred to D-04; and
- the complete F1–F7 presentation-only plan.

## Review transition

Return **A4 R03** with only the three consistency edits above and a short correction map. Do not redesign, re-survey or add another review question. Once those contradictions are removed, the amendment is suitable for acceptance and F1 may begin.
