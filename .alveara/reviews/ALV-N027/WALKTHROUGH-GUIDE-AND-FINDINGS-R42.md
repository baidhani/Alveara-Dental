# ALV-N027 owner walkthrough guide and findings review R42

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Review scope: uncommitted guide revision 6 and separate findings proposal after start-attempt-4 evidence commit `367e83b`.
- Decision: revisions requested for two claims; no staging, findings-table edit, product edit, push, or checkpoint authorised by this review.

## Guide revision 6

Reviewed working-copy SHA-256: `8bb8150e3ffe8e5065329a4e27b9b911230ead85c9072ff484a67ab6713c0d06`.

The D1, D2 and G1 instructions follow the owner rechecks. The guide still has 30 distinct step IDs, each appearing once in the steps and once in the observation sheet. D1 names a valid Front desk role; D2 names the patient Follow-ups tab under Visits & Orders in the Grouped layout; G1 saves practice information before requiring the Date format section when needed.

Correction required: the status line says the Deployment Administrator is "never a message recipient." The code reviewed supports the narrower statement that `MessageService.RecipientsAsync` omits that account kind from recipient search. The send path validates enabled recipient IDs without the same account-kind filter. Change the status line to say that the Deployment Administrator is **not offered in recipient search**. D1's expectation already uses that narrower wording. Keep the rest of the correction focused on D1, D2 and G1.

## Separate findings proposal

Reviewed scratchpad SHA-256: `b62102dac6c872de00cde976a999586e76f73af1f54f38dc94626a6473e9bef9`.

The six proposed IDs U-097 through U-102 are free after U-096. The proposal correctly keeps owner points 6, 7 and 9 as guide errors, leaves U-099's cause unknown, and treats U-100 through U-102 as design requests or questions. No product finding is closed or assigned here.

Correction required for U-097: "Every editable dropdown (`<select>`)" is broader than the CSS evidence. The rule at `FormField.css:24` targets `.alv-form-field__input:read-only:not(:disabled)`; editable selects using that shared class are affected, while other selects need not be. State the observed Sex, Country and State dropdowns and the shared-class scope. Do not claim every editable select is affected.

Clarify the unnumbered Deployment Administrator question: the UI search exclusion is established; the direct send path does not apply the same account-kind filter. Frame the owner question around whether that difference is intended, without declaring API delivery tested by the walkthrough.

Before writing `UNASSIGNED_FINDINGS.md`, present exact rows using its seven columns (Id, Date, Found by / where, What, Why it matters, Suggestion, Status). Keep owner observations distinct from source-based causes, set the new rows to `OPEN`, and keep the six IDs provisional until the rows are reviewed. No other walkthrough or product run is needed for these wording corrections.
