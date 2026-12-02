# ALV-N027 slice 4, Part 2 (N27-S4-02, F-193 residue): Billing settings page - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-01
- **Base:** 310e191 (Part 1 at ca1f459; U-081 repair 1d49a74; timeline wording and U-082 record 310e191)
- **Approvals:** owner Go 2026-12-01. The page is `/admin/billing-settings` under ManageBilling. Payment methods leave the patient Billing area. The Practice setup menu and the permission fixtures were updated deliberately. The payment-method API permissions and behaviour are unchanged.

## 1. What changed

- **New page** `BillingSettingsPage.tsx`, titled "Billing settings":
  - It loads every payment method (`includeInactive=true`), has a status line, and shows an error state on a failed load (never an empty list).
  - The methods panel is the existing `PaymentMethodsSettings` component, unchanged.
- **Route** `/admin/billing-settings` in `App.tsx`, wrapped in `RequirePermission permission="ManageBilling"`.
- **Menu:** new entry "Billing settings" in Practice setup (`moduleRegistry.ts`, id `billing-settings`, after "Procedures & fees"), with `requiredPermission: "ManageBilling"`.
- **Patient Billing tab:** `PaymentMethodsSettings` is no longer rendered on the Account sub-tab. The shell still reads the methods (ViewBilling), because the payment, refund and correction forms offer them.
- **Server:** unchanged. Reading the methods still needs ViewBilling; adding and stopping one still needs ManageBilling.
- **Form inventory row 66** ("Add a payment method") now lives on Billing settings, not on a patient's Billing tab. The inventory is an A4 closure artefact and is not edited (owner, U-082 decision). The component and its side panel are unchanged, so the guard classification is unchanged: the file renders its own surface.

## 2. Deliberate fixture and expectation changes

| File | Change |
|---|---|
| `src/test/defaultMenuPermissions.json` | `ManageBilling` added to the watched permissions and to Admin, Billing and OfficeManager: the roles that hold it in `PermissionMatrix.cs` (Admin holds every permission). |
| `AppShell.menuGroups.test.tsx` | Frozen menu: "Billing settings" after "Procedures & fees" in Practice setup. |
| `AppShell.menuPerRole.test.tsx` | Admin, Billing and OfficeManager get "Billing settings". Dentist and FrontDesk (ViewBilling without ManageBilling) are unchanged, without it. |

## 3. Tests moved or adapted (no assertion removed or loosened)

**Moved** from `BillingLedgerPanel.test.tsx` to `BillingSettingsPage.test.tsx` with their assertions unchanged (they render the page instead of the patient panel):
- "lists the methods with built-ins always in use, adds a named method…, and stops using one without deleting it"
- "shows why a method could not be added and keeps what was typed"
- "says a payment method already existed when adding it again (F-120)"

**Adapted** in `BillingLedgerPanel.test.tsx`: the accessibility test no longer opens the method settings, which aren't on the tab. The page has its own accessibility test.

**Added:**
- `BillingSettingsPage.test.tsx`:
  - the page loads inactive methods too
  - a load failure shows no list and no actions
  - accessibility with the methods open and with the add panel open
  - the registry entry (Practice setup, ManageBilling)
  - the route opens for ManageBilling, and the menu link is current
  - the route is refused for ViewBilling + CollectPayments: no page, no menu link, no method read
- `BillingLedgerPanel.test.tsx`: no "Payment methods" on any of the four Billing sub-tabs for a billing person whose methods load, while the payment form still offers the configured method.

**Walkthrough** `billing-ledger-real-backend.spec.ts`:

| Test | Adapted steps |
|---|---|
| PAYMENT METHODS | Payment methods absent on the patient's Billing tab; open Billing settings from the menu (new helper `openBillingSettings`); add Venmo there; pay with Venmo on the Billing tab; stop Venmo on Billing settings; back on the Billing tab, open the payment form and check Cash is offered and Venmo is not; close it; the old payment still names Venmo. |
| dentist read-only | Added: no "Billing settings" menu link, and `/admin/billing-settings` is refused. |

The old step checked the stopped method against a payment form that had already closed, so it passed vacuously (the same pattern as U-081). The adapted step opens the form first, so the check reads a real list.

## 4. Verification

| Check | Result | Duration |
|---|---|---|
| Menu, billing, guard and route unit tests (`src/app`, `src/pages/billing`, `src/test`, `App.patientWorkspaceRoutes.test.tsx`) | 265/266: the 1 failure is U-054 (MFA) | 15 s |
| Backend `DefaultMenuPermissionsFixtureTests` (the client fixture equals the server default matrix) | 1/1 | 37 s |
| billing-ledger walkthrough | 11/11 | 52 s |
| billing walkthrough | 11/11 | 46 s |
| billing-statements walkthrough | 9/9 | 50 s |
| billing-integrity walkthrough | 7/7 | 37 s |
| TypeScript (`npx tsc --noEmit -p tsconfig.app.json`) | clean | |
| Full client unit run | **2634/2636**: 1 is U-054 (MFA); 1 is U-072 (`BackupRecoveryPage.test.tsx`, "makes notification delivery testable…", 5 s timeout), which passed 37/37 in two separate reruns of that file. Not a green suite. | 220 s |
| Build | ok | 9 s |
| Mocked Playwright | 191 passed, 33 skipped | 24 s |
| Residue | AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0; AlveraRestore_ 0; no API process | |

No server code changed. The only backend run is the fixture-equality test, because the client fixture changed.
