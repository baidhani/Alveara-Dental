# ALV-N027 — U-103 row review (R81)

Date: 2026-12-08

## Decision

**Revision required before appending U-103.** The draft has the correct seven-column shape and keeps U-103 distinct from U-099. Its observed measurements and its disclosure that the earlier layout was not browser-compared are appropriate.

I independently hashed `r79-u103-draft/U-103.row.md`: SHA-256 `014c93bd039869bb04a2a5fda6e65125232ac175e594ef8dd0fe5dd7389abef4`. It is one LF-terminated line with seven columns. This review does not authorize a ledger edit.

## Required wording corrections

1. In **Why it matters**, remove the parenthetical claim that this observed 390 px overflow fails **WCAG 1.4.10**. The matrix's no-page-overflow assertion did fail. That observation alone does not establish a WCAG failure: the criterion's reference width is 320 CSS px and it has a two-dimensional exception for data tables. Say, for example: “On a narrow screen the whole page moves sideways instead of the list, obscuring the page layout and failing the matrix's no-page-overflow check.” The W3C [Understanding Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow) explains the table exception and recommends contained scrolling.
2. In **What**, replace “every ancestor is `overflow-x: visible`” with “the ancestors listed in the diagnostic are `overflow-x: visible`” or name the measured ancestors. The submitted evidence does not establish a measurement of every ancestor.
3. In **What**, replace “its CSS sets only `width: 100%`” with “its CSS sets `width: 100%` without horizontal containment.” This states the relevant cause without implying the rule has no other declarations.

Keep the observed 78 px, the 358 px section and right=468 table edge, the provisional relationship to U-099, the five related surfaces as unverified, and OPEN status. Submit the revised exact row and its new full hash for focused review. Do not append, stage or commit it yet.

The V4 driver and Q5 source are reviewed separately in R82.
