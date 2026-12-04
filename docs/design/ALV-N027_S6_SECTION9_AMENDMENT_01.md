# ALV-N027 brief, section 9: Amendment 01 (slice 6 Part E, N27-S6-06 and N27-S6-07)

- **Session:** CC-20261123-q4vn
- **Status:** APPROVED by the owner (review 2026-12-03) with two edits, applied below:
  - section 4 resolved to "yes" (the server uses the same sentence);
  - the client message applies to a numeric negative amount, not to any text starting with "-".
- **Why:** BR-8 says that when a row's raw text describes something other than the brief, the slice stops and the brief is amended. Part E verify-first (2026-12-03) compared section 9 of `ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` with the raw v6 log (`C:\.alvera-data\Manual-E2E\reviewer-package-v6\manual-e2e-findings.md`, lines 133-140):
  - two rows described something else (O-E8c, O-E9a);
  - one ruling was wider than its observation (O-E7a).
- **Rulings:** made by the owner, 2026-12-03.

## 1. Raw text versus the original brief

| Row | Raw v6 line | What the raw text says | Original brief ruling | Result |
|---|---|---|---|---|
| O-E7a | 133 | Three names for the practice: sidebar "Alveara Dental", Practice tab "Baghdad Test Dental", location "Mansor White Dental". "Probably just the test data, worth a glance at where each name is shown." | Every surface reads the one practice name from `PracticeSettings.Name` | Same observation; the ruling was too wide (it would replace a location's own name and the product brand) |
| O-E8a | 134 | The Code help text "A practice code must not look like a CDT code (D followed by four digits)" stays visible when CDT code is selected | The help text is shown only while its condition applies | Matches |
| O-E8b | 134 | The session-expiry notice appeared again at the 30-minute deadline | Same as Q-5bu; out of scope | Matches |
| O-E8c | 136 (b) | A fee of -5 is refused with "Enter an amount in dollars with at most two decimals, such as 95 or 95.50.", which does not say the minus sign is the problem | "CDT code" wording made consistent (that was F-028, fixed in Part C) | **Differs** |
| O-E9a | 139 | The page title "Patient registration requirements" does not match the menu label "Patient Registration Settings" | The required fields are marked and listed at the top of Register patient | **Differs** |
| O-E10a | 140 | The fee-history time against the PC clock; the log itself closes it ("Times match ... O-E10a CLOSED, no finding") | Accepted as designed; a verification note | Matches |

## 2. Amended rulings (replacing the O-E7a, O-E8c and O-E9a rows of section 9)

| Row | Amended ruling | Proof |
|---|---|---|
| O-E7a (names on screen) | **Verification, with a correction only where needed.** Check the source and meaning of each displayed name. A label meant to identify the practice reads `PracticeSettings.Name`. The product brand ("DentalKeep") and a location's own name keep their distinct meanings. Fix only a label that presents one of them as the practice. A test pins the distinctions. | C + U, plus a verification note |
| O-E8c (negative fee) | **Correction:** a numeric negative amount (for example "-5", "-0.50", "$-5") is refused with "The fee cannot be negative. Enter 0 for no charge.", on the screen and on the server. Every other invalid amount, including non-numeric text starting with "-" such as "-abc", keeps its existing validation and message. | C + U |
| O-E9a (menu label) | **Correction:** the menu label becomes "Patient registration requirements", matching the page title. The required-field behaviour on Register patient is already present (raw log, Part G section 2: fields marked `*`, "<Field> is required.") and is not rebuilt for this row. | C |

The O-E8a, O-E10a and O-E8b rows are unchanged.

## 3. O-E7a: what verify-first found (read-only)

| Surface | Text | Source | Meaning | Correct? |
|---|---|---|---|---|
| Sidebar brand | "DentalKeep / Application" | Fixed text in `AppShell.tsx` | the product brand | Yes. It was "Alveara Dental" in v6 and was renamed by ALV-N020. |
| Sidebar brand mark | "AD" | Fixed text in `AppShell.tsx` | the product's initials | Note below |
| Practice tab | "Practice name" field | `PracticeSettings.Name` (`GET/PUT` practice) | the practice | Yes |
| Scheduling preview | "Active location: {name} - times in {zone}" | `snapshot.activeLocationName` (the location's own name) | a location | Yes. Labelled as a location, not as the practice. |
| Billing documents (statements, receipts) | the practice header | `db.PracticeSettings` (`BillingService.Documents.cs:94`) | the practice | Yes |
| Prescriptions | the practice header | `db.PracticeSettings` (`PrescriptionIssues.cs:96`) | the practice | Yes |
| Treatment plan copy | the practice header | `PracticeSettings` through `PlanCopyEnvelope` (`TreatmentPlanCopyIssues.cs:74`) | the practice | Yes |

- **Result:** no label was found that presents the brand or a location as the practice. Part E therefore expects no product change for O-E7a, only a pin test and a verification note. If the full check during Part E finds such a label, it is fixed and named in the evidence.
- **Note, outside O-E7a:** the sidebar brand mark still reads "AD" (Alveara Dental) next to the product name "DentalKeep". It is the brand, not the practice, so it does not misidentify the practice, and this ruling does not touch it. Logged as U-091, unassigned and outside Part E (owner, 2026-12-03).

## 4. O-E8c: where the message lives (resolved)

- **Client:** `parseFee` (`procedureText.ts`) used to reject "-5" through its digits-only pattern, which gave the generic message.
  - The correction adds one check before the pattern. After trimming, `$` and commas are removed. Text that is a minus sign followed by a valid amount (`^-\d+(\.\d{1,2})?$`) gets the new message.
  - "-abc" and any other non-numeric text keep the generic format message.
  - Every other branch is unchanged: empty, the pattern, and over $1,000,000.
- **Server, resolved yes (owner, 2026-12-03):** `ProcedureRules.cs:81` changes from "A fee cannot be negative." to "The fee cannot be negative. Enter 0 for no charge.". Its tests pin the new text.

## 5. Scope guard

No migration, no endpoint, no permission and no API shape change. Wording and one conditional hint only, plus tests and evidence. Part E stays within N27-S6-06 and N27-S6-07.
