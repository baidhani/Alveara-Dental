# ALV-N028 preflight G5: U-001 and U-007 wording (OD-6)

Session CC-20261123-q4vn, 2026-12-12.

| Finding | Change |
|---|---|
| U-001 | Periodontal "Charts on record" link form: the field label "Link to" is now "Link this chart to", matching the form's accessible name "Link this chart". Options unchanged. The diagnosis link form's own "Link to" field is a different form and is not changed. |
| U-007 | Condition types catalogue: button "Retire" is now "Deactivate"; the chip "Retired" is now "Inactive"; the dialog title, reason prompt, submit button and status line say "Deactivate"/"deactivated"; the summary count says "inactive"; the help text says "deactivated instead"; history lines show "Deactivated". The server's reason-required message is now "Say why this condition is being deactivated." Reactivate is unchanged. The stored event name (`Retired`), the audit event (`ConditionTypeRetired`) and the API route are unchanged, so no data or contract changes. Other catalogues already say Deactivate/Inactive, so the wording is now consistent. |

## Verification

- vitest `OdontogramLongitudinal`, `PerioCompare`, `PerioDialogs`: 56/56. `tsc -p tsconfig.app.json --noEmit`: clean.
- Real-backend walkthroughs: perio-sessions 13/13 (1.4 min); a3-display 3/3 (0.6 min); odontogram-longitudinal 11/11 (1.0 min).
- Backend `ConditionTypeServiceTests` + `OdontogramCatalogueApiTests`: 64/64.
- Test updates are word changes only. The "no manage buttons" checks now look for "Deactivate", so they still test something.

## Regression obligations

The vitest files and the three walkthroughs above; `ConditionTypeServiceTests`, `OdontogramCatalogueApiTests`.
