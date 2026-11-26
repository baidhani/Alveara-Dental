# ALV-N030-C02 Briefing R15 — Independent Review

**Decision:** CHANGES_REQUIRED

**Reviewed package:** `Alveara_Briefing_ALV-N030-C02_b3850b8_ADDENDUM-R15.zip`  
**Package SHA-256:** `1E647185C80CA56F5459915BBD42A9CAD206745CB511AFF326B796CAE9C15C58`  
**Brief commit:** `b3850b86059a5efe6a66754707f852e432088c45`  
**Scope reviewed:** proposed Stage 1 first-screen MFA guidance, section 19.3 item 6 and S54

## Integrity and scan result

- All 21 files listed by `MANIFEST.json` are present and match their SHA-256 values.
- The one secret-scan match is an inert, synthetic Base32 fixture in `MfaSettingsPage.test.tsx`, included as source context. It is not a credential or product secret and is accepted as a documented false positive.

## What is accepted

- Adding concise guidance before enrollment starts is appropriate and directly addresses the owner's walkthrough finding.
- The help is static client markup only: no server change, new request, storage, package, link, logo or endorsement.
- The explanation of MFA and the three numbered setup steps are clear and do not alter the enrollment, replacement or confirmation flows.
- S54 appropriately proves the idle-state guidance, transition to the QR screen and absence of links.
- Because the UI will change after the successful walkthrough on `d7b8170`, the required real-authenticator walkthrough must be repeated on the final implementation commit before the single immutable Stage 1 handoff is built. R15 states this correctly.
- R14's dependency boundary remains unchanged and approved. Stage 2 remains unauthorized.

## Required correction

### CR-1 — list only genuinely free authenticator apps

Section 19.3 item 6 describes Microsoft Authenticator, Google Authenticator, Authy and 1Password collectively as “free authenticator apps.” That is inaccurate for 1Password: its individual product is subscription-based after a limited trial.

The owner requires the screen to recommend **only free options**. Therefore:

- remove 1Password from the list;
- retain only applications that are verified, at implementation/review time, to be free to download and use for ordinary standards-compatible TOTP codes;
- do not list any product that requires a purchase, subscription or paid account after a trial;
- keep the names as plain text with no links, logos or endorsement; and
- use clear wording such as: **“Free authenticator apps that work with DentalKeep include Microsoft Authenticator, Google Authenticator and Authy.”**

If any named application's no-cost TOTP availability cannot be verified at implementation time, omit that application rather than weakening the free-only requirement. This is a presentation list, not an exclusive compatibility allowlist: another standards-compatible authenticator may still work even if it is not named.

Update S54's expected wording if necessary. No product architecture, server behavior, dependency, request, state or security rule changes.

## Authorization state

The already approved R14 Stage 1 implementation remains valid, but the proposed first-screen guidance must not be implemented until this wording correction is approved. No Stage 1 handoff should be built until the guidance is implemented, S54 passes, and the owner repeats the targeted real-authenticator walkthrough on the final commit.

Stage 2 remains unauthorized.

## R16 route

Submit a records-only R16 package removing 1Password, freezing the free-only wording and list, updating the review request, and correcting S54 so it proves the final free-app names and the absence of paid/trial-only examples. No new owner decision is required.
