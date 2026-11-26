# ALV-N030-C02 R02: next-story impact

- **ALV-N027:** this story comes next, after C02 approval. Any new walkthrough or flow that creates or recovers a Deployment Administrator must complete enrolment first, with `e2e/support/mfaEnrolment.ts`.
- **ALV-N028:**
  - the ledger gains rows C02-5 to C02-7 for the Stage 2 server, client and walkthrough checks after C02;
  - rows C02-1 to C02-4 and C01-7 are still owed;
  - the consolidated real-backend run must include S48/S52, S14 (Fresh and SetUp) and owner transfer/recovery, which now enrol.
- **ALV-N013 (installer):** after first-run setup or console recovery, the installed product forces the Deployment Administrator to enrol MFA. The installer runbook and its operator documentation must say that a phone with an authenticator app is needed at that point. The `AddMustEnrollMfa` migration is part of the upgrade path.
- **Operator documentation:** recovery (C01) now always ends with a required MFA enrolment, because it sets the flag again.
