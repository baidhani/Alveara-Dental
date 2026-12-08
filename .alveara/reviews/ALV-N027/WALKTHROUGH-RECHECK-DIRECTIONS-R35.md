# ALV-N027 owner walkthrough focused recheck directions R35

**Decision: proceed with owner-run R1–R5 in the still-running throwaway session, with the R3 assignee correction below.** Keep the original owner sheet unchanged and use a separate R1–R5 sheet. Do not record any password, token, MFA code or recovery code. This does not authorize product edits, teardown, evidence commit, push or checkpoint.

## Source check

- `ConfigurationHubPage.tsx` has Practice and Staff tabs. `PeopleTabs.tsx` has Add staff member, a working-role list containing Front desk, an owner-designation checkbox only when no Practice Owner exists, and a one-time temporary-password panel. In R1, leave the owner box unticked **if it is shown**; with an existing owner it may be absent. Do not copy the temporary password.
- `MessageService.RecipientsAsync` excludes Deployment Administrator accounts but permits an enabled ordinary staff account. R2's `walk1` recipient is appropriate.
- Ann Lee and her patient workspace are already named in guide B3/B4. `FollowUpsPanel.tsx` has New follow-up. The form requires **Responsible person**. Its attempted default looks for an assignee whose display name equals the signed-in username; the server's assignee list may instead return the person's staff display name. Do not rely on the default. In R3, explicitly select the signed-in Practice Owner (`Pat Owner`/`owner1`, as shown) as Responsible person before creating the task. If that person is absent, stop R3 and record the screen result.
- `MyFollowUpsPage.tsx` and `FollowUpService.MineAsync` show only tasks assigned to the signed-in account. Open/Closed/All filter task **status**, not assignee. Therefore the proposed “check All” fallback cannot find a task assigned to someone else. Check the assignment and record the observed filter; do not treat an All-filter absence as proof of a date-format failure.
- `PracticeTab.tsx` shows Date format only after practice information is configured. R4 supplies the prerequisite for R5. G6 remains N/A unless a PDF is actually created and opened.

## R3 wording to use

On Ann's patient Follow-ups tab, click New follow-up, enter “Walkthrough call” and tomorrow at 09:30, **set Responsible person to the signed-in Practice Owner**, then create. In My follow-ups, check the Open view for the task and its MM/DD/YYYY due date and time. Record the selected responsible person and what appeared. If it is absent, inspect the task's responsible person on Ann's tab and report; do not create a duplicate or change filters as a substitute for checking assignment.

Proceed with R1, R2, R4 and R5 as proposed, subject to the R1 checkbox wording above. The owner fills the separate recheck sheet. Once R1–R5 are complete, present both sheets, the proposed guide corrections and a stop plan for review before teardown. ALV-N027 remains open.
