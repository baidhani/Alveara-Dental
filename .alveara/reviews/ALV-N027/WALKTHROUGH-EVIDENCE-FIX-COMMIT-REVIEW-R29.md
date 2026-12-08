# ALV-N027 owner walkthrough: interrupted-session evidence and supervisor fix review R29

**Decision: HOLD both commits pending a corrected, fully staged proposal.** The focused probes support the supervisor and output-handle design. This review does not authorize another start or token issuance.

## Verified

- R28's copied review record hashes to `58c7e4d064666eeb0b6f309c4ab3f7074245b20982ca8894804000c239e1bab1`.
- `start-attempt-3/ATTEMPT_NOTE.md` hashes to `f5f2c7165eeed2476d9d74cc079231ffbc30698ec43a4946fcd0bd5bbcbd1255`. It keeps the attempt interrupted at A2, says A3 onward were not reached, and identifies exit 75 as inferred from product code rather than measured. It records the start wrapper's delayed exit 0 and the clean stop separately.
- `supervisor-fix/FIX_NOTE.md` hashes to `47e52b58c0709e4149fc3f30d0eca90ea2273f0948f5d6bc6db415b24cd7fb3c`. The new supervisor hashes to `5f5be30255ab7d9cb00f00ca860b2460c3f4683ab30717134ee004ca42df9e74`; the revised start script hashes to `e1d9a2d2d01c78726879fc7c7d4e969462d32ac5329e88c99abde53aa4636da0`.
- The handle probe uses the same `ProcessStartInfo` switch proposed for the two long-running children. Its log shows ShellExecute/hidden returning in about one second with exit 7 while the fake child remained alive, and the inherited-handle control waiting beyond 30 seconds until its fake child was stopped. The two recorded fake process IDs are not running at review time. The probe log does not itself record a post-cleanup process check; describe that limit accurately.
- The revised guide hashes to `7efab89acce3bb024687ec417fd5b2262148dca3b2cb583c0dad6ce868de6e7c`. A2's automatic redirect and two-minute limit match `SetupPage.tsx`. The real API restart wiring remains untested until a separately approved start and owner setup.

## Corrections before committing

1. **Exact counts:** `start-attempt-3/` has 15 files. With R24-R27 and one `PROGRESS.md`, Commit A is **20 paths**, not 19. `supervisor-fix/` has 10 files. With the three script/guide files, R28 and one `PROGRESS.md`, Commit B is **15 paths**, not 14. Stage A and B separately in that order and stop on any different count or path.
2. **Review the final `PROGRESS.md` entries:** both entries are still unwritten. Write and show the exact entry and staged blob hash for A before committing A; then show the exact new entry and staged blob hash for B before committing B. Keep the unrelated files and `Test-Data/` out.
3. **Make the hash record match the promise:** both notes currently show source hashes only while promising staged-blob hashes in the commit proposal and `PROGRESS.md`. Put the complete source and staged-blob hash table in each note or provide an immutable, explicit table with the final staged proposal. Record CRLF/LF differences as such, and check all committed blobs after each commit.
4. **Narrow one UI claim:** the guide status and `FIX_NOTE.md` say there is no “Go to sign in” button. In the normal A2 submit/restart flow, the page redirects to sign-in without a button; `SetupPage.tsx` does render that link in its separate `completed` and `error` states. Phrase the statement as specific to the A2 flow.
5. **Probe cleanup wording:** the handle probe calls `Stop-Process` on the two recorded fake children but does not log a post-stop check. Either add a read-only post-stop check with its time and result to the evidence, or say only that cleanup was requested and that the IDs were not running at review time.

Commit A may then preserve the interrupted attempt as evidence, followed by Commit B for the repair. Neither commit proves the real API restart. A fresh start, private token and walkthrough each remain outside this review.
