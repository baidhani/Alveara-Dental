# ALV-N027 owner walkthrough supervisor fix commit review R32

**Decision: APPROVE Commit B only**, using the exact 15 paths currently staged. This approval is for the local supervisor, start-script, guide and probe-evidence commit. It does not authorize a fresh start, token issuance, push or checkpoint.

## Focused re-review

- HEAD is `df8db91`, the separate interrupted-session evidence commit. The index still stages exactly 15 paths for Commit B: the two scripts, guide revision 5, ten `supervisor-fix/` evidence files, R28 and `PROGRESS.md`. The unrelated execution-plan edit, ALV-N013 document and `Test-Data/` are outside the staged set.
- The corrected staged `supervisor-fix/FIX_NOTE.md` SHA-256 is `d354528af2b5e7191da32b7eccf10337d93042e67409464b35ad6349b7ab0264`, equal to its working copy. All nine table rows were independently verified against the original working-copy bytes and the staged blob bytes: every source hash, stored hash, CRLF-pair count and bare-CR count matches. Replacing CRLF pairs with LF yields the staged blob in every row. The two wrapper logs each retain one bare CR and keep their original hashes. The note's line-ending statement now describes this correctly.
- The other reviewed staged hashes are unchanged: `PROGRESS.md` `aaa50361e62818274050fe41c77f42e1919489b0477cd6ad5a1d9573f43835df`; supervisor `5f5be30255ab7d9cb00f00ca860b2460c3f4683ab30717134ee004ca42df9e74`; start script `e1d9a2d2d01c78726879fc7c7d4e969462d32ac5329e88c99abde53aa4636da0`; guide `99cf2b9c32af012ea7711014cd0a2175a63db3cff0cd42639be21e0be17b1129`; R28 `58c7e4d064666eeb0b6f309c4ab3f7074245b20982ca8894804000c239e1bab1`.
- R31's code, guide and probe review remains applicable. The focused correction changed only the evidence note. The real API restart has not been exercised.

Commit exactly the staged 15 paths, then verify every committed path and blob against the staged set and confirm the excluded entries remain uncommitted. Keep the note's own committed hash as a separate record. A later start, private token and owner walkthrough require their own Go.
