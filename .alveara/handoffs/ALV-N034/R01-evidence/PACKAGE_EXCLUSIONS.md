# ALV-N034 R01: package exclusions

Two committed screenshots are **excluded from the review ZIP** by owner instruction (2026-12-10). Each shows the "Temporary password reissued" dialog with a reissued temporary password for a disposable walkthrough account (`lost-<timestamp>`), on an `AlveraWalk_*` database that the runner dropped after the run.

| Excluded path (in commit `35e0d0b`) | SHA-256 | Run |
|---|---|---|
| `docs/design/evidence/ALV-N034/walkthrough/W-2_screens/W4b-password-reissued.png` | `f5ce72a200c421b3a64c3471ec1ffc3016fc62327c87513b054132114eea970d` | W-2 (failed run) |
| `docs/design/evidence/ALV-N034/walkthrough/W-3_screens/W4b-password-reissued.png` | `1acb154fc189c9c3c7ed22675d9b9533ae7adf0df6926619cb6aa0ffa4a8d35c` | W-3 (final run) |

- **What replaces them:** W-3 test W4's assertions (the dialog is visible and the password field is non-empty) and its passing line in `walkthrough/W-3_output.txt` (line 49). See `ACCEPTANCE_EVIDENCE.md` AC-7.
- **Still in local history:** both files remain in commit `35e0d0b` on local `main`. **The push is on hold (owner)** while they are in the local commit history. Removing them from history is a separate owner decision.
- **Remaining images checked before packaging:** all 17 other walkthrough images were opened and checked: W-1 (3), W-2 (5), W-3 (9). None shows a password, token or code. They show disposable test usernames and practice names only. `W-3_screens/W9-finished.png` shows only a loading screen ("Checking your session...") and proves nothing by itself.
