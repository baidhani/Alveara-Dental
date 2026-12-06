# ALV-N027 BR-7 test and proposal commit review R04

**Decision:** Hold the six-file commit pending documentation corrections below. The test-only diff and proposed path scope are acceptable. No build, browser run, or manifest freeze is authorized.

**Hash correction:** The complete SHA-256 of R03 is `fb81c67008dee55e2ad4fd1d307b83bf35dbfb3cff949c202b8e2762d676decc`. The prior chat reply omitted `2d67`; the review file itself was correct and unchanged. This full value was recomputed from the file.

**Reviewed:** `ALV-N027_BR7_VERIFY_FIRST_PROPOSAL.md` revision 2, working-copy SHA-256 `d0f799e9316acb3a85aa63f03082cf23ad0abfedb15ee03ff52873d2dcfa1203`; matrix spec working-copy SHA-256 `174bf3dc4e8e4267169c1a9f5fcf950af0a3941bc01d4336f479014883c3465b`; `git diff` and `git status` on HEAD `4c971ad`.

## Corrections before staging

1. The proposal's tree line says “Nothing below changes product or test code.” Product code is unchanged, but the matrix **test** has the approved test-only edit. Say that explicitly.
2. The matrix section says the spec “was last changed in `ca1f459`” and “Not run since slice 4.” Identify those as **pre-repair historical facts**. The working spec now has the R02/R03 edit and has not yet been run after it. The risk section likewise must say it was unchanged since slice 4 **before this repair**.
3. In §3.1, “Location section ... loads after the tab” asserts an order that source alone does not prove. The Practice info and LocationPanel load independently. Say that the button may be absent while LocationPanel loads, which is the reason `count()` was weak.
4. The next-steps list still presents the read-only audit as future. Mark that audit done, with the test-only correction reviewed, while retaining the separate manifest and run gates.

The six proposed paths are the matrix spec, the revised proposal, review records R01–R03, and `PROGRESS.md`. Use explicit staging and verify exactly those six paths and staged blob hashes before committing. Keep the unrelated plan, N013 document, and `Test-Data/` out. After the documentation correction, present the new proposal hash and staged scope for the commit ruling.
