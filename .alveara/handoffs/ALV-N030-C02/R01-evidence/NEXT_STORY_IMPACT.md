# ALV-N030-C02 R01: next-story impact

- **Stage 2 of this story (after approval):** `MustEnrollMfa` for newly created or recovered Deployment Administrators, and the five-action allowlist (19.5, 19.6). Stage 2 builds on this enrolment screen; a gated Deployment Administrator will land on the new first-screen guidance.
- **ALV-N027:** the order is unchanged; it follows once C02 completes.
- **ALV-N028:** the ledger gains rows C02-1 to C02-4: the full backend, client, browser and publish/package checks after C02. C01-7 is still owed at Step 0.
- **ALV-N013:** the installer now publishes `QRCoder.dll`, `System.Drawing.Common.dll`, `Microsoft.Win32.SystemEvents.dll` and the `runtimes/` copies. Its file inventory or signing list must include them.
- **Client:** `mfa-qr-enrolment-real-backend.spec.ts` is on the mocked configuration's ignore list. Any future consolidated real-backend run should include it.
