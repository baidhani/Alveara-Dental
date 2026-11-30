# ALV-N027 Amendment A4 R03, slice F5: owner-approved row classifications

Rows of the form inventory (`docs/design/ALV-N027_FORM_INVENTORY.md`) whose F5 outcome is not a conversion. Each was approved by the owner; none is deferred or excluded from F5.

## Row 139: void a receipt or statement (reason) - not applicable (owner, 2026-11-29)

**Classification:** not applicable. The product has no receipt or statement void action; ALV-N024 uses an immutable replacement-document flow instead.

**Evidence (read-only, at commit 502a60d):**

- No void control exists: no "Void" button, link or form in `src/alveara-client/src/pages/billing/` (`BillingDocuments.tsx`, `BillingDocumentView.tsx` and the rest of the folder).
- No corresponding void API or service operation exists: `src/alveara-client/src/services/billingApi.ts` has no void call; issued documents are only issued (`issueDocument`) and replaced.
- Issued receipts and statements are corrected through the approved replacement flow: "Issue a replacement for receipt N…" previews the replacement and issues it with a required reason ("Why is receipt N being replaced?"), and the original is marked superseded (ALV-N024; proven by `billing-integrity-real-backend.spec.ts` REPLACE and `BillingStatementsPanel.test.tsx`).
- Therefore nothing is deferred or excluded from F5.

**Replacement flow, read-only A4 classification:** its required-reason field appears only inside the replacement preview, after the person deliberately chooses "Issue a replacement for receipt N…". It is already progressively disclosed, not an always-visible form; no inventory correction or finding is needed. Row 139 was not reinterpreted as authorization to change replacement issuance, and nothing in that flow was changed.

## Row 49: inactivate or reactivate a configuration record - no confirmation added (owner, 2026-11-29)

The shared configuration panel acts at once (no confirmation) for locations, operatories, appointment types and providers; the only confirmation (staff with a login) became the shared confirmation dialog in F5 part 2 (row 50). Per the owner, no confirmation was added where none existed.
