# ALV-N030-C02 R02: demo evidence

- **S48/S52 screenshots** are in `R02-evidence/s52/` (and `artifacts/s52/` in the package). They come from run 4. Its throwaway database has since been dropped.
  - `01-mfa-page-before.png`: the forced `/enroll-mfa` page, before enrolment starts. It shows:
    - the required notice;
    - the R17 "How it works" guidance;
    - **Set up an authenticator app** and **Sign out**.

    The capture now waits for the button and the heading. This answers the R01 correction, where the R01 copy showed "Loading…".
  - `02-mfa-confirmed.png`: the page after confirmation, with "MFA is now active on your account.", **Continue**, and no notice.
  - `03-signed-in-with-code.png`: the dashboard after a fresh sign-in with a code.

  None of them shows the QR, the key or a recovery code: each was taken before enrolment started or after it was confirmed.
- **No owner walkthrough is part of Stage 2.** Brief 19.6 asks for automated proof only, and the real-phone walkthrough was the Stage 1 control (R01).
