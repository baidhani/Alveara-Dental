# ALV-N027 owner walkthrough observations and focused recheck R34

**Decision: keep the throwaway session running for focused owner rechecks before teardown.** No product fix, broad rerun, evidence commit, push or checkpoint is authorized by this review. The owner performs the UI steps; the agent does not act in the owner's browser or handle credentials.

## Evidence reviewed

- Source confirms the F-019 rule `.alv-form-field__input:read-only:not(:disabled)` gives a dashed border. `SelectField` applies that class to `<select>`. The HTML/CSS read-only pseudo-class includes selects, so the observed editable dropdowns looking read-only is a product presentation defect. Scope should be described as selects using that class, not every select in the application without an inventory.
- `BillingSettingsPage.tsx` renders “Nothing has been changed in this visit.” before any save. Record the owner's confusing wording observation as a wording issue, not a billing transaction failure.
- `AppShell.tsx` deliberately keeps the current page's menu group open and supplies only a title tooltip. Preserve the owner's #5/#8 observation and requested expand/collapse and hierarchy improvements as one design decision; do not silently change D-05.
- `MessageService.RecipientsAsync` excludes Deployment Administrator accounts. It does **not** exclude the signed-in `owner1`; the send path accepts an enabled account ID. The claim “no one can be messaged” is too broad. With only `deploy1` and `owner1` in the throwaway database, there is no *other eligible colleague* for an operational message from `owner1`. D1's choice of `deploy1` is a guide error. Whether Deployment Administrators should receive messages is a separate design question.
- `FollowUpsPanel` places “New follow-up” on Ann's patient Follow-ups tab, not My follow-ups. D2 is a guide error.
- `PracticeTab` renders `DateFormatPanel` only after practice information is configured. A read-only query of this throwaway database found two accounts and zero practice-settings rows; the API reports Normal mode. G1 omitted the save-practice prerequisite. Whether hiding Date format before that save is desirable is a separate design question.
- Layout requests #2 and #3 are owner improvements. Source review alone cannot establish the requested layout's final design. The owner's original sheet remains the primary observation record; do not rewrite its original marks to manufacture passes.

## Focused continuation in the same session

1. Confirm the exact session ID `d5230084`, Normal-mode API and unchanged throwaway isolation. Preserve the owner's original observation sheet byte-for-byte. Draft the D1, D2 and G1 guide corrections for review, but make no product-code change.
2. Owner creates one ordinary staff account in this throwaway installation, without putting its temporary password in notes or logs. Then retry **D1** by sending the operational message to that staff account and checking the sent list. Do not use `deploy1` as recipient. If staff creation or sending fails, record what happened and stop that branch without an improvised workaround.
3. Owner opens Ann's **patient Follow-ups** tab, creates the “Walkthrough call” follow-up there, and checks it in **My follow-ups** for **D2**. Do not mark D2 passed until the owner observes both actions.
4. Owner saves practice information through the Practice tab first; then retry **G1–G5** in order, including the DD/MM/YYYY and restored MM/DD/YYYY displays. G6 remains N/A unless the owner actually creates and opens a printed document. Record each owner result separately.
5. After the owner says the focused rechecks are done, review the sheet and a proposed stop plan. Stop the exact session once under a separate decision, preserving non-secret evidence. Keep credentials and patient content out of agent logs.

Draft open findings for the dropdown styling and billing wording, and separately capture the layout/menu requests and the two design questions. Guide errors and blocked steps belong in the walkthrough evidence and corrected guide. Assign final U-numbers only after checking the current findings table; show the exact entries and owner sheet for review before committing. ALV-N027 remains open.
