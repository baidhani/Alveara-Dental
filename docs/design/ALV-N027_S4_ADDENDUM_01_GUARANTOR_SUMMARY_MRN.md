# ALV-N027 Slice 4 – Addendum 01: MRN on the guarantor summary

- **Story:** ALV-N027, slice 4 (billing presentation), item N27-S4-03 (owner decision D-10)
- **Revision:** 1
- **Status:** PROPOSED. This needs independent review. No server code changes before approval.
- **Session:** CC-20261123-q4vn
- **Owner decision (2026-12-01):** Option A. Add `Mrn` to `GuarantorAccountView` through this addendum. Part 3 of slice 4 stays blocked until this addendum is approved. Parts 1 and 2 do not depend on it.

## 1. Why this addendum exists

The pre-implementation brief (section 10, N27-S4-03) says a dependent appears in the Guarantor account sub-tab "only as **name, MRN and balance**".

The server's account row today is:

```csharp
// src/Alveara.Api/Architecture/Billing/BillingRules.cs:62
public sealed record GuarantorAccountView(Guid PatientId, string PatientName, bool IsGuarantor,
    decimal BalanceOwed, decimal OpenChargeTotal, decimal UnappliedTotal);
```

It has no MRN, so the sub-tab cannot meet the brief without a server change. Our rules treat any server-contract change found during a slice as an escalation. Without the MRN, two dependents with the same name cannot be told apart.

## 2. The change (additive, no migration)

1. Add one field at the end of the record: `long Mrn`. `Patient.Mrn` is a non-null `long` (`Patient.cs:17`), given by ALV-N025.
   ```csharp
   public sealed record GuarantorAccountView(Guid PatientId, string PatientName, bool IsGuarantor,
       decimal BalanceOwed, decimal OpenChargeTotal, decimal UnappliedTotal, long Mrn);
   ```
2. `BillingService.GetGuarantorSummaryAsync` (`BillingService.Responsibility.cs:127`) fills it from the patient dictionary the method already loads (`patients[account.PatientId].Mrn`). It adds no extra query.
3. Nothing else changes on the server:
   - the endpoint is the same: `GET api/patients/{patientId}/billing/guarantor-summary`
   - the permission is the same: `[RequirePermission(Permission.ViewBilling)]`
   - the summary rule and ordering are the same
   - there is no new endpoint, no migration and no change to the audit log
4. On the client, the `GuarantorAccount` type in `billingApi.ts` gains `mrn: number`, and `isGuarantorSummary` checks it. A response without the field is treated as unreadable. The sub-tab then shows its error state, never a table with a blank MRN.

**Compatibility:** the field is additive JSON. The only consumers of this response are the client in this repository (`BillingPanel` and `GuarantorSummary.tsx`) and `BillingLedgerApiTests`. No external consumer exists.

## 3. How the MRN may be used

- The MRN is **displayed as text only**, in the dependent's row, next to the name.
- It is **never a route identifier**. Links to each dependent's Billing tab use the internal `patientId`, as the application already does (`/patients/{patientId}/billing`). The internal `patientId` is never rendered as visible text.
- The MRN comes only from the existing authorised billing endpoint. The sub-tab makes no other request for patient data, such as the patient detail endpoint.

## 4. Visibility rule for the sub-tab (owner rule, 2026-12-01)

The sub-tab's visibility is **not** inferred from whether a summary request succeeds. It is decided from the responsibility record the Billing shell already loads (`BillingResponsibilityView.ResponsiblePatientId`), together with the summary of the patient themselves:

| Case | Condition | Sub-tab | Summary requested for |
|---|---|---|---|
| Dependent | `ResponsiblePatientId != patient.id` | shown | the responsible patient (`ResponsiblePatientId`) |
| Guarantor | the patient's own summary lists at least one account with `isGuarantor == false` | shown | the patient |
| Neither | none of the above | hidden | n/a |

- **Responsibility unreadable.** If the responsibility request fails or is forbidden, the client does not guess dependent status. Only the guarantor check (the patient's own summary) can show the sub-tab. If both requests fail, the sub-tab is hidden and the Account sub-tab says nothing about a guarantor.
- **Links.** Each account row links to **that individual patient's** Billing tab, including the guarantor's own row. They never link to the patient whose tab is open, and never outside Billing.
- **Failure.** A failed, forbidden (403) or malformed summary response shows an error state with no totals and no rows. After a reload or a patient change, earlier results are discarded before the new request. Totals from an earlier patient or request are never shown.
- **Read-only.** The sub-tab has no buttons that change data, and no forms.

## 5. Tests

**Backend** (in `BillingLedgerApiTests`, focused run, about 1–2 minutes):
1. The summary returns each account's `mrn`, equal to the stored `Patient.Mrn`, for the guarantor and each dependent (happy path).
2. The existing permission matrix (`BillingLedgerApiTests.cs:99` and `:119`) stays unchanged. A role without ViewBilling gets 403 on `/guarantor-summary`, and the 403 body contains no `mrn` (failure path).
3. A patient responsible for nobody returns their own row with their own MRN, or an empty list when there is no account (boundary).
4. Two identical reads return identical bodies (idempotent read).

**Client units:**
1. The guarantor case: rows show name, MRN and balance. Links go to `/patients/{id}/billing`. The visible text contains no GUID (regex check over the rendered text).
2. The dependent case: the request goes to the responsible patient's id, and the row links still go to each individual patient.
3. No guarantor: the sub-tab is hidden.
4. Failure, 403 and malformed responses (including one missing `mrn`): an error state, with no total and no rows.
5. Stale data: when the patient changes before the first response arrives, the late response is ignored.
6. No buttons or form fields inside the sub-tab.

**Real-backend walkthrough:** the new slice 4 scenario at the end of `billing-real-backend.spec.ts` opens the dependent's Guarantor account sub-tab and checks the guarantor's summary, the MRNs and the per-patient links.

## 6. Stop conditions

- If any existing billing backend test needs an assertion change beyond the new field, I stop and report before editing it.
- If the existing permission matrix test changes in any way, I stop.
- If the change turns out to need more than the one field and the one assignment on the server, I stop and write a revision of this addendum.

## 7. Rollback

Revert the commit. The field is additive and there is no migration, so a revert leaves no data behind.
