# ALV-N031 R02: demo evidence (correction)

The walkthrough is not rerun for R02; the demo of record stays run **r4, 5/5** (`.alveara/handoffs/ALV-N031/R01-evidence/DEMO_EVIDENCE.md`).

**Correction (review R01):** the package holds **eight** screenshots, not six:

| Run | Screenshot | Role |
|---|---|---|
| r4 | `check1-a-stale-confirm-refused.png`, `check1-b-confirmed-version-2.png`, `check2-banner-and-open-reminder.png`, `check3-confirmed-not-important.png`, `check4-a-calendar-edited.png`, `check4-b-summary-full-range.png` | result of record |
| r3 | `check1-a-stale-confirm-refused.png`, `check1-b-confirmed-version-2.png` | **historical evidence** from the run whose CHECK 1 pass is not counted (its helper read only read notices); kept, not relied on |

All eight were opened and checked: application screens only, no password, temporary password or token. r4's `check4-a` shows Confirm enabled after the edit; that is the behaviour review R01 item 2 changed (now covered by vitest).
