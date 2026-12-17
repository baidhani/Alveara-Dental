# ALV-N031 R02: acceptance evidence

Implementation of R02 on `d9bc3f4`. AC-1..AC-5 and AC-7: unchanged from `.alveara/handoffs/ALV-N031/R01-evidence/ACCEPTANCE_EVIDENCE.md`, accepted by review R01. AC-7's screen evidence gains the R02 Confirm-button test (confirmation kept and Confirm disabled after a later edit).

| AC | Proposed | Evidence |
|---|---|---|
| **6.** Switching off stops new reminders and keeps the saved days; notifications contain no PHI | **passed** | `T15_...` (off sends nothing, N and M kept); settings test; **`T19_...`** (synthetic patient "Zephyrine Quixbottle": 2 reminders + 2 summaries written; `RelatedPatientId` null on every confirmation notification; no notification string field and no reminder-related audit entry contains either name part; control caught); `ConfirmationReminderSchemaTests` (a reminder with a patient link refused) |
