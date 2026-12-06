# ALV-N027 slice 8 final verification campaign 3 (stopped at K2): evidence note

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:** campaign 3 Go R17 (`470c1af1…ec91`), under the frozen manifest revision 6 (`91c4892b…4576`, freeze commit `239a417`, tree under test `ad5081b`); K2 stop review R18 (`c0da38b4…de0`); supplemental results review R19 (`581006b4…c736`).
- **Status:** campaign 3 **stopped at K2**, under stop rule 1: U-072 occurred, and the frozen manifest does not accept it as known.
  - Its client suite result, **2799/2801, is not green**.
  - This record stands alone. It is not merged with campaigns 1 and 2 (`../campaign-1-stopped/`, `../campaign-2-stopped/`) or with the separate supplemental K3/K4 run (`../supplemental-k3k4/`).

## Results (`campaign.progress.txt`, `logs/`)

| Part | Result |
|---|---|
| P1–P8 | all passed: HEAD `239a417`; two-file diff from `ad5081b`; P2a both lists pinned and unchanged since `ab6ae04`; three tree entries; `Test-Data/` 72 files rehashed; model check clean; 51316 and 51315 once each; residue 1 0 0; variables unset; wrapper self-check 7/7 |
| Backend build plus B1–B28 | **339/339**: every class exactly its pinned Total, Skipped 0 |
| Walkthroughs W1–W9 | **100/100** (13, 10, 8, 18, 7, 16, 2, 10, 16), nothing skipped. W1 calendar passed 13/13; U-096 did not recur (it stays open, cause unknown) |
| F-157 (W3) | valid record, 39 calls, slowest 102 ms; none over 1,000 ms, so no rerun |
| CH chain | exit 0. `chain-evidence.json` gives stage 0, FRESH, exitCode 0, counts exactly PASS 44, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0. `chain-clock-mode.json` gives requested and reported both "injected". Run `ca0857d687674877a265ca38d1424176`. No failure, so no automatic trace was retained |
| K1 type check | exit 0 |
| KG guard and hook check | 10/10 |
| **K2 full client suite** | **2799/2801, NOT GREEN; stopped.** 207 files (2 failed, 205 passed); exit 1; 223 s |
| K3, K4 | did not run in campaign 3 (see the separate supplemental record) |

- **Timing:** the stop came at 2,843 s, inside the 65-minute cap.
- **Tree and `Test-Data/`:** the tree check and the full `Test-Data/` rehash passed between every pair of runs.
- **Residue:** `1 0 0` at the stop.

## The two K2 failures

1. **U-054, its recorded signature:** `src/app/MfaEnrollmentRequired.test.tsx`, test "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page", at line 68 (`:68:21`), with `Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`.
2. **U-072, its recorded signature:** `src/pages/BackupRecoveryPage.test.tsx`, test "makes notification delivery testable and shows a broken channel as a failure", at line 127 (`:127:25`), with `Found multiple elements with the text: /could NOT be delivered/`.
   - Under the frozen manifest, a U-072 occurrence stops the campaign. Matching its recorded signature does **not** establish the cause of this occurrence (R18).

- **Unchanged files:** neither failing test file differs between `798c020` (the pre-slice tree) and `239a417` (R18).
- **No retry:** no diagnostic capture was made, and K2 was not rerun.

## Files in this folder

| Path | What |
|---|---|
| `logs/` (44 files) | full output: P4, P8, BUILD, B1–B28, W1–W9, CH, K1, KG, K2 |
| `campaign.progress.txt` | the runner's progress record |
| `s8campaign3.sh` | the campaign 3 runner exactly as it ran (SHA-256 `bad59382…0667`; its diff from campaign 2's runner was reviewed before P1, R17) |
| `chain-evidence.json` | the chain's verdict; byte-identical copy (no CR; the committed blob equals the source) |
| `chain-clock-mode.json` | the clock modes. The working copy is byte-identical to the source (CRLF); the committed blob is stored with LF (`core.autocrlf=true`), and the content is otherwise identical |
| `W3-reports-evidence.json` | the 39-call F-157 timing record; byte-identical copy |
| this note | — |

**Total: 50 files.**

**Not copied, kept in place:**
- the chain run folder `C:\.alvera-data\Test-Data\Temp\chain-output\ca0857d687674877a265ca38d1424176\`;
- the W1–W8 artifact folders in `…\scratchpad\s8-campaign-3\`.

**Evidence scan:** no secrets and no patient data. The only matches are test titles naming the password field.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified after it. Text files with CRLF are stored with LF (`core.autocrlf=true`), so their committed-blob hashes can differ from the working-copy and source hashes.

- **`chain-clock-mode.json` (R20 condition 4):** source and working copy SHA-256 `5e7a7fdd27120a6680d73259671f8cf9451bdd6aa05fd72e4d6a06744d1d85e0` (CRLF); committed blob `60228661d692e467e284dd5fc3399f35a55485820d615963ca392115b63ddc8c` (LF). The content is otherwise identical.
- **Logs:** the 41 logs that contain CRs are stored with LF. Their source copies in `…\scratchpad\s8-campaign-3\logs\` are kept unchanged.
- **Review records,** committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-CAMPAIGN3-DRAFT-GO-R15 (`2b62eafb…097f`), S8-FINAL-MANIFEST-REV6-R16 (`ed7ad717…5c3e`), S8-FINAL-CAMPAIGN3-GO-R17 (`470c1af1…ec91`), S8-CAMPAIGN3-K2-STOP-R18 (`c0da38b4…c0de0`).
- **Commit count (R20): 55 files.** These are the 50 files of this folder, the four review records and PROGRESS.md.

| File | Committed-blob SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/W3-reports-evidence.json` | `4a66902316bd99956102fd3f4b050ed727bce8cfa934fcf35f9e0adf7abfb2cf` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/campaign.progress.txt` | `0c7c7ee600a0824da278664fca01bafc1812b827d81cf128123198bd1a1072a4` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/chain-clock-mode.json` | `60228661d692e467e284dd5fc3399f35a55485820d615963ca392115b63ddc8c` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/chain-evidence.json` | `2e9541f90db26504d444243a581fe0e92ecb1c198b9ba57b2e931962bd85eb93` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B1.log` | `c3cadd54a4eab11d169c888eca56110a676c3229cfc83a6471f775dbf6499eda` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B10.log` | `29d8f3ad94b9183067ad3846a56a4125de9633afc68c41d586cbb035229cb478` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B11.log` | `c28f956e50b2eace1fe75f8b9576ac76664c8742008a3f62c240d9962c22c296` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B12.log` | `c65c078f70fd1c85e2da84801885ebe588137d61fd4924feb01287fcc71f1927` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B13.log` | `36ee9cfb6db966d8ec6d34879bfb74e31300432ca36788d5c657ffd7dcfe8276` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B14.log` | `8f6110d2d05b707b4ee5c8f15707c840e7d1d255a4b527eb6c74a5973ddb91eb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B15.log` | `20efb8da0cfe6aaa4ea99fda0741ca4ab40dc0fc66985d0b424cab3363b4dc09` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B16.log` | `899dd99b7e6a001e6c5640f3844cb2b43e8d9b12601031f7bdf30b7cfaaabffe` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B17.log` | `a0ee059653f04fc39005cb66ac0ffc4911f9be83fae38ed7a30e6e41a99c5529` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B18.log` | `53ffa386c8d1bc8d8811cb09c5010c457813789e7ab2fedf616f8260b819b03d` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B19.log` | `7e8620bb564ab43b5d4e3503aa5e0a796a5ab0e0206834dd9c5ee8401e582448` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B2.log` | `5884c6712e6cc8aad9acf6a05c24bd52b54a48d607d086bbfcd884f8e52701bb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B20.log` | `80c0c07754fb7802d73ebc2abc56d81bcf69dc0babbc4d80c0afed2c09f6e0c6` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B21.log` | `b47e2e99f9221d9a6c54ca6a7f29b25b358b69db9fc572d527349d9a5129995f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B22.log` | `d9c4cd3dcc512dbc0fee725c62a757789d1d32885208a4b0af869059da3caadc` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B23.log` | `e0ec6c3eb51d4f653c6c166512f6c151801eeae7760868031e24c0dac50feae3` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B24.log` | `f5281746ed184f11bf0629c77bc79ca6c8b5fd555efe57cd759ddd4e7ce98dee` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B25.log` | `19c52137966fbcd58e23f480b70b624e501f0aece57bb5d16e523ad0384b2332` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B26.log` | `d3a80c7f3d839db0f9c14e8199bfa7da6fbe322a98b73689ccf767cdc85c476e` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B27.log` | `486493393470205d85fb746af7874adf792d644ba01ebed36ddb9d71c6083e0a` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B28.log` | `570482d86f7256c86bd5363ab378d82142458fb665b2e8d106753e3e284b59a7` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B3.log` | `a2782e2babeedc2aeeba22ab7b649dea8104d7e98e83117b6626314748af82f4` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B4.log` | `292f8bab69ceeb891479ad60a415ba6ba5d24edcb1318a5d6dfd9f9e090ea50a` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B5.log` | `355ddd10abefbe107565a7e61ed28e61f22386db0cb3962972b5bab71aab5104` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B6.log` | `a2e0fa5a5f920b773f144a4db6fa168446c84bd1a4aff77e6de0b8919cb81dfb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B7.log` | `0b5c760c8c25a41c772f3bfae99a7208345162468ac55ea35a145ad717cd7782` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B8.log` | `a41db2b501756c2157779020329d0929e5ef2527d78202d5bda559ecf4a37048` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/B9.log` | `efc6f4bb43affb5ea08bc20bbdcca9c4ee5e46e6cc56a829284405bd7ef8c83e` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/BUILD.log` | `eaac9648a9dd9df1cdd303591bde6c2edd33156f81eea8454ba6a24f84b2b98c` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/CH.log` | `21dc91ca7b82a4df764fb426cf041ec8355944dfa503695bcbf9694620242fbb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/K1.log` | `2ff8baaa280d18156b9f10f7177d668a4e9783bec81320af89575078bd2a4c11` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/K2.log` | `c8f1fa3fa89a9f52fb21e4631ae258eff7df71ec74fce023c691ad0084b21362` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/KG.log` | `7547214bf0c52dc7e910797a9413b3c8d73958b8cdbe5585033f2a54d12891c8` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/P4.log` | `6ff4358cd8ef5e8356ed21bd7b7173c06554fd1f610abdde045ab81fd39120c4` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/P8.log` | `880d4d08f743af401224ae58da1d19518065db70987505775ab41a8226616727` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W1.log` | `076a27b75e845105e2593eeda61f416ef5a41868d5c35a26607878d1f79f52d2` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W2.log` | `10efaa48110ee764d5d7b408fdaa1fe952b4cb0c57c834158b737f2b6b71a198` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W3.log` | `b46f4fc70fa0a3efd6f37fcd5629a4fb421d918539b80e5e9206c1f5159b523a` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W4.log` | `f11513ea076314478c6b5a0c48db1c60f5218c3b8be3514ab92a17009ffb7b06` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W5.log` | `e4e4fecb56bb0a899798105d825a23d85612d23d7e6a06d02174c52081563222` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W6.log` | `523ffd66e1588a38673c4f2d6633a3863055647c49572236547810c9d676facb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W7.log` | `883d7cbdb34a291918f013a778bf19c58d7cfed0448a743cfdb4e33b4e986ece` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W8.log` | `721ba807e38fb02949a34100fd69b547b6dfd03e1c7cd99caafd2f468a52141f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/logs/W9.log` | `ed40e4724f4517f3d7f6abd3057e636affffc9feca41d143440cf1ad8acf2df3` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-3-stopped/s8campaign3.sh` | `bad59382863f330ff7083a96df2886a8d559b14917426a7bb042666dbafd0667` |
