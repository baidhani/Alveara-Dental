# ALV-N027 Pre-Implementation Brief R03 — Independent Review

**Decision:** APPROVED

**Reviewed document:** `docs/design/ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` revision 3, dated 2026-11-27  
**Prior reviews:** `.alveara/reviews/ALV-N027/BRIEFING-R01.md` and `BRIEFING-R02.md`  
**Implementation authorization:** **GRANTED, slice by slice under the approved controls**

Revision 3 resolves every remaining R02 correction. The design is sufficiently complete to implement without asking the coding agent to select product policy while writing code.

## R02 correction disposition

| R02 item | R03 ruling |
|---|---|
| BR2-1, PDF fidelity | **Resolved.** Byte-identical output and prior-PDF-hash matching are no longer acceptance requirements. Historical regeneration follows the controlling ALV-N026 content-fidelity rule and refuses when controlled historical source data cannot be reconstructed and verified. |
| BR2-2, D-05 menu | **Resolved.** The menu labels, order, membership, collapse behavior, storage behavior and per-role test source are frozen by the owner before implementation. The cosmetic layout preference correctly remains unaudited. |
| BR2-3, cleanup boundary | **Resolved.** Destructive cleanup is restricted to exact `AlveraDev` or documented disposable database patterns, with report-only default, explicit delete and database confirmation, transaction safety and trigger-restoration verification. |
| BR2-4, guarantor identity | **Resolved.** The rendered identity is name plus MRN and balance; internal database identifiers are not displayed. |
| U-047 security note | **Resolved by owner decision.** The owner explicitly accepts the documented approximately 26.6-bit risk of `Word-Word-NN`, including the offline-guessing limitation. The deterministic injectable-random-source proof replaces probabilistic reachability sampling. |

The specialty source is recorded and the catalogue is frozen. Section 13 correctly has no remaining open product questions.

## Approved implementation controls

1. Implement the eight slices in the brief's order, with U-023 first.
2. Before each slice's focused run, show the owner the slice code and state the exact command, scope and estimated duration.
3. Obtain the owner's approval before any run estimated over five minutes, any chain run or any broad run.
4. A verify-first result that contradicts the approved brief stops that slice. Amend and review the design before implementing a different endpoint, permission boundary, schema mechanism or product rule.
5. Preserve the approved no-broad-backend-regression boundary: broad backend regression remains assigned to ALV-N028.
6. On the final implementation tree, run the complete mocked Playwright UI suite once, subject to the owner's duration approval, and run the approved real-browser visual matrix.
7. The final owner walkthrough uses a throwaway database, never `AlveraDev`.
8. Any PDF-template change must create the specified new version and disclose its reviewed pin. Acceptance is based on historically accurate content, version choice, required text and layout—not byte identity.

## Owner-selected risks and scope locks

The following are knowingly accepted and must not be silently redesigned during implementation:

- `Word-Word-NN` temporary passwords with the recorded expiry, lockout, forced-change and one-time-display controls;
- the frozen workspace grouping, side-menu grouping and two workspace layouts;
- server-stored workspace layout without an audit event;
- the owner-approved specialty catalogue and Custom path;
- preflight-and-refuse for existing duplicate report baselines, with no permanent legacy bypass;
- MRN-only rendered patient identifiers where the brief requires them; and
- the named deferrals and exclusions in section 2.

## Evidence and review route

No test execution was required for this briefing-only approval. This approval does not certify implementation, close ALV-N027 or authorize release. Submit the Stage 1 implementation handoff after all approved slices and focused evidence are complete. The implementation and evidence must then be independently reviewed before closure.

This approval does not itself authorize a push; repository push remains subject to the owner's instruction.

