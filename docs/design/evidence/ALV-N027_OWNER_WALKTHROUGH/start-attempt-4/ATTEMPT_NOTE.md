# ALV-N027 owner walkthrough: start attempt 4 (started; supervisor restart observed; walkthrough completed with owner findings; rechecks; stopped clean)

- **Session:** CC-20261123-q4vn
- **Dates:** start 2026-12-06 18:20:42 local; owner first pass 2026-12-06; owner rechecks 2026-12-07; stop 2026-12-07 19:08:48 (prechecks) to 19:09:08 (after-stop checks) local.
- **Authority:** fresh-start Go R33 (`ea0848b1…27a7`); observations and recheck review R34 (`e0b83060…2fda`); recheck directions R35 (`eb6cdcc4…264e`) and its two chat clarifications; stop plan R36 (`c4c74a95…09c9`); stop Go R37 (`ba279866…5476`); stop result R38 (`80392842…104c`).
- **Scripts:** as committed in `6913e9d` (supervisor and output-handle fix). Launched once with the reviewed `-Command` wrapper (outer single quotes), never `-File`. The agent never ran `Show-OwnerSetupToken.ps1`.
- **Result:** the start returned (wrapper exit 0 after 50 s). After the owner's setup, the **real API exited with code 75 and the supervisor restarted it once**; the API then answered in **Normal mode**. The owner completed the first pass and reported 9 points; three of them came from guide errors, which focused rechecks then passed. The session was stopped once with the unchanged stop script, exit 0, residue `1 0 0`.

## What happened, in order

1. **Prechecks** (`prechecks.txt`, 2026-12-06 18:20:35, `checks.sh` unchanged from attempt 3): HEAD `6913e9d`; the three expected working-tree entries; 72/72 `Test-Data/` files matching the inventory; residue `1 0 0`; no session folder or owner database file; ports 5072 and 5173 free.
2. **Start, once** (`start.log`, `start.exit.txt`): session `d5230084`, database `AlveraWalk_owner_d5230084`, API in Setup mode; the wrapper **returned by itself after 50 s with exit 0** (the attempt-3 handle hang did not recur).
3. **After the start** (`after-start.txt`, 18:21:38): `/api/setup/status` = `{"mode":"setup","setupAvailable":true}`; client HTTP 200 at `/setup`; residue `1 1 0`; API child PID 48980 on 5072; `node` PID 8212 on 5173.
4. **The owner's private token step and steps A1–A4** (owner-reported in chat: "A1,2,3,4 all done"). The agent did not run or see the token script.
5. **After A2** (`after-a2.txt`, read-only): `api-supervisor.log` shows `child pid 48980 exited with code 75` at 18:41:37, `restart 1 of 3 (restart requested by the child)` and `child started pid 28876` in the same second; `/api/setup/status` = `{"mode":"normal","setupAvailable":false}`; PID 28876 listening on 5072. This is the first **observed** exit 75 and Normal-mode restart of the real API (the gap left open in `../supervisor-fix/FIX_NOTE.md`).
6. **The owner's first pass** (A5 onward): the owner reported 9 points and "walkethrough completed". That message is the original sheet, kept **verbatim and unchanged** in `sheets/original-sheet.md`. The owner kept no per-step §4 Pass/Fail sheet.
7. **Agent read-only diagnosis** (source reads and two read-only queries on the session database; nothing changed): three points came from guide errors, not product behaviour:
   - D1: the guide named `deploy1` as recipient; the recipient search deliberately leaves out the Deployment Administrator account (`MessageService.RecipientsAsync`), and the installation had no other eligible colleague for `owner1`.
   - D2: the guide sent the owner to My follow-ups; **New follow-up** is on the patient's Follow-ups tab (`FollowUpsPanel.tsx`).
   - G1 (and G2–G5 after it): the Date format panel appears only once practice information has been saved (`PracticeTab.tsx`); the session had 0 practice settings rows and the guide never asked for that save.
8. **Owner rechecks R1–R5** (R34/R35 directions): add a staff colleague, message them, create Ann's follow-up with the Practice Owner as responsible person, save practice information, then G1–G5. The owner reported all done and working as expected, G6 N/A (no PDF opened: no document existed to open), and one new presentation note (Staff table row divider). These results are **agent-transcribed from the owner's chat report** in `sheets/recheck-sheet.md`; they are not an independently verified per-step owner form (R37).
9. **Stop, once** (`stop/`, R37): `before-stop.txt` (all R36 prechecks passed; stop-script SHA-256 `14dade87…8013` as reviewed; residue `1 1 0`; supervisor 19112, API 28876, client 11060 running; Normal mode); byte-identical hashed copies `session.json.copy` and `api-supervisor.log.copy` made outside the session folder before the stop (`copies.sha256.txt`); `stop.log`: client tree and supervisor tree stopped and confirmed gone, database dropped, folder deleted, residue `1 0 0`; `stop.exit.txt`: exit 0 after 3 s; `after-stop.txt`: residue `1 0 0`, no owner database or files, no session folder, ports free, the four PIDs gone, HEAD and the 72 files unchanged.

## Not decided here

- The guide corrections (D1, D2, G1) and the product findings (dropdown styling, billing wording, layout and menu requests, Staff table divider) are separate reviews; no finding number is assigned in this note.

## Not copied

- The session's data-protection key folder (`Keys/`) and its stored clinical data (`Storage/`, `Backup/`, `PdfWork/`) were deleted with the throwaway folder and never copied.
- No token, password, temporary password, MFA secret, QR code, one-time code or recovery code is in any file; `session.json.copy` has no token field.

## Files

| File | Source SHA-256 | Stored-blob SHA-256 | CRLF pairs in source | Bare CR bytes in source |
|---|---|---|---|---|
| `prechecks.txt` | `a6c4ee3d65c2f6df4951dcccc187001748b3bd5a541bb9b3cc6285c8eca32026` | `a6c4ee3d65c2f6df4951dcccc187001748b3bd5a541bb9b3cc6285c8eca32026` | 0 | 0 |
| `checks.sh` | `973f815fe76c58a1973240eb8f9f937cc3d9f5fbeeaa1a8af85993793e530abb` | `973f815fe76c58a1973240eb8f9f937cc3d9f5fbeeaa1a8af85993793e530abb` | 0 | 0 |
| `start.log` | `d0dd5a3c1a75531e5b8de1809a574c4c2b37d1aefaffa5fa11cbb8c361c8fa64` | `7ca067859d3408d4b3a21389901bbd474fba821d15654ef676d7705409af3121` | 18 | 0 |
| `start.exit.txt` | `65f5fd16e3b3b248b8fb9381d6aefd7314a6cd7e643d2a456de383a942d68948` | `c691515048a43b1cc1437a229e74c73142c897f6272f8322eb5781bdab7f2a3d` | 2 | 0 |
| `after-start.txt` | `8da2dae6b1a7d4a0d09c2143aae89682db177f638cfe8dfc511a7a73e99abbc4` | `32d6c278b6e621d2e657433a57f6b81ead5941cf3f0a48f8e256ae5068d4d474` | 34 | 0 |
| `after-a2.txt` | `ea24440ed701ef61f78c3ca36623fdf309cc50990afac53047db7f93df695113` | `94f129b2fa2298844e770f44792fefd12604fea7dd9ae6802c500ffa5ede517e` | 5 | 0 |
| `sheets/original-sheet.md` | `80509dd7029c4dfbfbd4ebd985f92e296bb0e4aee15db3dd60074185766c0551` | `80509dd7029c4dfbfbd4ebd985f92e296bb0e4aee15db3dd60074185766c0551` | 0 | 0 |
| `sheets/recheck-sheet.md` | `536ae9427edc54c5bb01efaa31d96b8a7f48f654f1ef8f0070ccd58c58313425` | `536ae9427edc54c5bb01efaa31d96b8a7f48f654f1ef8f0070ccd58c58313425` | 0 | 0 |
| `stop/before-stop.txt` | `3a0e3376abc99fab9ae57e5635a27750cdc9b5fe45c0f687317bd9a2710562d5` | `4917eb47ef5158782f63bf915c5eb7e74fef7836f34729578a2c30e47544f32b` | 3 | 0 |
| `stop/session.json.copy` | `0eb096e4edf3878ec3a3877f70d0c7ab04f8987eaee95896c6d78faeeff10bfc` | `2f5cf2fbef3a6d9ae8d56ad1cca883a192d8236295c9412d7fa1c57026e75dda` | 24 | 0 |
| `stop/api-supervisor.log.copy` | `a1cf4e51db9d9f15433396bb52ab5aa3e0e0508342d431cdf5b657fa6ef080d2` | `f0be48ba565c1148342fac2fc8233347e4e5a8ec5d536db935c779dd82ba777c` | 4 | 0 |
| `stop/copies.sha256.txt` | `cc72abe0d429789c64e2132c1504ee8b84b73fbca0a91560dccd89ecd8e8b9da` | `cc72abe0d429789c64e2132c1504ee8b84b73fbca0a91560dccd89ecd8e8b9da` | 0 | 0 |
| `stop/stop.log` | `b5d292de15e3d0ccb62a589312312ac2984d24fda38cc940d130905c53037c4e` | `2486bbb5959136617f83239ed7d93fa811904924cf1a480182c96af980bfdacf` | 5 | 0 |
| `stop/stop.exit.txt` | `a7ed688e209977107e4f68ef40e7a30d57ceee18a91f3636ad61c55835bafc95` | `9633aee29b8612e8c86cadc8f373514d83f6a6330f8f1d68d6a816b82762b8da` | 1 | 0 |
| `stop/after-stop.txt` | `70ae3fc9644c9700bc8af01fde5fc778c641928228c8cbf298cd23f3cee9d5e3` | `70ae3fc9644c9700bc8af01fde5fc778c641928228c8cbf298cd23f3cee9d5e3` | 0 | 0 |

- Copies are byte-identical to the agent's scratchpad sources (`walk-start4\`, `walk-start4\sheets\`, `walk-stop2\`).
- Line endings in git (`core.autocrlf=true`): CRLF pairs are stored normalised to LF, so files with CRLF pairs have a different stored-blob hash; no file here has a bare CR. The stored-blob column is the LF-normalised content hash, to be confirmed against the staged blobs before commit. This note itself is recorded by its post-commit blob hash.
