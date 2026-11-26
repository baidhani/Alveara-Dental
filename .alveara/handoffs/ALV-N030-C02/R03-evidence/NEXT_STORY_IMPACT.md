# ALV-N030-C02 R03: next-story impact

- **The R02 impact is unchanged:** `.alveara/handoffs/ALV-N030-C02/R02-evidence/NEXT_STORY_IMPACT.md`.
- **ALV-N028:**
  - row C02-5 also covers the shared `GateRefusalAudit` and the password gate's new concurrent test in the full backend run;
  - no new ledger row is needed, because both gates already sit under C02-5 and the password gate's existing rows.
- **Any future gate** that keeps a once-per-session refusal audit should call `GateRefusalAudit`, not copy a check-then-insert.
- **Operations:** the gate's audit step takes a short application lock for each refused request. A refused request may wait up to 5 s if the database is contended, and is refused either way.
