Written for: the owner, who runs the final manual E2E on RC-PRE-N013 R05 by hand.

# First-release manual E2E run sheet R01 (successor to the RC-PRE-N013 R05 run sheet R01; prepared 2026-12-27; nothing executed)

**Successor note (2026-12-27):** this sheet supersedes `MANUAL_E2E_RUN_SHEET_R05_R01.md` for future first-release manual runs. The owner removed **N42-3.2** (legacy quick-entry prescription wording) from first-release manual scope: the launch is a fresh install with no legacy prescription imports, so no such record can exist. Its legacy fixture reminder and BLOCKED instruction are removed; the inventory is **162** IDs. Automated coverage stays in walkthroughs W47 and W48. The historical R05 outcome (N42-3.2 BLOCKED, not run manually) is recorded in `docs/design/evidence/RC-PRE-N013/MANUAL_E2E_RESULTS_R02.md`. The sheet used for R05 and its archived copy are unchanged. **Before the next run:** refresh the candidate, build identity, dates, session folder and evidence paths for that run; the R05 values below are kept only as the template.

**Basis:** the independent acceptance of the combined Stage 2 evidence (`.alveara/reviews/RC-PRE-N013-RESUME/R02.md`). This sheet only prepares the run. You run it, and you give the release-transition clearance separately afterwards.

## 1. Candidate and build (read-only checks, 2026-12-22)

| Check | Result |
|---|---|
| R05 worktree HEAD | `bd413ad54dc17ff3fe9a3fbad1d36f0bbc7f9feb`, clean (0 changed or untracked files) |
| Build identity vs the R04 Window 1 record | **PASS**: chain host 3 assemblies, test 4, client `dist` 11 files equal the recorded identity (written to private scratch only; nothing rebuilt) |
| Product API `Alveara.Api.dll` (the one you will use) | byte-equal to the recorded build's `Alveara.Api.dll` (`dc07f97b…54c4`) |
| Client `dist\index.html` | present |
| Chrome / Edge | 159.0.8154.113 / 159.0.4402.72, the pinned versions; **no drift** |
| .NET SDK / EF / Node / npm / Playwright | 11.0.101 / 10.0.12 / v24.19.0 / 11.17.0 / 1.63.0, the pinned versions; no drift |
| SQL Server | Express 17.0.1165.4, the pinned version |
| Screen reader | **Narrator** present (built in). NVDA is not installed. Firefox is not installed, which the manual run does not need. |
| Ports 5072 / 5173 | free; no services left running |
| PDF engine (test data) | present |

## 2. FR-4: the dataset (recommendation; nothing created in this pass)

**Recommendation:**
- A fresh, dedicated, throwaway synthetic installation used only for this E2E.
- It starts **Fresh** at R05's own migrations.
- You complete first-run setup in it.
- It holds only the synthetic data the run sheet creates (Alice Anderson, Brian Baker, Carla Chen, Daniel Diaz and the bulk-import rows).
- It is **never AlveraDev**, never an existing test database or template, and never a restored old checkpoint. The old `checkpoint-*.bak` files come from older schemas and the AlveraDev procedure.
- No real patient data.

**The existing route that fits best:** `scripts/Start-OwnerWalkthrough.ps1` at R05, with its verified teardown `Stop-OwnerWalkthrough.ps1`. It:
- creates a fresh `AlveraWalk_owner_<8 hex>` database in the test-data folder, never AlveraDev;
- applies every migration and leaves it in Setup mode;
- runs the **product** API, with no test-support routes, on loopback only;
- leaves the setup token for you to issue yourself (`Show-OwnerSetupToken.ps1`, in your own window);
- tears everything down only after it has checked it.

No repository seed creates the roles and scenarios. The accumulated chain builds similar data, but it always drops its database, and the dev seed scripts are fixed to AlveraDev. The data is therefore created by hand, in the first sections of this sheet. Creating it is itself part of the E2E.

**Setup the launcher still needs (owed, needs your Go):** as written, `Start-OwnerWalkthrough.ps1` does two things this E2E cannot accept:
- it runs `dotnet build`, which would replace the preserved build;
- it serves the client from the Vite **dev server** on port 5173, not from the tested `dist`.

The smallest change is a **private copy** of the launcher, not committed to R05, that:
1. drops the `dotnet build` line and uses the existing `src\Alveara.Api\bin\Debug\net10.0\Alveara.Api.dll`;
2. sets `ClientBuildPath` to `src\alveara-client\dist`, so the product API serves the tested build on `http://127.0.0.1:5072`, and starts no dev server;
3. after start-up, runs `node scripts\stage2\ClientServingCheck.mjs --dist src\alveara-client\dist --base http://127.0.0.1:5072 --expect <R04 Window 1 build-identity.json> --when manual-e2e-start` and refuses to continue unless it passes;
4. is otherwise unchanged. It keeps the same name pattern, session file and teardown, so `Stop-OwnerWalkthrough.ps1` works as it is.

**Commands after authorization** (each block starts in the frozen R05 worktree):

```powershell
Set-Location -LiteralPath '<r05-worktree>'
# 1. Start (prints the session file path; refuses if 5072/5173 are busy or anything exists already)
& '<private prep folder>\Start-OwnerE2E-R05.ps1'
# 2. In YOUR OWN PowerShell window only: issue the setup token
.\scripts\Show-OwnerSetupToken.ps1 -SessionFile '<session file printed by step 1>'
```

**Dataset check before section 1 of the checklist:**
- `GET http://127.0.0.1:5072/api/setup/status` answers mode `setup` before setup, and `normal` after it.
- The served-build check printed PASS.
- The database name starts `AlveraWalk_owner_`.
- After Part A below, Security administration lists exactly the accounts you created.

## 3. Before you begin

Have these ready before Part A:

- [ ] **An authenticator app on your phone** (Microsoft Authenticator, Google Authenticator or similar). Only the Deployment Administrator `deploy1` has to enrol.
- [ ] **Two passwords of your own**, 12 or more characters: one for `deploy1`, one for `owner1`. Don't write them in this sheet.
- [ ] **A private (InPrivate) browser window.** Open a second one when two users must be signed in at once.
- [ ] **Narrator:** press Windows + Ctrl + Enter once to check it starts, then the same keys to stop it.
- [ ] **Browser zoom:** Ctrl and + to 200 %, Ctrl+0 to reset. Use the browser's zoom, not the window size.
- [ ] **Window sizes:** 1440 px for normal work; 390 px for the phone-width rows (press F12, then the device toolbar icon, then type 390 as the width).
- [ ] **Sample files** are in `<private-manual-e2e-folder>\files\`, and `patients.csv` is in `<private-manual-e2e-folder>\`.
- [ ] **Your notes and screenshots** go in `<private-evidence-root>\RC-PRE-N013\manual-e2e\2026-12-22\`.

**Synthetic staff passwords.** These are throwaway: the database is deleted when you stop the session. The app generates every staff member's temporary password, shows it **once**, and asks for a new one at first sign-in (12 characters minimum). Use these new passwords, so the whole sheet works from one list:

| Username | Display name | Role in the app | New password at first sign-in |
|---|---|---|---|
| `dentist1` | Dr. Dana Dentist | Dentist | `<private temporary password>` |
| `hygienist1` | Harper Hygienist | Hygienist | `<private temporary password>` |
| `assistant1` | Alex Assistant | Assistant | `<private temporary password>` |
| `frontdesk1` | Fran Frontdesk | Front desk | `<private temporary password>` |
| `billing1` | Bill Billing | Billing | `<private temporary password>` |
| `manager1` | Maya Manager | Office manager | `<private temporary password>` |

`admin` in the checklist means **`owner1`** (Pat Owner, the Practice Owner, role Administrator). If a step is refused for `owner1` but works for `deploy1`, use `deploy1` and note it.

## 4. Setup, step by step (do Parts A to E in order, before checklist row 1)

Write PASS, FAIL or BLOCKED and a note against each step in your notes. A step that fails is a finding; stop and tell the agent if you can't go on.

### Part A. First run and the Deployment Administrator

| Step | Do | Expect |
|---|---|---|
| A1 | Open a **new PowerShell window yourself**, with no transcript or screen recording running. Run the token command from the setup note, section 5. Copy the token it shows. | One setup token is shown with installer instructions. It is written to no file. |
| A2 | In a fresh private browser window, open **http://127.0.0.1:5072/setup**. | The setup page, with **Setup token**, **Username**, **Password** and **Confirm the password**. No "server unreachable" banner. |
| A3 | Setup token: paste it. Username: `deploy1`. Password: your first password, twice. Submit. | **"Setup is complete. DentalKeep is restarting…"**. Within 2 minutes the **sign-in page opens by itself**. If it says "DentalKeep did not come back", stop and tell the agent; don't refresh or retry. Close the PowerShell window that showed the token. |
| A4 | Sign in as `deploy1`. | The **Multi-factor authentication** enrolment page opens, not the Dashboard, with the notice "Your Deployment Administrator account must set up multi-factor authentication before you continue." |
| A5 | Click **Set up an authenticator app**. Scan the QR code with your phone. Type the 6-digit code into **Enter the current code from your authenticator app** and confirm. | One-time **recovery codes** are shown. Keep them privately if you want them, never in this sheet or a screenshot. **Continue** is offered. |
| A6 | Click **Continue**. | The **Dashboard**, with the Deployment Administrator's notice and an **Add Practice Owner** button. |

### Part B. The Practice Owner

| Step | Do | Expect |
|---|---|---|
| B1 | Click **Add Practice Owner**. Display name `Pat Owner`, Job title `Practice owner`, Username `owner1`. The role is fixed as **Administrator**. Click **Add Practice Owner**. | The panel shows `owner1`'s **temporary password, once**, in the form Word-Word-123. Note only the form, never the password. Copy it for B3. |
| B2 | Menu **ADMINISTRATION > Security administration**. Open `deploy1`. | `deploy1` can't disable itself: "You cannot disable your own account." |
| B3 | Sign out. Sign in as `owner1` with the temporary password. | You must set a new password first. Use your second password (12+ characters). Then the Dashboard, with **no** Add Practice Owner notice. **Use `owner1` from here on**, unless a step names another user. |

### Part C. Guided Practice Setup (as `owner1`)

Open the guided **Practice Setup**: offered on the Dashboard for the Practice Owner, or PRACTICE SETUP in the menu. Its step list reads:

1. Practice information, location and visit workflow
2. Staff members
3. Providers
4. Operatories
5. Appointment types
6. Availability
7. Review and finish

Everything saves as you go. **Next** and **Back** move between steps.

| Step | Do | Expect |
|---|---|---|
| C1 | **Step 1, Practice information:** Practice name `Alveara Test Dental`; Phone `555-010-0000`; Address `100 Main St, Austin, TX 78701`; Default patient country `United States`. Save. | Saved. **Time zone** and **Currency** are read-only (Time zone "Set by the deployment…", Currency "Fixed for the first release."). Note what they show. |
| C2 | Same step, **Location** section: add a location named `Main Office`, active. Save. | "Main Office" is listed as **Active**. |
| C3 | Same step, **visit workflow**: look at it and leave the defaults. | Shown, no error. Note what it offers. |
| C4 | **Step 2, Staff members > Add staff member**, for `dentist1` from the table in section 3: Display name `Dr. Dana Dentist` (First name `Dana`, Last name `Dentist` if asked), Job title `Dentist`, Username `dentist1`, Role **Dentist**. Leave **Make this person the Practice Owner** unticked (it shouldn't be offered, because a Practice Owner exists). Save. | The panel turns into the **one-time temporary password** step. Copy that temporary password to a private scratch note (not this sheet), then close. Dr. Dana Dentist is listed as **Active**. |
| C5 | Repeat C4 for `hygienist1` (Harper Hygienist, Hygienist), `assistant1` (Alex Assistant, Assistant), `frontdesk1` (Fran Frontdesk, Front desk), `billing1` (Bill Billing, Billing) and `manager1` (Maya Manager, Office manager). | Six staff members listed, Active, with the right roles. If **Assistant** isn't offered, mark the assistant cases BLOCKED and note it. |
| C6 | **Step 3, Providers > add:** Staff member **Dr. Dana Dentist**, Specialty **General Dentistry** (from the list). Save. Then add **Harper Hygienist**, Specialty **Dental Hygiene**. Save. | Two providers. Specialty is a list, with **Custom specialty** only for the custom option. Only a dentist or hygienist can be a provider. |
| C7 | **Step 4, Operatories:** add `Operatory 1`, `Operatory 2`, `Hygiene 1`. | Three operatories, Active. (Adding one needs the active location from C2.) |
| C8 | **Step 5, Appointment types:** add `New patient exam` 60, `Cleaning` 45, `Filling` 60, `Emergency` 30 (**Default duration (minutes)**, steps of 5). Then try `Test` 47. | The four are saved. 47 is refused: durations must be in 5-minute steps. Don't save `Test`. |
| C9 | **Step 6, Availability:** for **Dr. Dana Dentist**, add weekly hours **Monday to Friday, 08:00 to 17:00**. Then **Add blocked time**: **Blocked from** Wednesday 2026-12-30 12:00, **Blocked until** Wednesday 2026-12-30 13:00, reason `Lunch`. Repeat for **Harper Hygienist**. | Each provider shows weekly hours and one blocked time. Without weekly hours a provider can't be booked. |
| C10 | **Step 7, Review and finish:** read the summary, then **Finish**. | Every step is shown as done. Finish completes the guided setup once. |

### Part D. Staff first sign-in (do it once per account; it also tests the forced password change)

| Step | Do | Expect |
|---|---|---|
| D1 | In a second private window, sign in as `dentist1` with the temporary password from C4. | You must set a new password first. Enter `<private temporary password>` twice. Then the Dashboard, with the menu for a Dentist. Sign out. |
| D2 | Repeat D1 for `hygienist1`, `assistant1`, `frontdesk1`, `billing1` and `manager1`, with the new passwords from section 3. | Each one signs in and sees its own menu. Write down any menu entry that surprises you; checklist row 1.07 compares them. |
| D3 | Close the scratch note that held the temporary passwords. | From now on everyone signs in with the section 3 passwords. |

### Part E. Fees, registration settings and the check before the checklist (as `owner1`, then `billing1`)

| Step | Do | Expect |
|---|---|---|
| E1 | As `billing1` (or `owner1` if Billing isn't offered it): menu **Procedures and fees > Add procedure**. Source of the code set **Local** (no licence needed). Add `L1000` Exam 75.00, `L2000` Cleaning 110.00, `L3000` Composite filling 180.00, `L4000` Crown 950.00, `L5000` X-ray set 60.00 (**Code**, **Description**, **Fee (US dollars)**). | Five procedures listed with their fees. |
| E2 | As `owner1`: **Patient Registration Settings**. Read which fields are required. Leave the defaults. | Write the required fields in your notes; section 2 of the checklist uses them. |
| E3 | Menu **SCHEDULE > Calendar**, today and then **Week**. | Both providers and the three operatories are shown; the hatched areas are non-working time, and Wednesday 2026-12-30 12:00-13:00 is blocked. |
| E4 | **Optional, for 13.06:** tell the agent "take the checkpoint". It is taken after checklist **section 3**, not now (see the setup note, section 7). | — |

**Setup done.** Go on to the checklist, row 1. Patients are created in checklist section 2, from the patient table at its top. Every value is given there.

## 5. Launch, shutdown and recording

- **Launch:** section 2, steps 1–2. Open a fresh private window at `http://127.0.0.1:5072/setup`.
- **Served build:** the launcher's check (section 2, item 3) must have printed PASS. To recheck at any time, run the same `ClientServingCheck.mjs` command with `--when manual-e2e-recheck`.
- **Shutdown:**
  ```powershell
  Set-Location -LiteralPath '<r05-worktree>'
  .\scripts\Stop-OwnerWalkthrough.ps1 -SessionFile '<session file>'
  ```
  Expect exit 2 with "residue 33 0 0" (the 33 protected test databases; this means clean). It removes the processes, the database and the session folder, and touches nothing else.
- **Results:** fill in the Observation column below.
  - For anything other than PASS, add a finding: case number, what you did, what you expected, what happened, and the screenshot name.
  - Keep screenshots and any exported files in the **private evidence folder** for RC-PRE-N013 (a `manual-e2e` subfolder), never in git.
  - The filled-in sheet goes to the reviewer as a summary, with no screenshots of patient-like data.

## 6. Ordered checklist, fully scripted (162 rows)

**Every value is given. Type exactly what is written, in the order given.** Nothing in this section is left for you to make up. If a screen offers a field that the row does not name, leave it empty or at its default. If a button or label is worded differently on screen, use the nearest one and write the wording you saw in your notes.

**Fixed dates used everywhere below** (today is Wednesday 2026-12-23):

| Name in the steps | Date |
|---|---|
| **Booking day** | **Monday 2026-12-28** |
| **Lunch day** | **Wednesday 2026-12-30** (the blocked time you set in Part C9 must be this day, 12:00 to 13:00) |
| **Past day** | **Monday 2026-12-21** |

**The patients you will type in** (section 2). The bulk import in section 11 uses the same people, so type them exactly:

| Patient | First | Middle | Last | Date of birth | Sex | Phone | Email | Address | Line 2 | City | State | Postal | Country |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Alice | `Alice` | | `Anderson` | `03/14/1985` | Female | `555-010-0101` | `alice.anderson@example.test` | `101 Maple Street` | | `Springfield` | `IL` | `62701` | United States |
| Brian | `Brian` | `J` | `Baker` | `11/02/1979` | Male | `555-010-0102` | `brian.baker@example.test` | `22 Oak Avenue` | `Apt 4` | `Springfield` | `IL` | `62702` | United States |
| Carla | `Carla` | | `Chen` | `07/21/1992` | Female | `555-010-0103` | `carla.chen@example.test` | `350 Pine Road` | | `Springfield` | `IL` | `62703` | United States |
| Daniel | `Daniel` | | `Diaz` | `05/09/2014` | Male | `555-010-0104` | *(empty)* | `350 Pine Road` | | `Springfield` | `IL` | `62703` | United States |
| Zoë | `Zoë` | | `O'Neil` | `08/30/1988` | Female | `555-010-0120` | `zoe.oneil@example.test` | `9 Lake Drive` | | `Springfield` | `IL` | `62720` | United States |

To type **ë**: hold Alt and type 0235 on the number pad, or copy it from this sheet.

**How to sign in as someone:** sign out (top right), then on the sign-in page type the username and the password from the table in section 3 (`owner1`: your own password). "**admin**" means `owner1`.

**Two windows at once:** window 1 is your normal private window. Window 2 is a **second, separate** InPrivate window (Ctrl+Shift+N from window 1 shares the same session, so for a *different user* open a different browser, e.g. Chrome InPrivate in Edge plus Chrome Incognito).

**Recording:** after each row write PASS, FAIL or BLOCKED in the last column. For anything but PASS add one line: what you did, what you expected, what you saw, screenshot name.

### 1. Sign-in, accounts and permissions

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 1 | 1.01 | nobody | 1. Sign out if signed in. 2. Type `http://127.0.0.1:5072/patients` in the address bar, Enter. | You land on the **sign-in page**, not the patients list. | |
| 2 | 1.02 | — | On the sign-in page: Username `owner1`, Password `WrongPassword-999`. Click **Sign in**. Then Username `nosuchuser`, Password `WrongPassword-999`, **Sign in**. | Both refused with the **same** plain message. Nothing says whether the username exists. | |
| 3 | 1.03 | owner1 (your own password) | Username `owner1`, your own password, **Sign in**. | The **Dashboard**. The menu shows the ADMINISTRATION group (Security administration, Practice configuration, Permission matrix, Audit log, Backup and recovery...). | |
| 4 | 1.04 | owner1 (your own password), then frontdesk1 (`<private temporary password>`) | 1. As owner1: **ADMINISTRATION > Security administration**, open `frontdesk1`, click **Disable**, confirm. 2. Sign out. 3. Sign in as `frontdesk1` / `<private temporary password>`. | Step 3 is **refused** (disabled account). Don't re-enable yet. | |
| 5 | 1.05 | owner1 (your own password), then billing1 (`<private temporary password>`) | 1. Sign in as owner1. Security administration: **Disable** `billing1`. 2. Sign out, sign in as `billing1` / `<private temporary password>`: refused. 3. Sign in as owner1, **Enable** `billing1` **and** `frontdesk1`. 4. Sign in as `billing1` / `<private temporary password>`: works. Sign out. | Disabled = refused; after **Enable** both sign in again. | |
| 6 | 1.06 | owner1 (window 1) + manager1 (window 2) | 1. Window 2: sign in as `manager1` / `<private temporary password>`, open **Patients**. 2. Window 1 as owner1: Security administration > `manager1` > **Revoke sessions**, confirm. 3. Window 2: click **Dashboard**. 4. Window 1: `manager1` > **Reset password**, confirm; copy the temporary password to your scratch note. 5. Window 2: sign in as `manager1` / `<private temporary password>` with that temporary password; set the new password `<private temporary password>` again (if refused as "same as before", use `<private temporary password>b` and use that for manager1 from now on). | Step 3: window 2 is **signed out** on that click. Step 5: forced to set a new password, then the Dashboard. | |
| 7 | 1.07 | each of the 6 staff, then owner1 (your own password) | Sign in as each staff user in turn. For each, write down the **menu groups and entries** you see. Sign out after each. | No staff user sees ADMINISTRATION entries. **billing1** sees **Procedures and fees**. **hygienist1** and **assistant1** do **not** see Procedures and fees. Note the full list for each. | |
| 8 | 1.08 | frontdesk1 (`<private temporary password>`) | Sign in as `frontdesk1` / `<private temporary password>`. Type `http://127.0.0.1:5072/admin/audit-log`, Enter. Then `http://127.0.0.1:5072/admin/users`, Enter. | Both show a **permission-denied** page, never the screen itself. | |
| 9 | 1.09 | owner1 (your own password) | **ADMINISTRATION > Permission matrix**. Compare each role's column with what you wrote in row 7. | The matrix agrees with what each role saw. List any difference as a finding. | |
| 10 | 1.10 | owner1 (your own password) | 1. Open **Patients**. 2. Sign out. 3. Press the browser **Back** button 3 times. | You never see the Patients list or any signed-in page again; you stay on (or are returned to) sign-in. | |
| 11 | 1.11 | owner1 (your own password) | 1. Sign in as owner1. Menu **Multi-factor authentication** (under your account / ADMINISTRATION). 2. Click **Set up an authenticator app**. The QR code shows. 3. **Don't scan it.** Click **Cancel** (or Dashboard). 4. Sign out, sign in as owner1 again. | Sign-in is unchanged: **no** MFA code asked for owner1. Note how the screen words it. | |
| 12 | 1.12 | owner1 (your own password), then frontdesk1 (`<private temporary password>`) | 1. As owner1: Security administration > `frontdesk1` > **Session timeout (minutes)** = `5`, **Save**. Expect "Session timeout updated." 2. Try `4`, Save: expect "Session timeout must be between 5 and 1440 minutes." Set back `5`. 3. Sign out. Sign in as `frontdesk1` / `<private temporary password>`. 4. **Patients > Register patient**, type First name `Idle`, Last name `Test`. **Don't save.** 5. Don't touch anything for **6 minutes**; watch the screen. 6. Afterwards, as owner1, set frontdesk1's timeout back to its original value (written in step 1 before you changed it). | Before the end, a **session-expiring notice** appears. Then you're **signed out** with a clear message. Record whether you were warned about the unsaved form. **There is no "Stay signed in" button: this is F-017, OPEN and owner-protected. Record "F-017 open (owner-protected)", not a new finding.** | |

### 2. Patient registration and search

Sign in as **frontdesk1** for the whole section unless the row says otherwise. Menu **PATIENTS > Register patient**.

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 13 | 2.01 | frontdesk1 (`<private temporary password>`) | Open **Register patient**. Type nothing. Click **Register patient**. | Every required field (marked *) shows its own error: First name, Last name, Date of birth, Phone, Address, City, State, Postal code, Country (+ any made required in Part E2). **Nothing saved.** | |
| 14 | 2.02 | frontdesk1 (`<private temporary password>`) | Type: First name `Alice`, Middle name *(empty)*, Last name `Anderson`, Date of birth `03/14/1985`, Sex **Female**, Phone `555-010-0101`, Email `alice.anderson@example.test`, Address `101 Maple Street`, Address line 2 *(empty)*, City `Springfield`, State `IL`, Postal code `62701`, Country **United States**. Click **Register patient**. | "**Registration complete**"; you're on **Alice Anderson's** record. Note her MRN. | |
| 15 | 2.03 | frontdesk1 (`<private temporary password>`) | Open Register patient again and type the same: First name `Alice`, Middle name *(empty)*, Last name `Anderson`, Date of birth `03/14/1985`, Sex **Female**, Phone `555-010-0101`, Email `alice.anderson@example.test`, Address `101 Maple Street`, Address line 2 *(empty)*, City `Springfield`, State `IL`, Postal code `62701`, Country **United States**. Click **Register patient**. | Refused or warned as a **duplicate**; the existing Alice is shown to compare. Choose cancel; **no second Alice**. | |
| 16 | 2.04 | frontdesk1 (`<private temporary password>`) | Register: First `Alicia`, Last `Anderson`, DOB `03/14/1985`, Sex Female, Phone `555-010-0111`, no email, Address `101 Maple Street`, City `Springfield`, State `IL`, Postal `62701`, Country United States. **Register patient**. | Warned as a **possible duplicate** of Alice. Choose **different person** and save. Alicia is created. | |
| 17 | 2.05 | frontdesk1 (`<private temporary password>`) | Type: First name `Brian`, Middle name `J`, Last name `Baker`, Date of birth `11/02/1979`, Sex **Male**, Phone `5550`, Email `brian.baker@example.test`, Address `22 Oak Avenue`, Address line 2 `Apt 4`, City `Springfield`, State `IL`, Postal code `62702`, Country **United States**. Click **Register patient**. | **Field error on Phone** (too few digits). Nothing saved. Leave the form. | |
| 18 | 2.06 | frontdesk1 (`<private temporary password>`) | Type: First name `Brian`, Middle name `J`, Last name `Baker`, Date of birth `01/01/2030`, Sex **Male**, Phone `555-010-0102`, Email `brian.baker@example.test`, Address `22 Oak Avenue`, Address line 2 `Apt 4`, City `Springfield`, State `IL`, Postal code `62702`, Country **United States**. Click **Register patient**. Then change only Date of birth to `31/02/1990` and click **Register patient** again. | Both refused with a **Date of birth** message (future date; not a real date). Nothing saved. | |
| 19 | 2.07 | frontdesk1 (`<private temporary password>`) | Open Register patient and type: First name `Zoë` (ë = hold Alt, type 0235 on the number pad), Middle name *(empty)*, Last name `O'Neil`, Date of birth `08/30/1988`, Sex **Female**, Phone `555-010-0120`, Email `zoe.oneil@example.test`, Address `9 Lake Drive`, Address line 2 *(empty)*, City `Springfield`, State `IL`, Postal code `62720`, Country **United States**. Click **Register patient**. Then **Patients**, search `O'Neil`. | Saved. **Zoë O'Neil** is shown correctly (ë and ') in the header, list and search. | |
| 20 | 2.08 | frontdesk1 (`<private temporary password>`) | Open Register patient three times. 1st: First name `Brian`, Middle name `J`, Last name `Baker`, Date of birth `11/02/1979`, Sex **Male**, Phone `555-010-0102`, Email `brian.baker@example.test`, Address `22 Oak Avenue`, Address line 2 `Apt 4`, City `Springfield`, State `IL`, Postal code `62702`, Country **United States**. Click **Register patient**. 2nd: First name `Carla`, Middle name *(empty)*, Last name `Chen`, Date of birth `07/21/1992`, Sex **Female**, Phone `555-010-0103`, Email `carla.chen@example.test`, Address `350 Pine Road`, Address line 2 *(empty)*, City `Springfield`, State `IL`, Postal code `62703`, Country **United States**. Click **Register patient**. 3rd: First name `Daniel`, Middle name *(empty)*, Last name `Diaz`, Date of birth `05/09/2014`, Sex **Male**, Phone `555-010-0104`, Email *(empty)*, Address `350 Pine Road`, Address line 2 *(empty)*, City `Springfield`, State `IL`, Postal code `62703`, Country **United States**. Click **Register patient**. | All three saved. | |
| 21 | 2.09 | frontdesk1 (`<private temporary password>`) | Register: First `Double`, Last `Click`, DOB `01/01/1990`, Sex Male, Phone `555-010-0130`, Address `1 Test St`, City `Springfield`, State `IL`, Postal `62730`, Country United States. **Double-click Register patient fast.** Then search `Click`. | **Exactly one** "Double Click" patient. | |
| 22 | 2.10 | frontdesk1 (`<private temporary password>`) | **Patients** search, one at a time: `Anderson`; `And`; `03/14/1985`; `555-010-0102`; `Nobody`. | `Anderson` and `And` find Alice and Alicia; the DOB finds Alice and Alicia; the phone finds Brian; `Nobody` shows a clear **no patients found** message. | |
| 23 | 2.11 | frontdesk1 (`<private temporary password>`) | Open **Brian Baker > Details > Edit details**. Phone `555-010-0199`. **Save**. Press **F5**. | Phone shows **555-010-0199** after reload. | |
| 24 | N39-3.2 | frontdesk1 (`<private temporary password>`) | Open **Alice Anderson > Details**. | **MRN** and **Edit details** on one row; **Personal** and **Contact** cards; **Patient status** with an **Active** badge inside Personal details. | |
| 25 | N39-3.3 | frontdesk1 (`<private temporary password>`) | Alice: **Edit details**, Phone `555-010-0198`, **Save**. Don't touch the mouse; press Tab once and see where you are (or watch the outline). | After Save, keyboard focus is on **Edit details**. (Leave Alice's phone 555-010-0198.) | |
| 26 | N39-3.4 | frontdesk1 (`<private temporary password>`) | Open **Double Click > Details**. Using **only the keyboard** (Tab, Enter): **Deactivate patient**, confirm; then **Reactivate**, confirm. Then once more: **Deactivate patient**, confirm, and **immediately** press Tab twice while it saves. | First time: focus returns to **Deactivate patient**. Second time: focus stays where you **moved it**. Reactivate Double Click afterwards. | |
| 27 | N39-3.5 | frontdesk1 (`<private temporary password>`) | Visit **Dashboard**, **Patients**, **Calendar**. On each, look at the side menu. On Dashboard, click the group toggle on the Dashboard row. | Only the current page's group is open; the toggle opens/closes; a closed group still shows a **current page** marker. | |
| 28 | N39-3.1 | frontdesk1 (`<private temporary password>`) | Press **Ctrl and +** until the browser says **200 %**. Repeat rows 24 and 27. Then **Ctrl+0**. | At 200 %, Details and the side menu: nothing cut off or overlapping, every control reachable. | |
| 29 | 2.12 | frontdesk1 (`<private temporary password>`) | Open **Carla Chen > Details** in tab A. Copy the address, open it in tab B (same window). Tab A: Edit details, Email `carla.c@example.test`, Save. Tab B: Edit details, Phone `555-010-0197`, Save. | Tab B is told the record **changed since you opened it** (conflict). Nothing silently overwritten. Reload and redo tab B's change; both are kept. | |
| 30 | 2.13 | frontdesk1 (`<private temporary password>`) | Open **Daniel Diaz > Household and guarantor**. Set **Guarantor** = **Carla Chen**, relationship **Parent** (or Mother, if offered). Save. Open Carla's Household and guarantor. | Saved. Daniel shows Carla as guarantor; **Carla** shows Daniel as her dependant. | |
| 31 | 2.14 | frontdesk1 (`<private temporary password>`) | Open **Brian Baker > Details > Edit details**, Email `b.baker@example.test`. **Don't save.** Click **Calendar** in the menu. | **Unsaved changes** warning. Choose **Stay**, then **Cancel** the edit (Brian's email stays brian.baker@...). | |
| 32 | 2.15 | billing1 (`<private temporary password>`), then assistant1 (`<private temporary password>`) | Sign in as `billing1` / `<private temporary password>`, open **Alice Anderson**, write down the tabs. Same as `assistant1` / `<private temporary password>`. | Each sees only its allowed tabs (billing1 has **Billing**, no Clinical notes; assistant1 has no Billing). Write both lists. | |

### 3. Scheduling and the visit board

Sign in as **frontdesk1**. Menu **SCHEDULE > Calendar**, go to the **Booking day (Monday 2026-12-28)**. To book: click **New appointment** (or click the empty slot).

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 33 | 3.01 | frontdesk1 (`<private temporary password>`) | New appointment: Patient **Alice Anderson**, Type **New patient exam** (60 min), Provider **Dr. Dana Dentist**, Operatory **Operatory 1**, Date **2026-12-28**, Start **09:00**. Save. | Alice shows 09:00–10:00 on Operatory 1. | |
| 34 | 3.02 | frontdesk1 (`<private temporary password>`) | New: **Brian Baker**, **Cleaning** (45), **Dr. Dana Dentist**, **Operatory 2**, 2026-12-28 **09:30**. Save. | Refused: **provider already booked**. | |
| 35 | 3.03 | frontdesk1 (`<private temporary password>`) | New: **Brian Baker**, **Cleaning**, **Harper Hygienist**, **Operatory 1**, 2026-12-28 **09:00**. Save. | Refused: **operatory in use**. | |
| 36 | 3.04 | frontdesk1 (`<private temporary password>`) | New: **Alice Anderson**, **Cleaning**, **Harper Hygienist**, **Hygiene 1**, 2026-12-28 **09:15**. Save. | Refused: **patient already booked**. | |
| 37 | 3.05 | frontdesk1 (`<private temporary password>`) | New: **Brian Baker**, **Emergency** (30), **Dr. Dana Dentist**, **Operatory 2**, 2026-12-28 **07:00**. Save. Then same but date **2026-12-30** at **12:30**. Save. | Both refused: **provider unavailable**, with the reason (outside hours; blocked: Lunch). | |
| 38 | 3.06 | frontdesk1 (`<private temporary password>`) | New: **Brian Baker**, **Emergency**, **Dr. Dana Dentist**, **Operatory 2**, **2026-12-21** 10:00. Save. | Refused: in the past. | |
| 39 | 3.07 | frontdesk1 (`<private temporary password>`) | New: **Brian Baker**, **Filling** (60), **Dr. Dana Dentist**, **Operatory 1**, 2026-12-28 **10:00**. Save. | **Allowed** (right after Alice's 09:00–10:00). | |
| 40 | 3.08 | frontdesk1 (`<private temporary password>`) | Open Alice's 09:00 appointment > **Reschedule** to 2026-12-28 **13:00**, same provider and operatory. Save. Open it again, look at its history. | Now 13:00–14:00; history shows it was at **09:00**. | |
| 41 | 3.09 | frontdesk1 (`<private temporary password>`) | 1. New: **Carla Chen**, **Cleaning**, **Harper Hygienist**, **Hygiene 1**, 2026-12-28 **11:00**. Save. Open it > **Cancel appointment**, reason `Patient called to cancel`. 2. New: **Zoë O'Neil**, **Cleaning**, **Harper Hygienist**, **Hygiene 1**, 2026-12-28 **14:00**. Save. Open it > **No-show**. 3. Book **Daniel Diaz**, **Cleaning**, **Harper**, **Hygiene 1**, 2026-12-28 **11:00**. | Carla: **Cancelled**; Zoë: **No-show**; step 3 **succeeds** (slot free after the cancel). | |
| 42 | 3.10 | frontdesk1 (`<private temporary password>`) in window 1 **and** manager1 (`<private temporary password>`) in window 2 | Both on the New appointment form at once: **Patient** Brian (window 1) and Carla (window 2), **Emergency**, **Dr. Dana Dentist**, **Operatory 2**, 2026-12-28 **15:00**. Click **Save** in both within 2 seconds. | **One** succeeds; the other is refused as booked. | |
| 43 | 3.11 | frontdesk1 (`<private temporary password>`) | **Visit board** (SCHEDULE > Visit board), go to 2026-12-28. Alice's 13:00: **Check in**, then each next stage the board offers (e.g. Ready > In chair). | Alice moves through each stage in order. Note the stages. | |
| 44 | 3.12 | assistant1 (`<private temporary password>`) | Sign in as `assistant1` / `<private temporary password>`. Visit board 2026-12-28. Brian's 10:00: move to a chair: assign **Dr. Dana Dentist** and **Operatory 1**. | Allowed or refused as the permission matrix says (note which). The **appointment's booked time/provider is not changed**. | |
| 45 | 3.13 | frontdesk1 (`<private temporary password>`) | Calendar: **Day** then **Week**; Next week, Previous week; Provider filter = **Harper Hygienist** only, then all; Operatory filter = **Hygiene 1**, then all; **Today**. | The grid follows each change; hatched areas = non-working time; Today returns to 2026-12-23. | |
| 46 | 3.14 | frontdesk1 (`<private temporary password>`) | Menu **SCHEDULE > Schedule**, date 2026-12-28. | Same appointments as the calendar: Alice 13:00, Brian 10:00, Daniel 11:00, Carla (cancelled), Zoë (no-show), the 15:00 one. | |

### 4. Clinical documentation

Sign in as **dentist1** (`<private temporary password>`). Open **Alice Anderson**.

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 47 | 4.01 | dentist1 (`<private temporary password>`) | Alice > **Clinical** (Medical history): 1. Medical history: condition `High blood pressure`, note `Controlled with medication`. Save. 2. **Allergy**: `Penicillin`, reaction `Hives`, severity **Moderate**. Save. 3. **Medication**: `Lisinopril`, dose `10 mg`, `Once daily`. Save. | All three listed; **Penicillin** allergy shows in the **patient header / Safety strip**. | |
| 48 | 4.02 | dentist1 (`<private temporary password>`) | Alice > **Clinical notes > New note** (encounter today). Text: `Patient reports sensitivity on upper right. Exam performed.` **Save draft**. | Listed as **Draft**. | |
| 49 | 4.03 | dentist1 (`<private temporary password>`) | Open that draft > **Sign** (confirm). | **Signed**, read-only; only **Add addendum** is offered. | |
| 50 | 4.04 | dentist1 (`<private temporary password>`) | On the signed note try to change the text. Then **Add addendum**: `Addendum: patient advised to use sensitive toothpaste.` Save. | The original can't be edited; the addendum is added below it with who/when. | |
| 51 | 4.05 | dentist1 (`<private temporary password>`) | **New note** > **Use template** > pick the first template listed. Change one line to `Template check`. **Save draft**. | Fields fill from the template and are still editable. Leave the draft. | |
| 52 | 4.06 | — | *Replaced by N37-3 below. Nothing to do.* | — | |
| 53 | N37-3.1 | dentist1 (`<private temporary password>`) | Alice > **Safety > Alerts > Add alert**: `Anxious patient - explain each step`, severity **Medium**. Save. **Clearances > Request clearance**: type **Medical clearance**, from `Dr. Primary Care`, reason `Blood pressure before extraction`. Save. | One alert and one open clearance shown. | |
| 54 | N37-3.2 | dentist1 (`<private temporary password>`) | Read the two tab names, and the safety strip. Then **Resolve** the alert (reason `Discussed`). Read them again. | Before: "**Alerts (1 active)**", "**Clearances (1 open)**", matching the strip. After: Alerts (0 active), strip updated. | |
| 55 | N37-3.3 | dentist1 (`<private temporary password>`) | Click **Clearances**. Press **F5**. | **Clearances** is still selected. | |
| 56 | N37-3.4 | dentist1 (`<private temporary password>`) | Press browser **Back**. | You leave Safety (previous page). | |
| 57 | N37-3.5 | dentist1 (`<private temporary password>`) | On the patient strip click **Open safety details**. | Safety opens on **Alerts**. | |
| 58 | N37-3.6 | dentist1 (`<private temporary password>`) | Click once on the **Alerts** tab, then press **Right arrow**, **Left arrow**; on Clearances press **Enter**; on Alerts press **Space**. | Arrows move focus between tabs; Enter/Space select. | |
| 59 | N37-3.7 | dentist1 (`<private temporary password>`) | F12 > device toolbar > width **390**. On Safety: both tabs, then Tab and Shift+Tab through the page. Close F12. | No sideways scroll; focus never hidden under the status line. | |
| 60 | 4.07 | frontdesk1 (`<private temporary password>`), billing1 (`<private temporary password>`) | As dentist1 copy Alice's Clinical address (address bar), and Safety address. Sign in as `frontdesk1` / `<private temporary password>`, paste each. Same as `billing1` / `<private temporary password>`. | **Permission denied** each time (or what the matrix allows: note it). | |
| 61 | 4.08 | hygienist1 (`<private temporary password>`) | Sign in as `hygienist1` / `<private temporary password>`. Alice > Clinical notes > **New note**: `Hygiene visit, light plaque.` Save draft, Sign. | Allowed or refused as the matrix says. Note which. | |

### 5. Odontogram, periodontal, diagnoses

Sign in as **dentist1**. Alice Anderson.

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 62 | 5.01 | dentist1 (`<private temporary password>`) | **Odontogram**: click tooth **14**, surface **O** (occlusal), condition **Filling** (or Restoration). Save. | Tooth 14 shows the filling on O; a history entry. | |
| 63 | 5.02 | dentist1 (`<private temporary password>`) | Tooth **14**, surface **M** (mesial), condition **Decay** (Caries). Save. Open tooth 14's history. | Both entries kept; the old one isn't overwritten. | |
| 64 | 5.03 | dentist1 (`<private temporary password>`) | Tooth **30**: mark **Missing**. Save. Then on tooth 30 surface **O** add **Filling**. Save. | The second is **refused** with a reason (tooth missing). | |
| 65 | 5.04 | dentist1 (`<private temporary password>`) | **Periodontal > New session**. Teeth 2, 3, 4 buccal depths: tooth 2 `3 2 3`, tooth 3 `4 3 5` with **bleeding** on the 5, tooth 4 `2 2 2`. Save. | Saved; bleeding shown on tooth 3. | |
| 66 | 5.05 | dentist1 (`<private temporary password>`) | Same session, tooth 5 first site: `25`. Save. | **Rejected** (out of range). | |
| 67 | 5.06 | dentist1 (`<private temporary password>`) | **New session**: tooth 2 `3 2 3`, tooth 3 `3 3 4`, tooth 4 `2 2 2`. Save. **Compare** with the first. | Tooth 3 differences shown. | |
| 68 | 5.07 | dentist1 (`<private temporary password>`) | **Diagnoses > Add**: `Dental caries`, tooth **14**, link to today's note. Save. | Listed, linked to 14 and the note; **Resolve** offered. | |
| 69 | 5.08 | hygienist1 (`<private temporary password>`) | As `hygienist1` / `<private temporary password>`: Alice > Diagnoses > Add `Gingivitis`. | Allowed or refused as the matrix says. Note which. | |

### 6. Treatment plans, completion, prescriptions

Sign in as **dentist1**. Alice Anderson > **Treatment plans**.

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 70 | 6.01 | dentist1 (`<private temporary password>`) | **New plan**, name `Alice upper right`. **Add item**: procedure **L3000 Composite filling**, tooth **14**, surface **M**. Save. | Fee estimate **$180.00** (from Part E1). | |
| 71 | 6.02 | dentist1 (`<private temporary password>`) | **Add item**: **L4000 Crown**, tooth **3**. Save. **Present** the plan. | Total **$1,130.00**. Status Presented. | |
| 72 | N38-3.1 | dentist1 (`<private temporary password>`) | Plan > **Versions** tab. | Revision history listed. | |
| 73 | N38-3.2 | dentist1 (`<private temporary password>`) | **Activity** tab. | Activity (created, items added, presented) listed. | |
| 74 | N38-3.3 | dentist1 (`<private temporary password>`) | While on Activity, click **Patient copy** in the plan header. Close it. | Patient copy opens; closing returns to **Activity**. | |
| 75 | N38-3.4 | dentist1 (`<private temporary password>`) | **Plan details** tab. | Rationale, explanation for the patient, created by **Dr. Dana Dentist**, and the full estimate wording. | |
| 76 | N38-3.5 | dentist1 (`<private temporary password>`) | Look at each tab for action buttons. | All plan actions are in the **plan header**, above the tabs. | |
| 77 | N38-3.6 | dentist1 (`<private temporary password>`) | Width **390** (F12). Click a plan tab; **Right arrow** through all tabs; **Enter**. | The focused tab always stays visible. | |
| 78 | N38-3.7 | dentist1 (`<private temporary password>`) | Tell the agent "stop the API for row 78". On the plan click **Versions**; you get a load error. Tell the agent "start it". Click **Activity**, then **Versions** again. | Versions loads (retried). *(Skip = BLOCKED if you'd rather not.)* | |
| 79 | 6.03 | billing1 (`<private temporary password>`), then dentist1 (`<private temporary password>`) | As `billing1` / `<private temporary password>`: Procedures and fees > **L4000** > **Revise**: Fee `1000.00`, reason `Price update`. Save. As `dentist1` / `<private temporary password>`: open Alice's plan; then make **New plan** `Fee check` with L4000 tooth 19. | Alice's plan still shows **$950.00** for the crown; the new plan shows **$1,000.00**. Delete/withdraw "Fee check" plan afterwards. | |
| 80 | 6.04 | dentist1 (`<private temporary password>`) | Alice's plan > the **L3000** item > **Complete** (confirm). | Item **Completed**; Alice's **Billing** shows a charge **$180.00**. | |
| 81 | 6.05 | dentist1 (`<private temporary password>`) | Open the same plan in a second tab; on the completed item press **Complete** again in the old tab (or double-click in step 80). | **No second charge** (billing still one $180.00). | |
| 82 | 6.06 | dentist1 (`<private temporary password>`) | The **L4000** item > **Withdraw**, reason `Patient declined`. | Item shows **Withdrawn**, still listed. | |
| 83 | 6.07 | dentist1 (`<private temporary password>`) | **Prescriptions > New prescription**: medication `Penicillin VK 500 mg`, `1 tablet 4 times daily`, quantity `28`, refills `0`. | **Allergy warning** (Penicillin) must be acknowledged before going on. Acknowledge with reason `Test only`, then **Save draft**. | |
| 84 | 6.08 | — | *Reworded by N42-3 below. Nothing to do.* | — | |
| 85 | N42-3.1 | dentist1 (`<private temporary password>`) | Alice > **Prescriptions**: click **Continue draft Penicillin...** (from row 83). | The composer opens with the draft. | |
| 86 | N42-3.3 | dentist1 (`<private temporary password>`) | **New prescription**: `Ibuprofen 600 mg`, `1 tablet every 6 hours as needed`, qty `20`, refills `0`. **Save draft**. Press **F5**. | Address contains **/drafts/**; the Ibuprofen draft reloads. | |
| 87 | N42-3.4 | dentist1 (`<private temporary password>`) | Type `http://127.0.0.1:5072/patients/` + Alice's id + `/prescription-composer` (copy Alice's address and replace the end). | You land on the **Prescriptions list**. | |
| 88 | N42-3.5 | hygienist1 (`<private temporary password>`) | Copy the Ibuprofen draft address (row 86). Sign in as `hygienist1` / `<private temporary password>`, paste it. | Lands on the **list**, not the draft. | |
| 89 | N42-3.6 | dentist1 (`<private temporary password>`) | Take the draft address and replace Alice's patient id with **Brian Baker's** id. | "**This draft does not belong to this patient.**" | |
| 90 | N42-3.7 | dentist1 (`<private temporary password>`) | Open the Ibuprofen draft > **Finalize** (confirm). | The new finalized record is selected/focused. | |
| 91 | N42-3.8 | dentist1 (`<private temporary password>`) | Width **390**. Tab/Shift+Tab through the list and the Penicillin draft composer. | Nothing focused is hidden; "**I have read the changes**" and the own-words box reachable. | |
| 92 | N42-3.9 | dentist1 (`<private temporary password>`) | On the Ibuprofen record press **Amend**, and at once click **Patients** and open **Brian Baker**. | You stay on Brian; the amendment draft is in **Alice's Drafts**. | |
| 93 | 6.08b | dentist1 (`<private temporary password>`) | Alice: **Print** the Ibuprofen prescription (Print preview, then close). Finalize the Penicillin draft (acknowledge allergy). **Amend** Ibuprofen: quantity `10`, finalize. **Cancel** Penicillin, reason `Allergy`. | Each action listed with **who** and **when**. | |
| 94 | 6.09 | frontdesk1 (`<private temporary password>`) | As `frontdesk1` / `<private temporary password>`: Alice > look for Prescriptions; then paste Alice's Prescriptions address. | No New prescription; **permission denied** by address. | |

### 7. Billing

Sign in as **billing1**. Alice Anderson > **Billing**. Running balance is given after each row.

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 95 | 7.01 | billing1 (`<private temporary password>`) | Open Alice's Billing. | One charge **$180.00** (L3000); balance owed **$180.00**. | |
| 96 | 7.02 | billing1 (`<private temporary password>`) | **Record payment**: Amount `50.00`, Method **Cash**, date today. Save. | Balance **$130.00**. | |
| 97 | 7.03 | billing1 (`<private temporary password>`) | **Record payment** `500.00` Cash. Save. | Either refused (over balance) or kept as **credit** (balance **-$370.00**). Note which. If it was kept, **Reverse** it now, reason `Over-payment test`. Balance back to **$130.00**. | |
| 98 | 7.04 | billing1 (`<private temporary password>`) | The **$50.00** cash payment > **Reverse**, reason `Entered in error`. | The $50 stays visible; a reversing entry is added; balance **$180.00**. | |
| 99 | 7.05 | billing1 (`<private temporary password>`) | **Add adjustment**: `-10.00` (discount/credit), reason `Courtesy discount`. Save. | In the ledger; balance **$170.00**. | |
| 100 | 7.06 | billing1 (`<private temporary password>`) | Try to open any ledger entry to edit or delete it. | No edit or delete offered. | |
| 101 | 7.07 | billing1 (2 tabs) | Open Alice's Billing in 2 tabs. Tab A: payment `5.00` Cash, Save. Tab B: payment `5.00` Cash, Save. | Tab B told the **account changed**. Reload: one $5 payment, balance **$165.00**. | |
| 102 | 7.08 | billing1 (`<private temporary password>`) | **Statement > Generate** for Alice, date range this month. | Statement total **$165.00**, matching the ledger lines. | |
| 103 | 7.09 | dentist1 (`<private temporary password>`), then billing1 (`<private temporary password>`) | As `dentist1` / `<private temporary password>`: Daniel Diaz > Treatment plans > New plan `Daniel exam`, item **L1000 Exam**, Present, **Complete** the item. As `billing1` / `<private temporary password>`: open **Carla Chen > Billing** (and Daniel's). | Daniel's **$75.00** charge shows **Carla Chen** as responsible party. | |
| 104 | 7.10 | billing1 (`<private temporary password>`) | Procedures and fees: **Add** `L6000` `Fluoride varnish` `45.00` Source **Local**. **Revise** L6000 to `50.00` reason `Price update`. **Inactivate** L6000. Then **Inactivate L3000** (used in row 80). | L6000 history shows add, revise, inactivate. L3000 asks for **confirmation** because it's used: choose **Cancel** (keep L3000 active). | |
| 105 | 7.11 | billing1 (`<private temporary password>`) | **Add** `L1000` `Exam copy` `75.00` Local. | **Refused**: code exists. | |
| 106 | 7.12 | frontdesk1 (`<private temporary password>`) | As `frontdesk1` / `<private temporary password>`: try Procedures and fees (menu, then address copied from billing1). | Not in menu; permission denied. | |

### 8. Documents

Sign in as **manager1**. Alice Anderson > **Documents > Import**. Files are in `<private-manual-e2e-folder>\files\`. Storage folder of this session: `<session-folder>\Storage`.

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 107 | 8.01 | manager1 (`<private temporary password>`) | Import `xray-sample.png`, Category **X-ray** (Radiograph), Date `12/22/2026`, Description `Bitewing right`. Save. Open it. | Listed; opens inline. | |
| 108 | 8.02 | manager1 (`<private temporary password>`) | Import `photo-sample.png`, Category **Photo**, date today. | **Duplicate** warning (same bytes as xray-sample.png). Choose **Cancel**: not added. | |
| 109 | 8.03 | manager1 (`<private temporary password>`) | Import `referral-letter.pdf` (Category **Referral**), `lab-report.pdf` (**Lab**), `intraoral-sample.jpg` (**Photo**), each date today. | All three listed with type and size. | |
| 110 | 8.04 | manager1 (`<private temporary password>`) | Import each: `REFUSE-disguised-program.png`, `REFUSE-empty.pdf`, `REFUSE-fake-image.png`, `REFUSE-fake-pdf.pdf`, `REFUSE-page.html`, `REFUSE-program.exe` (Category Other). | **Each refused** with a reason next to the field; none listed. | |
| 111 | 8.05 | manager1 (`<private temporary password>`) | Import `large-5MB.bin`, Category Other. | **Accepted**. | |
| 112 | 8.06 | manager1 (`<private temporary password>`) | `xray-sample.png` > Edit: Category **Photo**, Date `12/21/2026`, Description `Bitewing right - edited`. Save. Open its history. | Saved; history shows the change. | |
| 113 | 8.07 | manager1 (`<private temporary password>`) | `large-5MB.bin` > **Inactivate** (reason `Test`), then **Reactivate**. | History records both; still listed. | |
| 114 | 8.08 | manager1 (`<private temporary password>`) | Filters: Category **Lab**; then also date today; then text `referral`; then clear. Switch to **Thumbnails**. | Filters combine correctly; thumbnails show. | |
| 115 | 8.09 | owner1 (your own password), then manager1 (`<private temporary password>`) | owner1: **Document settings** > Blocked types > add `bin`, Save. manager1: import `large-5MB.bin` again. owner1: remove `bin`. manager1: import it again (accept duplicate if asked: Cancel). Try removing built-in `exe` as owner1. | Blocked, then allowed. **exe** can't be removed (locked). | |
| 116 | 8.10 | owner1 (your own password) | **Document storage > Run check**. | All **Ok**. | |
| 117 | 8.11 | owner1 (your own password) + agent | Tell the agent "row 8.11: stop the API, rename one stored file, start". The agent does it and tells you which document. Then **Run check**, and open that document. Then tell the agent "put it back". Run check again. | Reported **Missing**, never served; after put-back All Ok. | |
| 118 | 8.12 | owner1 (your own password), then manager1 (`<private temporary password>`) | owner1: **Form templates > New**: name `Consent test`, text `I agree to the test procedure.`, Save. manager1: Alice > **Forms** > Consent test > patient signs (type `Alice Anderson`, tick agree) > Save. owner1: edit the template text to `Edited text`. manager1: open Alice's signed form. | Listed in Documents as **Signed form**; it still shows the **original** text. | |

### 9. Follow-ups, work queue, referrals and labs

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 119 | 9.01 | owner1 (your own password) | **Recall settings**: Recall interval `6` months for Cleaning (or default recall). Save. | Saved. | |
| 120 | 9.02 | manager1 (`<private temporary password>`) | Alice > **Follow-ups > Add**: `Call about crown decision`, due **2026-12-24**, owner **Maya Manager**. Save. Open **My follow-ups**. | It's in Maya's My follow-ups. | |
| 121 | 9.03 | manager1 (`<private temporary password>`) | Complete it (note `Patient will call back`). Press F5. | Completed, history kept. | |
| 122 | N39-6.2 | dentist1 (`<private temporary password>`) | Alice's record: switch layout **Grouped**, then **All tabs**; each at full width and 390 px; switch theme **Dark** (your account menu) and repeat; back to Light. | Tinted strip, selected fill and accent line, decorative rule; focus outline different from selection. | |
| 123 | N39-6.3 | dentist1 (`<private temporary password>`) | **Narrator on** (Win+Ctrl+Enter). Brian > Follow-ups > Add `Narrator test`, due today, owner Dana, Save, then Complete. Brian > Prescriptions > New `Amoxicillin 500 mg`, `1 capsule 3 times daily`, qty `21`, Save draft, Finalize. Listen to tab names. Narrator off. | Counts update without reload; tab names read unchanged. | |
| 124 | N39-6.4 | dentist1 (`<private temporary password>`) | Zoë O'Neil > Follow-ups: add 12: `Test 1` ... `Test 12`, due 2026-12-31, owner Dana. Open the record. | The tab count shows **12** on one line. | |
| 125 | N39-6.5 | hygienist1 (`<private temporary password>`), then frontdesk1 (`<private temporary password>`) | Open Alice as each. | Hygienist: **Prescriptions** tab with no count. FrontDesk: **no Prescriptions** tab. | |
| 126 | N39-6.1 | dentist1 (`<private temporary password>`) | Ctrl and + to **200 %** on Zoë's record; look at the sub-tab strip and count pills; Ctrl+0. | Readable; nothing cut off, overlapping or unreachable. | |
| 127 | 9.04 | manager1 (`<private temporary password>`) | **Work queue**: filter Owner **Dr. Dana Dentist**; Status **Open**; Due **before 2027-01-01**; clear. | Shows exactly Zoë's 12 open tasks for Dana with Open + due filter. | |
| 128 | 9.05 | owner1 (your own password) | **Outside parties > Add**: Lab `Springfield Dental Lab`, phone `555-010-0300`. Add Specialist `Dr. Oral Surgeon`, specialty Oral surgery, phone `555-010-0301`. | Both listed. | |
| 129 | 9.06 | manager1 (`<private temporary password>`) | Alice > **Referrals and labs**: New referral to **Dr. Oral Surgeon**, reason `Evaluate tooth 3`; attach `referral-letter.pdf`. New lab case to **Springfield Dental Lab**, `Crown tooth 3`; attach `lab-report.pdf`. | Timeline shows each step with documents. | |
| 130 | 9.07 | manager1 (`<private temporary password>`) | Lab case: move one status at a time (e.g. Sent > Received). Then try to jump straight to the last status from the first (new case `Jump test`). | Normal moves work; the invalid jump is **refused**. | |

### 10. Notifications and messages

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 131 | 10.01 | manager1 (`<private temporary password>`) | Alice > Follow-ups > Add `Due today test`, due **today 2026-12-23**, owner **Maya Manager**. Wait 1 minute, press F5, look at the **bell**. | **One** notification about the due follow-up. | |
| 132 | 10.02 | manager1 (`<private temporary password>`) | Open the bell, **Mark read**. F5. | Stays read. | |
| 133 | 10.03 | manager1 (`<private temporary password>`) | Menu **Messages**: open the list, open one message. | Readable; no more patient detail than manager1 may see. | |
| 134 | 10.04 | owner1 (your own password) | **Notification history**. | Deliveries listed with **no patient content**. | |
| 135 | 10.05 | billing1 (`<private temporary password>`) | As `billing1` / `<private temporary password>`: open Alice's **Clinical notes** address (copy it as dentist1 first). If a **Break-glass / Emergency access** option is offered, use it with reason `Emergency test`. Then as owner1 open **Audit log**. | Needs a reason; the access is in the audit log. If no break-glass is offered for billing1, mark BLOCKED and note it. | |

### 11. Bulk import, patient import/export, merge

Sign in as **owner1**. File: `<private-manual-e2e-folder>\patients.csv` (15 rows: Alice, Brian, Carla, Daniel, Evelyn, Frank, Grace, Henry, Isabel, Jamal, Alice again, Alicia, Karen (bad phone), Liam (bad date), Maria (no address)).

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 136 | 11.01 | owner1 (your own password) | **Data import > New import**: kind **Patients**, file `patients.csv`. Send. | Accepted; batch listed. | |
| 137 | 11.02 | owner1 (your own password) | Confirm the column mapping (each CSV column to the same-named field). **Dry run**. | **Valid:** Evelyn, Frank, Grace, Henry, Isabel, Jamal (6). **Skipped, already registered:** Alice, Brian, Carla, Daniel. **Skipped as repeated:** the second Alice (row 11). **Alicia**: Skipped/Unresolved (already registered in row 16). **Rejected with field messages:** Karen (phone), Liam (date of birth), Maria (address). Write the counts. | |
| 138 | 11.03 | owner1 (your own password) | **Duplicate queue**: for each row in it choose **Same person** if names and DOB match exactly, otherwise **Different person**. | Each decision recorded. | |
| 139 | 11.04 | owner1 (your own password) | **Commit**, option **Commit the valid rows only**, tick the confirmation, then **double-click Commit fast** (this also covers row 143). | Finishes; created count = the dry-run's valid count (6). | |
| 140 | 11.05 | owner1 (your own password) | **Reconcile**; **Download error report**. Open the file. | Reconciled, no problems; report lists the rejected rows by row number and field, **no values**. | |
| 141 | 11.06 | owner1 (your own password) | New import, same `patients.csv`. | Returns the **existing batch**; no new patients. | |
| 142 | 11.07 | owner1 (your own password) | New import `REFUSE-import-empty.csv`; then `REFUSE-import-ragged.csv` (from the `files` folder). | Each refused, naming row and column. | |
| 143 | 11.08 | owner1 (your own password) | Nothing new: record what the fast double-click in row 139 did. | The second click did nothing (no second commit, counts unchanged). | |
| 144 | 11.09 | owner1 (your own password) | **Export patient data**: Alice Anderson. Save the file to your private evidence folder. Open it. | Package downloads; contents match Alice (name, DOB, phone 555-010-0198, allergy). | |
| 145 | 11.10 | owner1 (your own password) | **Import a patient**: that file. | Told **Alice already exists**; nothing duplicated. | |
| 146 | 11.11 | owner1 (your own password) | **Duplicate patients**: pick **Alice Anderson** + **Alicia Anderson** > **Merge**, keep Alice. Read the preview; confirm. Then **Undo merge**. | Preview, confirmation, merged record; undo restores both. | |
| 147 | 11.12 | frontdesk1 (`<private temporary password>`) | As `frontdesk1` / `<private temporary password>`: paste the addresses of Data import, Export patient data, Import a patient, Duplicate patients (copy as owner1 first). | Permission denied for each. | |

### 12. Reports

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 148 | 12.01 | manager1 (`<private temporary password>`) | **Reports**: open each report in the list, date range 2026-12-01 to 2026-12-31. | Each loads; empty ones say so clearly. | |
| 149 | 12.02 | manager1 (`<private temporary password>`) | Payments report and Charges report for 2026-12-23; Appointments for 2026-12-28. | Charges **$255.00** (Alice 180 + Daniel 75); payments net **$5.00** (50 reversed, 500 reversed/refused, 5 kept); adjustments -$10.00; appointments match row 46. | |
| 150 | 12.03 | manager1 (`<private temporary password>`) | Date range 2025-01-01 to 2025-01-31. | Zero, not an error. | |
| 151 | 12.04 | assistant1 (`<private temporary password>`) | As `assistant1` / `<private temporary password>`: paste the Reports address. | Permission denied. | |

### 13. Audit, backup and recovery

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 152 | 13.01 | owner1 (your own password) | **Audit log**: find your own sign-in today, Alice's registration (row 14), the xray import (row 107). | Each with who and when; **no patient names or file names** in the text. | |
| 153 | 13.02 | owner1 (your own password) | Filter by user **frontdesk1**; then by today's date; next page / previous page. | Filters and paging work. | |
| 154 | 13.03 | owner1 (your own password) | **Backup and recovery**: read the status. | Last backup shown, or a plain "no backup yet". | |
| 155 | 13.04 | owner1 (your own password) | If **Take backup now** is offered: click it. | Completes; shown in the status. | |
| 156 | 13.05 | owner1 (your own password) + agent | **System status**: read it. Open Patients > Register patient, type First `Offline`, Last `Test`. Tell the agent "row 13.05: stop the API". Wait 30 s. Tell the agent "start it". | Healthy first; then a **Disconnected** banner; your typed text stays; reconnects after start. Cancel the form. | |
| 157 | 13.06 | owner1 (your own password) + agent | Only if you asked for the checkpoint after section 3. Tell the agent "restore the checkpoint". Then sign in as owner1. | Data as after section 3 (no clinical notes, no billing). Note whether the documents from section 8 are still in the Storage folder. If no checkpoint was taken: **BLOCKED**. | |

### 14. Cross-cutting checks

No separate rows: A-5 (row 162) covers them. Keep an eye out the whole time.

### 15. Accessibility and keyboard

| # | Id | Sign in as | Do exactly this | Expect | Result |
|---|---|---|---|---|---|
| 158 | A-1 | dentist1 (`<private temporary password>`) | Without the mouse, on Dashboard, Patients, Alice's record, Calendar, Billing (billing1), Register patient: Tab and Shift+Tab through each. | Every button and field reachable; focus always visible. | |
| 159 | A-2 | dentist1 (`<private temporary password>`) | Narrator on. Alice's record tabs; Safety tabs; plan tabs; prescription composer. Narrator off. | Names, selected state and counts read; nothing important silent. | |
| 160 | A-3 | frontdesk1 (`<private temporary password>`) | 200 % zoom on the Dashboard (rows 28 and 126 already covered the rest). | Readable and usable. | |
| 161 | A-4 | frontdesk1 (`<private temporary password>`), billing1 (`<private temporary password>`) | Width 390: Register patient (type First name `Alice`, Middle name *(empty)*, Last name `Anderson`, Date of birth `03/14/1985`, Sex **Female**, Phone `555-010-0101`, Email `alice.anderson@example.test`, Address `101 Maple Street`, Address line 2 *(empty)*, City `Springfield`, State `IL`, Postal code `62701`, Country **United States**; don't save), Calendar 2026-12-28, Alice's Billing (billing1). | Nothing unusable. | |
| 162 | A-5 | all | Throughout the day. | No stack trace, SQL error, patient name in an address, raw error code, or screen slower than 3 seconds. Record any as S1/S2 with the screen. | |
