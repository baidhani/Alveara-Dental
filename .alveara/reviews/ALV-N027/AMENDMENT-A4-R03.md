# ALV-N027 Amendment A4 R03 Review — S3-11 Form Presentation

**Review attempt:** AMENDMENT-A4-R03  
**Reviewed artifact:** `docs/design/ALV-N027_AMENDMENT_A4_R03_S3-11_FORM_PRESENTATION.md`  
**Decision:** **ACCEPTED**  
**Date:** 2026-11-28

## Ruling

Amendment A4 R03 is accepted for implementation inside ALV-N027.

The comparison with R02 confirms that R03 makes only the three required consistency corrections:

1. row 124 remains fully inline and unchanged; its filter fold is removed from F2 and remains U-056 outside A4;
2. the superseded Q-3 recommendation is removed and Q-1 through Q-4 are recorded as resolved; and
3. D-6 now distinguishes modal semantics from the two approved non-modal Calendar and Visit Board context panels.

No substantive design from the accepted R02 architecture was changed.

## Authorized implementation

The agent may execute F1 through F7 in the fixed order defined by A4 R03:

- **F1:** shared surface foundation and representative conversions;
- **F2:** patient-workspace side panels;
- **F3:** practice and scheduling side panels;
- **F4:** daily-work and administration side panels;
- **F5:** modal-dialog conversions;
- **F6:** own-page conversions; and
- **F7:** final presentation sweep, inventory reconciliation and focused cross-area evidence.

## Binding boundaries

- This remains a presentation-only change.
- APIs, schema, permissions, authorization, validation, business rules, audit behavior, request payloads, concurrency and state transitions remain unchanged.
- Rows 107–108 remain deferred to D-04.
- Row 124 remains inline; U-056 is not implemented in A4.
- Rows 62c, 70a, 70c and 70d remain immediate; U-057 is not implemented in A4.
- Calendar and Visit Board context panels are the only approved non-modal side panels.
- A row meeting a stop condition remains unchanged and is returned for owner/reviewer decision; the agent must not invent a workaround.
- Focused evidence is collected per slice. ALV-N028 remains the broad-regression boundary.

## Review transition

F1 implementation may begin. Each slice must preserve the amendment's inventory map, tests, evidence, duration reporting and stop conditions. Return the completed implementation through the normal ALV-N027 handoff/review process.
