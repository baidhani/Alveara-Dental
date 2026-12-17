# ALV-N028 preflight G4: client guards (U-110, U-113, U-080, ledger N32-5)

Session CC-20261123-q4vn, 2026-12-11, base `9451e87`, Node v24.19.0, vitest 5.0.2. Every run took under 10 minutes.

## Before
`G4_before_guards.log` (07d29169): `dateFormatGuard` 3 problems (PracticeCalendarPanel, ReplaceStep, ReplacementLink); `formPresentationGuard` 5 unclassified forms (ReplaceStep, PracticeCalendarPanel, ReminderSettingsPanel, ThemeScheduleFields, MfaRecoveryVerifyPage) and the undeclared consumer ReplaceStep of PlacementFields.

## Changes
- **U-113 date part (class P, product):** `useDateFormat()` called in `PracticeCalendarPanel.tsx`, `calendar/ReplaceStep.tsx` and `calendar/ReplacementLink.tsx`, so their dates re-render when the practice date format changes (the pattern of `BackupAlertBanner`). Tests: `PracticeCalendarPanel.dateFormat.test.tsx` (new), two new tests in `ReplaceStep.test.tsx` (summary and replacement link). **Negative control** (`G4_negative_control_dateformat.log`, 6b11b9bf): with the three product changes set aside (git stash, then restored) the 3 new tests fail.
- **U-080 (class T, guard):** a FIELD_PIECE chain now ends at a consumer only where that consumer renders the piece *inside* one of its SidePanel, ModalDialog or ConfirmDialog elements (self-closing surfaces open nothing; every use must be inside). An approved inline use is recorded per consumer as `inlineUses: [{ consumer, row }]` and validated (declared consumer, existing inventory row). Self-tests added: inside passes; beside an unrelated surface, after a self-closing surface, and one use inside plus one outside all fail; an inline use passes only with a valid row and a declared consumer. **Real-tree negative control** (`G4_negative_control_U080_real_tree.log`, 6d318048): with the two `inlineUses` entries removed, the hardened guard reports both inline renders (MessagesPage -> ComposeMessage, SignInScreenTab -> ThemeScheduleFields); the allowlist was restored byte for byte.
- **U-110 and U-113 form part (class T/D, classification on the merits):**

| File | Disposition | Row | Reason |
|---|---|---|---|
| `MfaRecoveryVerifyPage.tsx` (ALV-N033) | PAGE | new 7b | the gated recovery-code screen is an own page, like rows 2 and 7 |
| `calendar/ReplaceStep.tsx` (ALV-N036) | FIELD_PIECE, consumer `AppointmentPanel.tsx` | 25 | a step of the appointment drawer, exactly like `RescheduleStep` (row 25) |
| `calendar/PlacementFields.tsx` | consumer `ReplaceStep.tsx` declared | 24, 25 | the step reuses the placement fields |
| `ReminderSettingsPanel.tsx` (ALV-N031) | INL | new 47d | practice settings inline on their tab, like rows 47, 47b, 47c |
| `PracticeCalendarPanel.tsx` (ALV-N031) | INL | new 47e | the same tab's opening days and closures, its own saves |
| `ThemeScheduleFields.tsx` (ALV-N029) | FIELD_PIECE, consumer `SignInScreenTab.tsx`, inline use row 54 | 54 | the scheduled-theme fields sit in the inline sign-in settings, not in that tab's side panel |
| `notifications/ComposeMessage.tsx` | inline use by `MessagesPage.tsx`, row 42 | 41, 42 | the reply stays inline under the thread (owner decision recorded in row 42 and in the existing entry's note); found by the hardened guard |

  Inventory rows 7b, 47d and 47e added to `docs/design/ALV-N027_FORM_INVENTORY.md`.

## After
| Run | Expected | Actual | Result | Log |
|---|---|---|---|---|
| Both guards alone (ledger N32-5) | 0 failures | about 5 s | **19/19** | `G4_after_guards_N32-5.log` (e1ba3e7c) |
| Affected tests: LateNoShow, Notifications, ReplaceStep, PracticeCalendarPanel.dateFormat, MfaRecoveryVerifyPage, ComposeMessage + both guards | pass | under 1 min | **67/67 in 8 files** | `G4_affected_tests.log` (78bf9fb8) |
| `tsc -p tsconfig.app.json --noEmit` | clean | under 1 min | **exit 0** | `G4_tsc.log` (empty) |
