# ALV-N027 slice 8 — campaign 3 K2 stop review R18

Date: 2026-12-05
Decision: Campaign 3 remains **stopped** under frozen manifest revision 6. Authorize a separate, limited K3/K4 verification run on the same frozen tree. This ruling does not change K2's verdict or the manifest's U-072 stop rule.

## Evidence reviewed

- `s8-campaign-3/logs/K2.log` reports 2799 passed, 2 failed, 2801 total, across 207 files, exit 1. The failures are the recorded U-054 test at `MfaEnrollmentRequired.test.tsx:68:21`, with the missing “Set up an authenticator app” button error, and U-072 at `BackupRecoveryPage.test.tsx:127:25`, with “Found multiple elements with the text: /could NOT be delivered/”.
- Neither failing test file differs between `798c020` and frozen HEAD `239a417`. U-072 already appears in `UNASSIGNED_FINDINGS.md`. Matching its recorded signature does not establish the cause of this occurrence.
- Campaign progress records P1–P8, backend 339/339, walkthroughs 100/100, K1 exit 0 and KG 10/10 before the stop. The chain's `evidence.json` records PASS 44, FAIL 0, TRACKED_EXCEPTION 0 and SKIPPED_BLOCKED 0, exit 0, with requested and reported clocks injected. The agent reports residue `1 0 0` and unchanged tree and 72-file `Test-Data/` inventory checks between runs.
- K3 and K4 did not run. Campaigns 1, 2 and 3 remain separate records. U-096 remains open.

## Authorized supplemental run

1. Preserve all campaign 3 logs and chain evidence unchanged. Use a new output folder outside the repository and label the work **supplemental K3/K4**, not a continuation or a replacement campaign.
2. Before K3, between K3 and K4, and after K4, verify HEAD is `239a417`, the expected three working-tree entries only, all 72 `Test-Data/` paths and hashes against the frozen inventory, and database residue exactly `1 0 0`. Save these checks with the run logs.
3. Run the frozen K3 client build command alone, saving full output, exit status and elapsed time. Require exit 0 and its 2-minute cap.
4. If K3 passes, run the frozen K4 mocked Playwright command alone, saving full output, exit status and elapsed time. Require exactly 191 passed and 33 skipped, with the skipped test identities matching `K4_EXPECTED_SKIPS.txt` exactly, within its 2-minute cap.
5. Stop and report any failure, count or skip drift, cap breach, residue, tree or inventory change. Do not enable diagnostic capture or rerun K2 under this ruling.

If both supplemental checks pass, report them as separate evidence. Campaign 3 remains stopped at K2 and its full client suite remains **not green**. Whether the combined evidence is sufficient for slice 8 closure is a later review decision; no push, checkpoint or `Test-Data/` archive is authorized here.
