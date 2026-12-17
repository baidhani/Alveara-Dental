# ALV-N032 R01: parent regression

Not applicable: this is a new production story with no parent course story.

**Neighbour regression (focused):**
- **S1:** billing schema and migrations 23/23, 42/42 and 60/60; settings 28/28; billing services 52/52; migrations 45/48. The 3 failures happen on base `c646ccd` too (U-112); notification migrations 9/9 after the fix.
- **S2:** settings, schema and lifecycle 47/47; flow 48/48.
- **S2b:** lifecycle 25/25; flow 13/13.
- **S3:** all LateNoShow 74/74; ledger 76/76; billing service and refunds 64/64; statements and documents 49/49; builder, templates and checkout 63/63; billing API and reports 52/52 after the 10-to-12-line contract update.
- **S3b:** notifications 42/42; board, lifecycle and calendar 82/82; financial reports 17/17.
- **S4:** statements and documents 49/49; builder, templates and PDF 58/58; billing API and service 52/52; client focused 586/586; full client 2,951/2,953 (only the U-110 and U-113 items).
- **S5:** final LateNoShow groups 47/47 and 36/36.

**Broad regression:** deferred to ALV-N028 (ledger rows N32-1 to N32-6).
