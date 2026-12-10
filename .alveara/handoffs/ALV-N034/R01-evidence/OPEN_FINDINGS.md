# ALV-N034 R01: open findings

| Id | Status | Summary | Where |
|---|---|---|---|
| U-108 | UNASSIGNED (open) | `POST /api/config/staff-members` replays by Idempotency-Key alone, without comparing the body. Manual configuration derives the key from the username, so a second submission with the same username and different details is answered `already_created` and shown as "already added", not as a conflict. The wizard no longer depends on this (per-submission key, W-3 W5). | `docs/stabilization/UNASSIGNED_FINDINGS.md` |
| U-105, U-106, U-107 | OPEN (ALV-N028 preflight) | unchanged by this story | ledger |

Disclosed limitations (not findings): the conflict-message wording (system field names, "change the name" where no name applies, text choices), the staff confirmation showing two notices, and the `W9-finished.png` loading-only image.
