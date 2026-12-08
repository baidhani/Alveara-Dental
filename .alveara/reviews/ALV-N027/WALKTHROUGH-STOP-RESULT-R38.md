# ALV-N027 owner walkthrough session d5230084 stop result review R38

**Decision: ACCEPT the one-time stop as clean.** Session `d5230084` is closed; the walkthrough evidence can now be prepared for a separate commit review. This does not approve a commit, guide edits, findings numbering, push or checkpoint. ALV-N027 remains open.

## Saved record checked

- R37's approved stop sequence was used once, through the reviewed `-Command` wrapper. The saved `stop.log` says the recorded client process tree and API supervisor process tree were stopped and confirmed gone; the exact `AlveraWalk_owner_d5230084` database was dropped; the exact session child folder was deleted; residue was `1 0 0`. `stop.exit.txt` records exit 0 after 3 seconds.
- Saved source and copy hashes agree byte-for-byte: `session.json.copy` `0eb096e4edf3878ec3a3877f70d0c7ab04f8987eaee95896c6d78faeeff10bfc`; `api-supervisor.log.copy` `a1cf4e51db9d9f15433396bb52ab5aa3e0e0508342d431cdf5b657fa6ef080d2`. The copied supervisor log records observed child exit 75 followed by restart 1 of 3 and a new child start. No `Keys/` or stored clinical data was copied.
- The seven stop files' current SHA-256 values match the supplied table: `before-stop.txt` `3a0e3376abc99fab9ae57e5635a27750cdc9b5fe45c0f687317bd9a2710562d5`; `copies.sha256.txt` `cc72abe0d429789c64e2132c1504ee8b84b73fbca0a91560dccd89ecd8e8b9da`; `stop.log` `b5d292de15e3d0ccb62a589312312ac2984d24fda38cc940d130905c53037c4e`; `stop.exit.txt` `a7ed688e209977107e4f68ef40e7a30d57ceee18a91f3636ad61c55835bafc95`; `after-stop.txt` `70ae3fc9644c9700bc8af01fde5fc778c641928228c8cbf298cd23f3cee9d5e3`; and the two copies as above.
- `before-stop.txt` records HEAD `6913e9d`, the three excluded tree entries, 72 inventory files with zero mismatches, residue `1 1 0`, exact owner database and two files, Normal-mode API, the reviewed stop-script hash and running supervisor/API/client. `after-stop.txt` records HEAD and tree unchanged, 72 inventory files with zero mismatches, residue `1 0 0`, no owner database or files or child folder, ports free and four recorded process IDs gone.

## Independent checks after stop

A fresh read-only SQL query returned `1 0 0`. HEAD remained `6913e9d2607bdfb5453cbe5038dc115395d8b1c2`, and Git status showed only the same three unrelated entries. No child folder under `owner-walkthrough`, no `AlveraWalk_owner_d5230084` database files, no listener on ports 5072 or 5173, and none of the four recorded process IDs was present. The 72-file hash result is supported by the saved before/after records; a separate attempt to rerun that check was prevented by the local Python launcher, so this review does not claim an independent rehash.

## Next review boundary

Prepare the start-4 evidence note and explicit-path commit proposal. Preserve the original nine-point owner message and the separately labeled agent transcription of the rechecks, with their hashes and limitations; keep G6 N/A. Include the start, observed exit-75 restart, owner-reported rechecks, and clean stop without merging their evidence types. Show the exact proposed guide corrections and findings in later separate reviews. Do not infer a cause for the new Staff-row divider issue from its appearance alone.
