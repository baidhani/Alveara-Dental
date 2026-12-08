# ALV-N027 owner walkthrough supervisor fix commit review R31

**Decision: HOLD Commit B for one evidence-note correction.** The proposed code, guide and probes are otherwise reviewable. This review does not authorize another start, token issuance, push or checkpoint.

## Verified

- HEAD is `df8db91`. Commit A contains 20 paths; the current index stages exactly 15 different paths for Commit B: the two scripts, revision-5 guide, ten files under `supervisor-fix/`, R28, and `PROGRESS.md`. The unrelated execution plan, ALV-N013 document and `Test-Data/` are not staged.
- The staged `PROGRESS.md` entry matches the proposal and hashes to `aaa50361e62818274050fe41c77f42e1919489b0477cd6ad5a1d9573f43835df`. It keeps the real API restart unproven and the fresh start separate.
- Staged hashes for `Watch-OwnerWalkApi.ps1`, `Start-OwnerWalkthrough.ps1`, the guide, and R28 match the proposed values: `5f5be30255ab7d9cb00f00ca860b2460c3f4683ab30717134ee004ca42df9e74`, `e1d9a2d2d01c78726879fc7c7d4e969462d32ac5329e88c99abde53aa4636da0`, `99cf2b9c32af012ea7711014cd0a2175a63db3cff0cd42639be21e0be17b1129`, and `58c7e4d064666eeb0b6f309c4ab3f7074245b20982ca8894804000c239e1bab1`.
- The guide now confines the absence of “Go to sign in” to the A2 submit/restart flow. The UI source has the link in its separate already-set-up and error states. A2 gives the actual automatic redirect and two-minute limit.
- The restart probe tests the extracted real loop with fake children; the handle probe shows the proposed ShellExecute/hidden form returning with exit 7 while its fake child remains alive. Neither establishes a real API restart. The note correctly limits the cleanup claim to requested `Stop-Process` calls and the later R29 process check.
- All nine probe files' working-copy and staged-blob SHA-256 values were computed. Four files containing CRLF sequences are stored with LF and differ from their originals. The two wrapper logs each contain a bare CR byte and are stored unchanged.

## Required correction

The staged `supervisor-fix/FIX_NOTE.md` hashes to `e2692f780feab9f6ca5247fa2d29fcf10481000b930525b70ce440641673fff8`, but its nine-row table has **only source hashes**. Its header promises source hash, stored-blob hash and CR count, and the proposal says those columns are filled. Fill all nine rows with the already measured stored hashes and CR counts, then restage the note and show its new staged hash. Correct the sentence “Files with CR bytes are stored LF-normalised” to say **CRLF sequences** are normalized while the two wrapper logs' bare CR bytes are preserved. Keep the full 15-path staged set and `PROGRESS.md` entry unchanged.

After that correction, provide the staged table and hashes for a focused re-review before committing. Commit A remains separate; the real API restart still needs a fresh, separately approved start and owner setup.
