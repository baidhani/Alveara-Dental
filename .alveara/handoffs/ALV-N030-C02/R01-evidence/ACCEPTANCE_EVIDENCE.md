# ALV-N030-C02 R01: acceptance evidence (brief 19.4, 19.4a)

| # | Proof | Where | Result on `23435be` |
|---|---|---|---|
| S41 | The link's format and percent-encoding (space, `:`, `@`, `&`, `#`, `+`, non-ASCII letters); an empty or null value is refused | `MfaProvisioningTests` | pass (run 4) |
| S42a | The QRCoder matrix, painted and decoded with ZXing.Net, equals the link | `MfaProvisioningTests` | pass (run 4) |
| S42b | `BuildQrSvg` output, read by `QrSvgTestReader` and decoded, equals the link; the module grid equals the S42a matrix; an unexpected element or path command is rejected | `MfaProvisioningTests`, `QrSvgTestReader` | pass (run 4) |
| S43 | The API-returned `qrSvg`, decoded, equals `otpauthUri`; its secret confirms enrolment; sign-in then asks for a code | `MfaEnrollmentQrApiTests` | pass (run 4) |
| S44 | The SVG is inert (no script, `href`, `url(` or `foreignObject`); the response is `no-store` | both classes | pass (run 4) |
| S45 | Captured logs and audit rows contain neither the secret nor the link | `MfaEnrollmentQrApiTests` | pass (run 4) |
| S46 | Replacing a factor still needs the current password; the old factor works until confirmation | `MfaEnrollmentQrApiTests` | pass (run 4) |
| S47 | The QR image and its alt text; the corrected wording; the key in fours; Copy success and failure messages; the copied value has no spaces; nothing secret is written to browser storage | `MfaSettingsPage.test.tsx` | pass (run 1) |
| S48 | Real browser against the real server: the QR is shown, a code from the page's key confirms enrolment, sign-in works with a code | `e2e/mfa-qr-enrolment-real-backend.spec.ts` | pass (run 5) |
| S53 | Vulnerability scans clean; the restore graph equals the 19.1a four packages; licences; publish output; no System.Drawing usage | `s53/` | pass, with disclosure 1 (runtime copies) |
| S54 | First screen: the heading, the MFA sentence, the exact R17 free-apps sentence and the three ordered steps; no 1Password, Authy, trial or subscription; no links; the button is present; the guidance is gone once enrolment starts | `MfaSettingsPage.test.tsx` | pass (run 1) |
| Walkthrough | The first screen, a real-phone scan, confirm, then sign in with a code | the owner, with Microsoft Authenticator, 2026-11-26 | pass (all four) |
| Static checks | A build with no new warnings in the touched files; `tsc -p tsconfig.app.json`; oxlint of the touched files | runs 2 to 4 | pass |
