# ALV-N028 G9 - stage 10 evidence (documents and storage)

Session CC-20261123-q4vn, 2026-12-12. **Partial development evidence, not qualifying.** The blocking exceptions stay OPEN until the full qualifying diagnostic run passes.

## What was built

`src/alveara-client/chain/stage-10.spec.ts`, manifest steps S10.0010-S10.0140 (status BUILT), on Alice Anderson. The chain clock is at 22:40 practice time on 2026-01-15 (from S09.0160).

The R05 sample files are not in the repository. The step makes equivalent synthetic files, as the documents walkthroughs do: a real 1x1 PNG, a minimal PDF, a JPEG header, a 5 MB binary, and the refused kinds.

Who does what follows PD-24:
- dentist1 imports and reads the clinical documents.
- manager1 (Office Manager) reads only non-clinical ones, so R05's manager1 edit and inactivate (8.06, 8.07) are done on a non-clinical insurance card.
- The admin keeps the settings, storage and form templates.

| Step | Source | What it proves |
|---|---|---|
| S10.0010 | 8.01 | xray-sample.png imported through the screen (Radiograph, 2026-01-12, description); listed with category, date, type png and size; content 200 image/png under `sandbox`, inline, bytes identical |
| S10.0020 | 8.02 | photo-sample.png with identical bytes: 409 `duplicate_document` naming the x-ray, nothing imported; with `confirmDuplicateOf` it is added and records `duplicateOfDocumentId` |
| S10.0030 | 8.03 | referral-letter.pdf, lab-report.pdf, intraoral-sample.jpg listed with detected type (pdf/jpeg) and exact size, also on the screen |
| S10.0040 | 8.04 | REFUSE-setup.exe and REFUSE-page.html `file_type_blocked`, REFUSE-scan.pdf (PNG bytes) `file_type_mismatch`, REFUSE-empty.png `file_empty`, REFUSE-program.png (Windows program) refused; library count, stored-document count and DocumentImported audit count unchanged |
| S10.0050 | 8.05 | large-5MB.bin (5,242,880 bytes, below the configured limit) accepted, type not verified |
| S10.0060 | 8.06 | manager1 recategorizes (Insurance card -> Identification), redates and redescribes a non-clinical card; saved and in its history; an edit on the old version is 409 |
| S10.0070 | 8.07 | inactivation needs a reason (400); inactive document hidden from the library, listed with includeInactive; reactivated; both changes recorded with the reason; nothing deleted (order not asserted, see U-123) |
| S10.0080 | 8.08 | thumbnail 200 for a picture, 415 for a PDF; category, date range and text filters each and combined give the exact sets; a bad date is 400 |
| S10.0090 | 8.09 | admin blocks `bin`: a new .bin import is 400 `file_type_blocked`; unblocking allows it; the built-in `exe` cannot be removed and stays built in |
| S10.0100 | 8.10 | storage check: missing 0, corrupt 0, ok = checked |
| S10.0110 | 8.11 | the API is stopped and restarted through the runner's control channel with the injected clock preserved (below). The stored x-ray file is renamed while the API is stopped. Before any check, the screen's Open (in More) shows "xray-sample.png cannot be opened: its file is missing from storage. The record is intact. Ask the practice administrator to check document storage." and the blank tab is closed (F-131). The check reports exactly one Missing, the x-ray. The content route is 404 `file_missing` with no storage path. The row shows "File missing" with no Preview, Open or Download (F-130). The file is restored, re-checks Ok and opens. |
| S10.0120 | 8.12 | a signed Privacy notice is listed as "Signed form"; editing the template afterwards leaves the snapshot hash unchanged and verified; manager1 (ViewSignedForms by default) sees it |
| S10.0130 | Step 118-119 | manager1's delegated grant needs a reason (400) and confirmation (400). Stopping Dentist ImportDocuments applies on the next request (dentist1's import is 403) and leaves manager1's own permissions unchanged. Allowing it again restores it. Two delegated rows are in the audited history. |
| S10.0140 | Q-5cl | (A) manager1: a matrix override is 403, a delegated grant outside the delegation is 403 `delegation_not_allowed`, the permissions page has the import card and no matrix editor. (B) manager1's library lists only the non-clinical card. Clinical content, details and edit (including Other, clinical by default) are 404 `document_not_found`, and nothing changes. Opening the card is 200 and adds one DocumentOpened audit entry. |

## Restart with the injected clock preserved (owner order 2026-12-12)

The injected clock lives only in the host's memory, so a plain restart would start it at 2026-01-15T15:00Z (09:00 practice time), after stage 9 had moved it to 22:40.

As ordered, the clock is never allowed to move backwards:
1. S10.0110 reads the clock before the stop.
2. It sends the value with its start request: `{"clockUtc": ...}`.
3. The runner (`scripts/Invoke-AccumulatedChain.ps1`) validates the value, refuses it for a real-clock host, and starts the host with `CHAIN_CLOCK_UTC` set to it.
4. The acknowledgement and the API-START runner step record the instant.
5. The step checks that the restarted host reports exactly that instant before doing anything else.

Hardening, all within the test harness:
- Control requests from stages 1 and 10 are written whole and then renamed, so the runner never reads a partial request.
- The runner refuses an empty start request instead of treating it as a plain start.

Recorded `started.ack` for the stage 10 restart:

| Run | clockUtc in the acknowledgement | Clock check after the restart |
|---|---|---|
| dev41 0ad1caf5 | 2026-01-16T04:40:00.0000000Z | passed (the step then failed on its own Open selector) |
| dev42 72cc0ad0 | 2026-01-16T04:40:00.0000000Z | passed |
| dev43 0fa70354 | 2026-01-16T04:40:00.0000000Z | passed; the last clock advance of the run was to 2026-01-16T04:40:00Z (S09.0160) |

In runs 38-40 the restart step was not reached. The acknowledgements there (clockUtc null) are stage 1's plain 13.05 restart at the start of the day, as before.

## Differences from R05 and the manifest text (documented)

- **Sample files** are synthetic equivalents (above).
- **8.06 and 8.07** are done by manager1 on a non-clinical document, because under PD-24 manager1 cannot read the clinical ones R05 used.
- **Q-5cl (B) "refused (403)".** The approved ALV-N026 design (`DocumentAccess.cs`) treats a document the caller may not read as if it did not exist: 404 `document_not_found`, left out of lists, so its existence is not revealed. The product does that. Under the rule that later approved decisions supersede R05 text, the step asserts 404 `document_not_found` for content, details and edit, and that the document is unchanged.
- **S10.0070 order.** The two status changes have the same instant under the injected clock. The server breaks that tie by a random id, so their order flipped between runs 38 and 40. This was diagnosed and logged as **U-123** (`docs/stabilization/UNASSIGNED_FINDINGS.md`, no product change in G9). The step asserts both entries, with their statuses and reason, without relying on their order.

## Runs (partial, stages 0-10 in numeric order)

| Run | Id | Result | Cause (no product change) |
|---|---|---|---|
| dev38 | e857941a | 150 PASS, FAIL S10.0070 | status changes came newest-first (expected oldest-first) |
| dev39 | 02a3669d | 152 PASS, FAIL S10.0090 | blocked list is `blockedExtensions` |
| dev40 | b4aef320 | 150 PASS, FAIL S10.0070 | the order flipped: tie on the instant, U-123 |
| dev41 | 0ad1caf5 | 156 PASS, FAIL S10.0110 | clock preserved; a picture's Open is in the More menu |
| dev42 | 72cc0ad0 | 159 PASS, FAIL S10.0140 | 404 `document_not_found` is the approved answer, not 403 |
| dev43 | 0fa70354 | **160 PASS, 0 FAIL, exit 0** (17.5 min) | - |
| dev44 | 92f81bf9 | **160 PASS, 0 FAIL, exit 0** (17.4 min); restart clockUtc 2026-01-16T04:40:00.0000000Z | confirmation |

No product change. No credentials or clock tokens in this file.
