# ALV-N027 owner walkthrough start attempt 3 evidence commit review R30

**Decision: APPROVE Commit A only**, using the exact 20 paths currently staged. This approval covers an evidence-only local commit for the interrupted start attempt and clean stop. It does not approve Commit B, another start, token issuance, push, or checkpoint.

## Staged review

- `git diff --cached --name-only` has exactly 20 paths: 15 files under `docs/design/evidence/ALV-N027_OWNER_WALKTHROUGH/start-attempt-3/`, four immutable review records R24–R27, and `PROGRESS.md`. No path under `src/` or `scripts/`, no unrelated execution-plan or ALV-N013 file, and no `Test-Data/` file is staged.
- The staged `PROGRESS.md` addition is the entry shown for this commit: attempt 3 reached Setup mode, the owner's walkthrough was interrupted at A2, A3 onward was not reached or passed, the stop was clean, and the API exit code was not measured. Its staged SHA-256 is `d5bb875296445d18a0481b828817c821f1859fe3ce15198db3c45a3ed4c7db6b`.
- The staged `ATTEMPT_NOTE.md` SHA-256 is `09a357dd885ea4cd01d1e8e4f1701ce265f4838afc85e44a7a2ce6cfb2ff022c`. Its 14 evidence-file rows were independently checked against both each working-copy source hash and each indexed blob hash. Every row matches, including the CR counts and LF-normalized stored copies. The note itself is the fifteenth evidence file.
- Staged R24, R25, R26 and R27 are byte-identical to their immutable originals. Their SHA-256 values are respectively `cf0064a1e2b38506c7eca5f76e02ff50b5ff3d8fde993566c0e6aa203db9e6e1`, `7332c0cd1ef170224913574302a767f4bfa8d816fc96b134087c1c75538e14fe`, `37575e6e56572532fae401d92f756212f1842ff7221aae518a211416990e7e10`, and `05bb1ac9c8680dd8c3965c4f5313cc22bdc5b71d16bf60be021f6688bcd780a5`.
- Spot checks of the staged `start.log`, `stop.log`, and `session.json.copy` support the note's account: Setup-mode ready, no token issued by the start script, exact process/database metadata, stop confirmation, and residue `1 0 0`. The session file contains no token field. Owner observations remain identified as owner-reported.

## Commit boundary

Commit exactly this staged set, then verify the commit's 20 paths and hashes against the staged values, and confirm the unrelated entries remain uncommitted. Do not bring the uncommitted supervisor, start-script or guide changes into Commit A. Present Commit B as its own final staged set, including its exact `PROGRESS.md` entry and hashes, for a separate review. The real API restart remains unproven and requires a later Go.
