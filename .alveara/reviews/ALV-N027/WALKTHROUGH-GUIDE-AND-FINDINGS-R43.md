# ALV-N027 owner walkthrough guide and findings review R43

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Prior review: R42, SHA-256 `5bef6f159aec46cbb103f7f8cd68db865270f0f6e2e3e17dba4914b217f2f59b`.
- Decision: approve guide revision 6 and the exact six findings rows for writing to `UNASSIGNED_FINDINGS.md`. Stage and commit require their own reviewed proposal. No product change, run, push, checkpoint, or ALV-N027 closure is authorised here.

## Guide revision 6

Reviewed working-copy SHA-256: `846a20b7cba57e4b8e53471dfb004d679a08deb383fcf86db254f3656c697bba`.

The diff from committed revision 5 changes the status/history and steps D1, D2 and G1. The Deployment Administrator wording now says "not offered in recipient search" in both the status and D1, matching the UI search rule without asserting the direct send path excludes the account. D1 adds an eligible colleague before messaging; D2 creates the follow-up on Ann's Follow-ups tab with the signed-in owner selected as responsible; G1 saves practice information if needed before changing the date format. The 30 guide step IDs still have matching observation-sheet rows. Approve this exact guide revision for the next documentation commit proposal.

## Findings proposal and exact rows

- Proposal SHA-256: `7a04788c55ea38aa2bd68f78e9118461257e58f6075ea6f5a4e10243d8c7889b`.
- Exact rows SHA-256: `12caf40b06dd33704164ab68334528df2758b3e299e956a6efcc5b96ecc98183`.

The six IDs U-097 through U-102 are unused. Each proposed row has the seven table columns and status `OPEN`. The rows trace to the owner's original first-pass observations or the explicitly agent-transcribed owner recheck note in evidence commit `367e83b`; the recheck sheet is not represented as an independently signed owner form. U-097 is limited to editable selects using the shared `.alv-form-field__input` class. U-098 records the Billing settings default wording. U-099 leaves the Staff divider's cause unknown. U-100 and U-101 are design requests. U-102 records the current D-05 menu behavior and requested changes as a design question, without calling the current rule an implementation failure.

Approve appending those six exact rows to `docs/stabilization/UNASSIGNED_FINDINGS.md`, after U-096, without altering earlier findings. The guide errors from points 6, 7 and 9 remain outside the findings table. The two unnumbered owner questions remain in the proposal for later decision: Date format discoverability, and whether the recipient search and direct send path should treat Deployment Administrator accounts consistently. Neither question receives a U-number in this review.

Before staging, verify the written rows equal the reviewed rows byte-for-byte, the guide equals its reviewed hash, and the staging proposal excludes the unrelated execution-plan edit, ALV-N013 document, and `Test-Data/`. Include prior review records R39 through R43 in the proposed review-record inventory; check which are already committed before staging.
