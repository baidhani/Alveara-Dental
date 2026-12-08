# ALV-N027 owner walkthrough: step-by-step guide and run plan (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-06
- **Status:** **DRAFT revision 6, for review (R41)**: corrects D1, D2 and G1, which could not be completed as written in start attempt 4 (`evidence/ALV-N027_OWNER_WALKTHROUGH/start-attempt-4/`): D1 first adds an eligible colleague (the Deployment Administrator is not offered in recipient search); D2 creates the follow-up on Ann's Follow-ups tab with the signed-in Practice Owner chosen as Responsible person; G1 first saves the practice information (the Date format section appears only after that). The 30 step IDs and sheet rows are unchanged. Revision 5 was approved and committed in `6913e9d`.
- **Revision 5:**  adds the API supervisor, the `-Command` launch and the output-handle rule (§1.1) and corrects A2/A3 (after setup the page shows "restarting" and then opens the sign-in page by itself; in that submit-and-restart flow there is no "Go to sign in" link; the page shows that link only in its separate "already set up" and error states). Revision 4 was approved and committed in `84e3913`.
- **Revision 4:** with the two R16 wording corrections (SHA-256 `80a7cb555f9df976c9fc1e3e5cb7c93f95b3ac1607dbe638f07427f7f592a09a`): the token script's stream check "may reject" redirected or non-console launches (it cannot detect pipeline consumption); a failed first stage names what was not created (session folder, database, process).
  - Revision 3 (`ed5dc111…dfc71`) was reviewed in R15 (SHA-256 `687facf9077a60fe0cce3ba879f2d4f4501c427991bebc1038a54f63d98232e9`, HOLD). R15 corrected R14 (B3 was never duplicated) and required: teardown keeps the session folder and file when database files remain; the start script's first folder and session-file writes get their own failure path; the token handoff is stated as an operational requirement, without a claim that the token cannot enter a transcript or log.
  - Revision 2 (`1ae1cbf2…12fc`) was reviewed in R14 (SHA-256 `cac3fee0193236e1de2ba8ab1a162a4130811f3de77a50c9a00a20ee9d6de645`). R14 required:
    - an owner-only token handoff: the agent never sees, captures or relays the token (§1.1, §2);
    - honest partial-start cleanup, verified delete targets, and verified process stops in both scripts (§1.1, §1.2);
    - E1 creates one disposable active location before E2 (Add operatory is disabled without one);
    - F3 names the measured-period controls and the baseline choice, in order; where F2 and F3 messages appear is stated from the source;
    - the sheet checked one to one against the steps.
  - **On the duplicate B3 (R14):** revision 2 was checked line by line: §3 has 30 steps and §4 has 30 rows, one to one, B3 once in each. No row was removed. Revision 3 keeps the same 30.
  - Revision 1 (`1e50d096…dc67`) was reviewed in R13 (SHA-256 `281696aff32cd28ae034b14962de0a366bf827c100b9aa155b7c55ef7369c23f`). R13 required:
    - the Deployment Administrator's MFA enrolment, with the Practice Owner as a separate account;
    - a complete observation sheet with N/A;
    - concrete deactivate/reactivate and baseline actions;
    - a fresh private browser window;
    - no secrets in evidence;
    - the two launcher scripts drafted for code review.
  - **No one runs the walkthrough** until this guide and the scripts are reviewed and the owner says go.
- **Authority:** brief §12: "**Owner walkthrough:** one at the end, on a throwaway database (never AlveraDev), with a step-by-step guide."
- **Tree:** HEAD `ffcbed1` (product code as at slice 8 closure `4c971ad`).

## 0. What this walkthrough is, and is not

- **It is:** the owner's own look at ALV-N027's visible changes, done by hand in a real browser, on a fresh, throwaway installation.
- **It is not** an automated test. The automated proof is recorded separately:
  - the slice 1 to 8 step evidence;
  - the slice 8 campaigns and supplemental runs;
  - BR-7 (`ffcbed1`).

  **Nothing here is merged with, or replaces, that evidence.**
- **The owner's evidence is the owner's own.**
  - For each step, the owner marks the observation sheet (§4).
  - The agent does not fill the sheet, run the browser, or describe what the owner saw.
  - The completed sheet is committed unedited as the owner's record, separately, after its own review.
- **What a Fail does:** it becomes a numbered owner finding, for the owner to rule on. It does not undo the slices' automated results.
- **Secrets never go into evidence.** The setup token, passwords (including temporary ones), the MFA secret or QR code, 6-digit codes and recovery codes are **never** written in the sheet, a log or a screenshot. Screenshots must not show them.

## 1. Run plan: the throwaway environment

Two scripts, drafted for code review (R13); **not yet run**:

### 1.1 `scripts/Start-OwnerWalkthrough.ps1`

- **Database:** creates `AlveraWalk_owner_<8 hex>` (files in `C:\.alvera-data\Test-Data\Database`), applies every migration, and leaves it **Fresh** (Setup mode).
- **Refusals, before anything is created:**
  - a name other than that pattern, or the dev database;
  - any path inside `Dev-Data` or the repository;
  - ports 5072 or 5173 in use;
  - no PDF engine.
- **Setup token:** the start script does **not** issue one (R14). See §1.4.
- **Refuses a session folder that already exists**, and refuses any session or database path that is, or sits under, a reparse point (junction or symbolic link).
- **The product API:** started (not the chain host; `TestSupport__Enabled` removed), bound to loopback `http://127.0.0.1:5072`.
- **The API supervisor** (`scripts/Watch-OwnerWalkApi.ps1`, R27): the API runs as a child of this small supervisor, which stands in for the Windows service of a real installation. When setup completes, the product sets exit code 75 and stops so that it is started again in Normal mode (`StartupModeMiddleware.cs`); the supervisor then waits for port 5072 to be free and starts the API again with the same settings, at most 3 times. Any other exit is not restarted. `session.json` records the supervisor, so the stop script's process-tree stop ends both. It logs only times, process ids and exit codes to `api-supervisor.log` in the session folder. (Start attempt 3 had no supervisor: after setup the API stopped and was not started again.)
- **Launch:** `powershell.exe -Command` with `Set-Location -LiteralPath` and `&`, never `-File` (R23: `-File` fails on the invalid wildcard `[Alveara-Dental]` in the path).
- **Output handles (R28):** the supervisor and the client dev server are started through ShellExecute in hidden windows, so they do not inherit the start script's output; the start wrapper returns its exit code as soon as the script ends, while they keep running. Their console output is not saved anywhere.
- **One set of settings for both:** the token command and the API share the **same** settings: the throwaway connection string, and storage, keys, backup and PDF work folders all inside `C:\.alvera-data\Test-Data\Temp\owner-walkthrough\<id>\`.
- **Setup-mode check:** requires `GET /api/setup/status` to report `mode: "setup"`, then starts the client dev server on `http://localhost:5173` (`--strictPort`).
- **The session file:** writes `session.json`, holding names, absolute paths, and process ids with their start times and names. **No secret is in it.**
- **The session file is written first** (before the database), and its existence is checked.
- **If that first stage fails** (R15): no database or process exists yet (the shared parent folder `…\owner-walkthrough` may have been created, and is left in place). It removes only the session folder this run created, after the exact-path and reparse checks, and confirms it is gone (exit 1). If that removal fails, it says so and exits 3.
- **On any later failure:** it stops each process it started and confirms it is gone; looks up the exact database name on the server, compares its files with the expected two, and only then drops it. It deletes the session folder only if nothing is left behind, database files on disk included, and only after re-checking it is exactly `…\owner-walkthrough\<id>` and not a reparse point. It prints "Everything this start created was removed" **only** when every step succeeded; otherwise it lists what remains, keeps the session folder and file for the stop script, and exits 3.

### 1.2 `scripts/Stop-OwnerWalkthrough.ps1 -SessionFile <path>`

- **Validates before touching anything:**
  - the database name equals `AlveraWalk_owner_<session id>`, not the dev database, on the configured SQL Server;
  - the session folder and file resolve to exactly `…\Test-Data\Temp\owner-walkthrough\<id>`;
  - the database file paths match both the record and the server's own `sys.master_files`;
  - each process still running has the recorded id **and** start time **and** name, so a reused id is never killed.

  If anything fails, **nothing is done.**
- **Then, in order, each step only if the one before succeeded:**
  1. stops those processes with their children, checks `taskkill`'s exit code, and confirms each recorded process is gone;
  2. drops that database and confirms `DB_ID` is now empty;
  3. re-validates the folder (exact path, not a reparse point, nothing inside it a reparse point), deletes it, and confirms it is gone.

  If any step fails, it stops there, **keeps the session file**, says what remains, and exits 1. At the end it reports residue: `1 0 0` is required, or it exits 2 and is reported.

### 1.4 The setup token: owner only (R14)

- **The agent never invokes the token script.** Any command the agent runs has its output captured into the chat, so the token is issued only in a PowerShell window **the owner opens and types into**.
- **An operational requirement, not a technical guarantee (R15):** the script cannot prove that the console is outside capture or recording. A PowerShell transcript records console output, and so would a screen recording. The owner therefore:
  1. opens a **new, private** PowerShell window themselves;
  2. makes sure **no transcript** (`Start-Transcript`, including one started from a profile) and **no screen recording or sharing** is running;
  3. runs the script **directly**, as typed below; never through the agent, a pipe or another program.
- **Script:** `scripts/Show-OwnerSetupToken.ps1 -SessionFile <path>`.
  - It validates the session file the same way the stop script does, and checks the recorded API process is still running and still reports Setup mode.
  - As a guard against accidental misuse only, it **may** reject a launch whose standard streams are redirected or whose host is not the PowerShell console. It cannot establish whether its output is consumed by a pipeline, who opened the window, or whether anything records it (R16). The owner's direct, private invocation above remains the required procedure.
  - It runs `Alveara.Api setup issue-token` with **the same settings** the API was started with (rebuilt from the session file) and shows that command's output (the token with the installer's instructions) in that window. The script itself writes it to no file and not to the session file.
- **The exact invocation (owner, in a new PowerShell window from the Start menu):**

  ```powershell
  Set-Location -LiteralPath "C:\Users\firas\Documents\AI-Project-[Alveara-Dental]"
  .\scripts\Show-OwnerSetupToken.ps1 -SessionFile "<the session file path the agent gives you>"
  ```

  The session file path holds no secret; the agent gives it to you when the environment is ready. Close that window after A2.

### 1.3 The agent's checks around the session

- **Before:** the working tree shows the usual three entries plus these untracked drafts until committed; the 72 `Test-Data/` files are unchanged; residue `1 0 0`.
- **During:** residue `1 1 0`, the walkthrough's own database.
- **After the stop script:** residue `1 0 0`; the 72 `Test-Data/` files unchanged.
- **Never touched:** AlveraDev, the OneDrive checkpoint folder and the 72 `Test-Data/` artifacts.

## 2. Before you start (owner)

1. **Have an authenticator app on your phone** (for example Microsoft Authenticator, Google Authenticator or 2FAS). The first account must set up MFA.
2. **Open a fresh private window** (Chrome: New Incognito window; Edge: New InPrivate window) and use it **only** for `http://localhost:5173`. A normal window may keep cookies or settings from an earlier local installation at the same address. Close it at the end.
3. When the agent says the environment is ready, it gives you the **session file path** and the address **http://localhost:5173/setup**. You get the **setup token yourself** with §1.4, in your own PowerShell window. Do not paste the token into the chat.
4. **Choose two passwords of at least 12 characters,** one for `deploy1` and one for `owner1`. Keep them to yourself; do not write them in the sheet.
5. **Dates used below:**
   - "**last month**" means the calendar month before the walkthrough day (for example, if you walk through on 6 December 2026, last month is 1 to 30 November 2026);
   - "**today**" is the walkthrough day.

## 3. Steps

Each step says what to do and what to expect. "Expect" is what a **Pass** looks like.

### A. First run, MFA and accounts (slice 1; ALV-N030)

| # | Do | Expect |
|---|---|---|
| A1 | In the private window, open http://localhost:5173/setup. | The setup page, with **Setup token**, **Username**, **Password** and **Confirm the password**. No "server unreachable" banner (U-043). |
| A2 | Setup token: the one §1.4 showed in your own window. Username: `deploy1`. Password: your first password (12+ characters), twice. Submit. | The page shows **"Setup is complete. DentalKeep is restarting…"**. The server stops and its supervisor starts it again in Normal mode (§1.1); when the API answers again, the **sign-in page opens by itself**. The page waits up to **two minutes** for it. `deploy1` is the **Deployment Administrator**. It is not the Practice Owner. If the page instead says **"DentalKeep did not come back. Check that the service is running."**, stop and tell the agent; do not refresh or retry setup. |
| A3 | On the sign-in page, sign in as `deploy1`. | You do **not** reach the Dashboard. The **Multi-factor authentication** enrolment page opens first. |
| A4 | Click **Set up an authenticator app**. Scan the QR code with your phone app. Type the 6-digit code into **Enter the current code from your authenticator app** and confirm. | The one-time **recovery codes** are shown. Keep them privately if you wish; **do not** put them in the sheet or a screenshot. **Continue** is offered. |
| A5 | Click **Continue**. | The **Dashboard** opens. It shows the Deployment Administrator's notice, with an **Add Practice Owner** button. |
| A6 | Click **Add Practice Owner**. In the side panel: Display name `Pat Owner`, Job title (optional, may be left empty), Username `owner1`. The role is fixed and shown as **Administrator**. Click **Add Practice Owner**. | The panel shows the new login with a **temporary password**, shown once, of the form *Word-Word-123* (a capitalised adjective, a noun, three digits; U-047). Note the **form only** in the sheet, never the password itself. |
| A7 | Menu > **ADMINISTRATION** > **Security administration**. Open `deploy1`. | `deploy1`'s own **Disable** control is not available, with the text "You cannot disable your own account." (U-053). |
| A8 | Sign out. Sign in as `owner1` with the temporary password. | You must set a new password first; use your second password (12+ characters). Then the Dashboard opens, with **no** Add Practice Owner notice. **Use `owner1` for every step from here on.** |

### B. Navigation, dashboard and workspace (slice 3)

| # | Do | Expect |
|---|---|---|
| B1 | Look at the side menu. | In order: Dashboard, Patients, **PATIENT RECORDS**, **SCHEDULE**, **DAILY WORK**, **PRACTICE SETUP**, **ADMINISTRATION**, **MY ACCOUNT**, with the group headings in capitals. **Reports** is under Daily work. |
| B2 | Look at the Dashboard. | Real widgets (today's schedule, my follow-ups due, unread messages, alerts) instead of a placeholder. Empty states are fine on a new installation. |
| B3 | PATIENT RECORDS > **Register patient**. First name Ann, last name Lee, date of birth 03/14/1985, phone 555-010-0100, address 1 Main St, Austin, TX 78701. Register. | No patient bar at the top of this page (F-034, F-035). The confirmation reads "Ann Lee, born 03/14/1985, is now in the system." |
| B4 | Open Ann's record. | The patient bar shows "DOB 03/14/1985 (… y)". The workspace shows its grouped section tabs. |

### C. Billing presentation (slice 4)

| # | Do | Expect |
|---|---|---|
| C1 | In Ann's record, open **Billing**. | Sub-tabs **Account**, **Procedures to bill**, **Statements & receipts** and **Timeline**; Account opens first. |
| C2 | Menu > PRACTICE SETUP > **Billing settings**. | The payment-method settings are on this page. They are not inside Ann's Billing tab (F-193). |

### D. Messaging, notifications and follow-ups (slice 5)

| # | Do | Expect |
|---|---|---|
| D1 | First add a colleague to message: PRACTICE SETUP > **Practice configuration** > **Staff** tab > **Add staff member**: display name "Walk Colleague", username `walk1`, any working role (for example Front desk). If **Make this person the Practice Owner** is shown, leave it unticked. Save; a temporary password is shown once: do not record it, close the panel. Then DAILY WORK > **Messages** > **New message**. In **Find a person** type "Walk", tick **Walk Colleague**, subject "Walkthrough", any text, priority Normal. Send. | "Walk Colleague" is listed on the Staff tab as Active. The message is sent and appears in your **Sent** list. (`deploy1`, the Deployment Administrator, is not offered in recipient search.) |
| D2 | Open Ann's record > **Follow-ups** tab (in the Grouped layout: Visits & Orders > Follow-ups) > **New follow-up**: title "Walkthrough call", due tomorrow at 09:30, and in **Responsible person** choose yourself, the signed-in Practice Owner, by the name the list shows (not the username). Create. Then DAILY WORK > **My follow-ups** (it lists only follow-ups assigned to you; it has no New follow-up button). If it is not listed, do not create another: check its Responsible person on Ann's Follow-ups tab and note what you see. | In **My follow-ups** the follow-up is listed with its due date as MM/DD/YYYY and the time. |
| D3 | Open **Notifications**. | The notification views are separate tabs with a visible gap between them (F-139, F-167). |

### E. Configuration and wording (slice 6)

| # | Do | Expect |
|---|---|---|
| E1 | PRACTICE SETUP > **Practice configuration** (Practice tab). Look at Time zone and Currency. Then, in the **Location** section on the same tab, click **Add location**, name it "Walkthrough Location", leave it active, and save. | Time zone and Currency are read-only (dashed outline). "Walkthrough Location" is listed as **Active**. (A fresh installation has no location, and **Add operatory** stays disabled until an active location exists: "Create an active location on the Practice tab before adding operatories.") |
| E2 | Open the **Operatories** tab (Add operatory is now enabled). **Add operatory**, name "Walkthrough Op", save. In its row, click **Deactivate**. Tick **Show inactive**. Then click **Reactivate** in its row. | After Deactivate: "Deactivated the operatory." and, with Show inactive ticked, the row shows **Inactive**. After Reactivate: "Reactivated the operatory." and the row shows **Active**. The wording is Deactivate / Inactive / Reactivate (PD-34). Use only this new record, nothing else. |
| E3 | Open the **Providers** tab and start adding a provider (do not save). Look at **Specialty**. Then Cancel. | Specialty is a **choice from a list** (with a separate **Custom specialty** text field when the list's custom option is chosen), not a single free-text box (PD-31). |

### F. Reports and measurement (slice 7)

| # | Do | Expect |
|---|---|---|
| F1 | DAILY WORK > **Reports**, choose **Measurement and baselines**. In the **Baselines** section click **Set a baseline**. In the side panel: Name "Walkthrough baseline A", First day = the first day of last month, Last day = the last day of last month. Click **Save the baseline**. | Below the Baselines table: "Baseline "Walkthrough baseline A" saved for … to …." The table lists it once. |
| F2 | Click **Set a baseline** again and enter **exactly** the same name and days. Click **Save the baseline**. | Inside the side panel, under the date fields, a red message: "A baseline with this name and period already exists." Cancel the panel. The table still lists "Walkthrough baseline A" once. |
| F3 | In the report filters at the top of the page, set **First day** = the first day of last month and **Last day** = today (this **overlaps** the baseline), then click **Show report**. Go to **Comparison with a baseline**. (With only one baseline there is no **Compare with** list: the latest baseline, "Walkthrough baseline A", is used, and the line "Compared with Walkthrough baseline A (…)" names it.) | In the comparison table, the **Why** column of the metric rows reads "Your baseline period must end before the period you are comparing it to." and the **Change** column reads "No change shown" (F-217). |

### G. Date format (slice 8)

| # | Do | Expect |
|---|---|---|
| G1 | PRACTICE SETUP > **Practice configuration** > Practice tab. If no **Date format** section is shown yet, first enter a practice name (for example "Walkthrough Practice") and click **Save practice information**; the **Date format** section then appears below it. Then **Date format**: **DD/MM/YYYY (for example 14/03/1985)** > **Save date format**. | The practice information is saved (if it was needed) and the **Date format** section is shown. The date format is saved, with no sign-out. |
| G2 | Open Ann's record. | The patient bar shows "DOB 14/03/1985". |
| G3 | SCHEDULE > **Calendar**: the day view, then **Week**. | The headings use DD/MM/YYYY (for example "Monday 07/12/2026", "Week of 07/12/2026 to 13/12/2026"). Times keep their usual form. |
| G4 | DAILY WORK > **My follow-ups**: "Walkthrough call". | Its due date shows as DD/MM/YYYY. |
| G5 | Set Date format back to **MM/DD/YYYY (for example 03/14/1985)** > **Save date format**. Reopen Ann's record. | "DOB 03/14/1985" again, with no sign-out. |
| G6 | **Optional, only if you create and open a printed document** (for example a statement from Ann's Billing > Statements & receipts). Open its PDF. | Its dates are printed as "6 Dec 2026"-style text (day, short month, year), whatever the screen setting (S8-D5). **If you do not create and open one, mark N/A.** N/A is not a pass. |

### H. Finish

| # | Do | Expect |
|---|---|---|
| H1 | Close the private window. Tell the agent you are done. | The agent runs the stop script. The throwaway installation, its database and its folder are removed, and residue is back to `1 0 0`. |

## 4. Observation sheet (filled by the owner only)

Mark each step **Pass**, **Fail**, **Note** or (only where shown) **N/A**. Comments describe what you saw. **No token, password, code, QR or recovery code**, in comments or screenshots.

| Step | Pass / Fail / Note / N/A | Your comment | Screenshot (optional; file name) |
|---|---|---|---|
| A1 | | | |
| A2 | | | |
| A3 | | | |
| A4 | | | (no screenshot: secret on screen) |
| A5 | | | |
| A6 | | | (no screenshot: password on screen) |
| A7 | | | |
| A8 | | | |
| B1 | | | |
| B2 | | | |
| B3 | | | |
| B4 | | | |
| C1 | | | |
| C2 | | | |
| D1 | | | |
| D2 | | | |
| D3 | | | |
| E1 | | | |
| E2 | | | |
| E3 | | | |
| F1 | | | |
| F2 | | | |
| F3 | | | |
| G1 | | | |
| G2 | | | |
| G3 | | | |
| G4 | | | |
| G5 | | | |
| G6 | Pass / Fail / Note / **N/A** (N/A unless a document was created and opened) | | |
| H1 | | | |

- **30 steps** (A1–A8, B1–B4, C1–C2, D1–D3, E1–E3, F1–F3, G1–G6, H1). Only G6 may be N/A.
- **The record:** the agent copies the completed sheet unedited into `docs/design/evidence/ALV-N027_OWNER_WALKTHROUGH/`, with the session times and the residue checks, and proposes it for its own commit review.

## 5. Wording checked against the source (for review)

- **Setup:** fields "Setup token", "Username", "Password", "Confirm the password"; "Go to sign in".
- **MFA:** "Set up an authenticator app"; "Enter the current code from your authenticator app"; the recovery codes; "Continue". `MustEnrollMfa` is set only for the Deployment Administrator.
- **Accounts:** "Add Practice Owner" (the dashboard notice and its side panel: Display name, Job title, Username; the role fixed and shown as "Administrator"; on success the panel shows the issued login and temporary password); "You cannot disable your own account."; the 12-character password minimum (`DeploymentSetupService.MinimumPasswordLength`) for setup and for the forced change.
- **Operatories:** "Deactivate" / "Reactivate" buttons, "Deactivated the operatory." / "Reactivated the operatory.", "Active" / "Inactive", "Show inactive" (`ConfigEntityPanel`).
- **Providers:** "Specialty" (a select), "Custom specialty" (`PeopleTabs`).
- **Baselines:**
  - the form fields "Set a baseline", "Name", "First day", "Last day", "Save the baseline", "Baselines, newest first";
  - the server message "A baseline with this name and period already exists." (409 `baseline_exists`);
  - the comparison message "Your baseline period must end before the period you are comparing it to."
  - **Where they appear (from the source, revision 3):**
    - the duplicate message: `BaselineSection.tsx`, the side panel's `role="alert"` paragraph under the date fields (`error` from `reportErrorMessage`);
    - the comparison message: `MeasurementComparisonService.cs` sets it as each comparison's `Message` (`BaselineNotBefore`; `MeasurementBaselineTests.cs:243` asserts it on every row), shown by `ComparisonSection.tsx` in the **Why** column; the **Change** column shows "No change shown" when a row is not comparable.
    - the measured period: `ReportFilterBar.tsx`, "First day", "Last day", "Show report"; the report is "Measurement and baselines" (`reportCatalog.ts`); "Compare with" appears only with more than one baseline.
  - The exact rendering at run time remains the owner's observation.
- **Operatories:** "Create an active location on the Practice tab before adding operatories." (`OperatoriesTab`, while no active location exists).
- **Date format:** the three choices "MM/DD/YYYY (for example 03/14/1985)", "YYYY-MM-DD (for example 1985-03-14)", "DD/MM/YYYY (for example 14/03/1985)", and "Save date format".

## 6. Next steps (each a separate owner decision)

1. Review this guide and the three scripts (`scripts/Start-OwnerWalkthrough.ps1`, `scripts/Show-OwnerSetupToken.ps1`, `scripts/Stop-OwnerWalkthrough.ps1`), all drafted and not run.
2. The owner's go: the agent starts the environment and gives the session file path; the owner gets the token with §1.4 in their own window and walks through §3 in a fresh private window.
3. The stop script; the owner's sheet committed as its own record.
4. Then the final ALV-N027 package review.
