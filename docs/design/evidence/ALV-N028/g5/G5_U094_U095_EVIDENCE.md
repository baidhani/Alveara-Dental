# G5 evidence: U-094 and U-095 (server-built ISO dates on screen)

- Date: 2026-12-12. Session CC-20261123-q4vn. Owner assignment: OD-6 ("server dates as structured fields, never parsed prose").
- **Approach:** each date is added to the API as its own additive, optional field. The screen builds the sentence and formats that field with `formatDateOnly`, which uses the practice date format. The existing server text is unchanged and is shown only when the field is missing, for example from an older server. Nothing parses server text.

| Site | New field | Screen |
|---|---|---|
| U-094 billing timeline, charge source "Completed procedure performed {date}" | `TimelineEvent.SourcePerformedOn` (DateOnly, practice-local; null when `Source` is null) | `BillingTimelineAging.tsx` |
| U-095 clearance "Supporting document: {file} ({date})" | `ClearanceView.DocumentFileName`, `DocumentDate` (`DocumentName` kept; built from the same values by `ClearanceService.DocumentName`) | `ClearanceCard.tsx` |
| U-095 diagnosis link "Periodontal chart of {date}" | `DiagnosisLinkView.ChartDate` (DateOnly, practice-local; null for other link types) | `DiagnosisChips.tsx` |

## Tests

| Run | Result |
|---|---|
| Backend `BillingTimelineAgingTests` (practice day, not UTC day, as `SourcePerformedOn`; null without a source), `ClearanceServiceTests` (file name and date fields), `DiagnosisStructureServiceTests` (practice-day `ChartDate`; null for a finding link) | 49/49 |
| Backend `BillingChargeSourceApiTests`, `SafetyApiTests`, `CompletionApiTests` (responses that carry these views) | 96/96 (8.0 min) |
| vitest: new `serverDateFields.test.tsx` (DMY, default MDY, fallback to server text, finding link unchanged); `BillingStatementsPanel` (MDY and new DMY test); `Safety.test` (clearance in practice format); `DiagnosisStructure*` | 196/196 (12 files); tsc clean |
| Client NC: the three screens reverted to showing the server text | red 5 tests across all three sites, restored |
| Walkthroughs safety (expectation updated to "ann-letter.png (10/01/2026)") and billing-statements | 11/11, 9/9 |

- Test fakes (`fakeSafetyStore`, `fakeDiagnosisStore`, `fakeClinicalServer`) now send the new fields, as the real server does.
- **Seen, not changed:** the timeline's no-show fee summary also carries a server-formatted date ("appointment 14 Jan 2030 09:00"). It is an unambiguous written-month form rather than ISO, and it was not named in U-094. It was left as is and is now tracked as **U-119** (owner order 2026-12-12).
- Regression obligations: `BillingTimelineAgingTests`, `ClearanceServiceTests`, `DiagnosisStructureServiceTests`, `SafetyApiTests`, `BillingChargeSourceApiTests`; vitest `serverDateFields`, `BillingStatementsPanel`, `Safety`; walkthroughs safety and billing-statements.
