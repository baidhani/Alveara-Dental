# ALV-N034 R01: demo evidence

**Demo:** real-backend walkthrough W-3, 2026-12-10, 10/10, exit 0.
- **Setup:** ChainHost under Test on a fresh `AlveraWalk_*` database (`-DatabaseState Fresh`), dropped after the run.
- **Scope:** a fresh practice through Finish:
  - first-run setup and restart;
  - the Deployment Administrator enrols MFA and adds the Practice Owner;
  - the owner's first sign-in and password change open the wizard;
  - steps 1 to 6, each with lost answers, conflicts and stale saves;
  - review, Finish, card gone.

Screenshots (`docs/design/evidence/ALV-N034/walkthrough/W-3_screens/`, all checked):

| Image | Shows |
|---|---|
| `W0-01-deployment-notice.png` | Deployment Administrator dashboard with the new notice wording |
| `W0-02-wizard-opened.png` | the owner lands on step 1 after the password change |
| `W1-step1-confirmed.png` | practice information and the location saved after lost answers |
| `W2-practice-conflict.png` | "This practice information was changed elsewhere. Nothing was overwritten." with both values |
| `W4-staff-confirmed.png` | staff save confirmed by the reload (warning to reissue the password) |
| `W6-provider-conflict.png` | provider conflict: saved HYG, yours GEN |
| `W8-availability-conflict.png` | availability conflict (message partly covered by notifications) |
| `W9-review.png` | review step with counts, names and links back |
| `W9-finished.png` | loading screen only; proves nothing by itself |
| `W4b-password-reissued.png` | **excluded from the package** (see `PACKAGE_EXCLUSIONS.md`) |

No manual owner walkthrough has been done for this package.
