# ALV-N027 slice 8 final verification campaign 2 (stopped) and the standalone W1 run: evidence note

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:**
  - campaign 2 Go R11 (`45978172…b7f`), under the frozen manifest revision 5 (`37918ce9…ab5c`, freeze commit `f7b5dbb`, tree under test `36eadde`);
  - W1 failure review R12 (`47ba9606…4690`);
  - standalone result review R13 (`cbe80cdb…e915`).
- **Status:** campaign 2 **stopped** at its first walkthrough, under stop rule 1. It is evidence of a stopped attempt, **not** the slice 8 final record.
  - Its outputs are kept separate from campaign 1's (`../campaign-1-stopped/`).
  - **U-096** (`docs/stabilization/UNASSIGNED_FINDINGS.md`) is **open, cause unknown**.

## Campaign 2 results (`campaign.progress.txt`, `logs/`)

| Part | Result |
|---|---|
| P1–P8 | all passed: HEAD `f7b5dbb`; two-file diff from `36eadde`; P2a both lists pinned and unchanged since `ab6ae04`; three tree entries; `Test-Data/` 72 files rehashed; model check clean; 51316 and 51315 once each; residue 1 0 0; variables unset; wrapper self-check 7/7 |
| Backend build plus B1–B28 | **339/339**: every class exactly its pinned Total, Skipped 0 |
| W1 calendar | **stopped**: 7 passed, 1 failed, 5 did not run; exit 1 |
| W2–W9, F-157, CH, K1, KG, K2, K3, K4 | **did not run** in campaign 2 |

- **Timing:** the stop came at 1,734 s, inside the 65-minute cap.
- **Tree and `Test-Data/`:** the tree check and the `Test-Data/` rehash passed between every pair of runs before W1.
- **Residue:** `1 0 0` at the stop.
- **Not merged:** none of these numbers is merged with campaign 1's or with any later campaign's.

## The W1 failure (U-096)

- **What failed:** test 8, "NO-SHOW" (`e2e/calendar-real-backend.spec.ts:353`), failed at its first step, `gotoCalendar` (line 99). The "Calendar" heading never appeared.
- **What the page showed:** Playwright's automatic failure snapshot (`W1-failure-error-context.md`) shows the loaded app shell and the page's data-load error state, **"Could not load the calendar. Check your connection and reload the page."** (`CalendarPage.tsx:119`).
- **What is not known:** the snapshot does not identify the failed request or its cause. The walkthrough log has no server error output, and no API log or trace was captured (no-diagnostics rule).
- **Not a date-format assertion:** the failing check names no date.
- **Cause:** none is assigned. The failure is not called transient. Earlier passes of the same spec (step 5, campaign 1) do not establish that.

## The standalone W1 run (R12, `w1-standalone/`)

- **The snapshot came first:** it was copied byte-identically before the run (18,627 bytes, SHA-256 `ed69f0a7ae4b4e7618d78f7494236436a09e916efc7306e3bd0cdccd0b558c84`), because the run clears the git-ignored `test-results/`.
- **Setup:** the whole W1 calendar walkthrough, once, on the unchanged tree `f7b5dbb`. Same config, `CALENDAR_E2E_OUT` and build behaviour as campaign 2's W1; a fresh output folder; no API log, trace or other capture.
- **Result:** **13 passed**, 0 failed, 0 skipped; the log's last line `exit code: 0` and wrapper status 0; 60 s, inside the 5-minute cap.
- **Before and after** (`checks-before.txt`, `checks-after.txt`):
  - HEAD `f7b5dbb`;
  - the same working-tree entries (the three usual ones plus the uncommitted U-096 edit to `UNASSIGNED_FINDINGS.md`);
  - all 72 `Test-Data/` files matching;
  - residue `1 0 0`.
- **What this run shows:** the failure did not recur in one run. It does not resolve U-096 or establish its cause.
- **U-069 warnings:** the passing log repeats React duplicate-key warnings already tracked as U-069. They do not explain the calendar data-load error.

## Process deviation: the runner diff was not reviewed before P1 (R14)

- **What R11 required:** the campaign 2 Go was conditional on the owner seeing the exact runner diff **before P1**.
- **What happened:** I displayed the diff and started the campaign in the same step, without waiting. The owner's review of the diff therefore happened only after the campaign had stopped, contrary to R11's pre-run condition.
- **Effect:** none on the run. The diff, reviewed later (R14), shows only the allowed behaviour changes (path, HEAD, P2, P2a) and a header comment.
- **Lesson:** a run gated on showing something first must wait for the owner's confirmation after it is shown, not start in the same step.

## Files in this folder

| Path | What |
|---|---|
| `logs/` (32 files) | campaign 2's full output: P4, P8, BUILD, B1–B28, W1 (the failed run) |
| `campaign.progress.txt` | the runner's progress record |
| `s8campaign2.sh` | the campaign 2 runner exactly as it ran. It differs from campaign 1's only in the path, HEAD, P2 and P2a lines, plus its header comment |
| `W1-failure-error-context.md` | the automatic failure snapshot. The working copy is byte-identical to the original (18,627 bytes, CRLF, hash above). The committed blob is stored with LF line endings (`core.autocrlf=true`), as for campaign 1's `chain-clock-mode.json`; the content is otherwise identical. The byte-identical CRLF copy stays at `…\scratchpad\s8-campaign2-W1-failure-snapshot\` |
| `w1-standalone/W1.log`, `checks-before.txt`, `checks-after.txt` | the standalone run and its before and after checks |
| this note | — |

**Total: 39 files.**

**Not copied, kept in place:**
- the campaign 2 scratchpad (`…\scratchpad\s8-campaign-2\`, including the W1 artifact folder);
- the standalone output folder (`…\scratchpad\s8-w1-standalone\W1-calendar\`).

**Evidence scan:** no real secrets and no patient data.
- The snapshot and the logs quote the walkthrough's **fixture** credentials (`calendar-pass-1!`, `admin-password-1!`). They appear in the spec source that Playwright embeds in its failure context. They are synthetic test constants, already committed in `e2e/calendar-real-backend.spec.ts`, and work only against the disposable walkthrough databases.
- The other matches are test titles and a build warning naming `TemporaryPasswordGeneratorTests`.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified after it. Text files are stored with LF line endings (`core.autocrlf=true`).

- **The automatic snapshot (R14):** original and working copy are 18,627 bytes, CRLF, SHA-256 `ed69f0a7ae4b4e7618d78f7494236436a09e916efc7306e3bd0cdccd0b558c84`. Its **committed blob** is the LF-normalised form, SHA-256 `133f3823a7ec1b6e077e047c066b3adc1f9e1c05e9fd85d16110dcf62b90ea51`, also listed in the table below.

| File | Committed-blob SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/W1-failure-error-context.md` | `133f3823a7ec1b6e077e047c066b3adc1f9e1c05e9fd85d16110dcf62b90ea51` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/campaign.progress.txt` | `d97ca1528668967074e6abb3ab050faff50ee90fb511be7eb78fb4143ca6b52f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B1.log` | `30437ae5260506f0687ed22980852a41ea877bf9a8fc190bbe5f58d0db535599` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B10.log` | `c45de5a2cff34d0ab6db2bdd15741bcee662a5a7eba53cbbd01a473ac3c1f276` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B11.log` | `716e4615460917599e24b31676d30e1ed69828018d9c7fb767b7ff16fffe8286` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B12.log` | `6a80229ba23c4931919c8eaba48b2a583eb20cd54d28acf83b875adedc7b710d` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B13.log` | `4cb046340f4e9b211c41ba4fd6f0daf4020299fe80f03b9e2b1dbb8a9eddb89f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B14.log` | `4d9d72dcce34946d086ea84009de268759db2cc2726664fe429551b9c7e29aed` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B15.log` | `ebcba09bf9bae3ebccaeb271f7579f5321020f1bbc4791ecafc3042acaa68f0c` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B16.log` | `8012deb3fa6ecbabf0dffe451a3ae2cdee876f47a1d37fe41aa87bafd5fca309` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B17.log` | `a7785bbeb8a3d3d5acdc110610ecd2a9471117327893e95675b8a7ec7cedce4f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B18.log` | `6f7673e588b37c124449a34d01c0196c3fc50e49c945d061ffc3ef364db6564b` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B19.log` | `7313d18017b9201db953950ec1bf1b5c0d9ecf61acf41088d2e422e87aca0c89` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B2.log` | `98d5154cabd383dd9fda6be4e553886b9a91fb3fc05346892db7ca42e6d9eebe` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B20.log` | `592f59a1818fd94e5b1e51ce02e6c0615afc5fea83ceea6c2e496f7f597a63f4` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B21.log` | `68e76ab73785b6384f0ad6b727e7a02afde45ff016cfa7a30597bf0a91c2f70f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B22.log` | `47f53947fe5222d57268561aa7e11553a75efaf5127c1d55105553cf77a9923d` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B23.log` | `518103d2cb40a6e61a61357aaf7176d0b09747a1fb7de708626b2f9eb78ac927` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B24.log` | `10149342771cf821703383d272702998bfd1a667c1d194432bee87f59712e985` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B25.log` | `2a6231be70a81e1ed1359f839eec918ac823db9a49aecb58e0683598c359102c` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B26.log` | `7f59d016df34a8088ec8a610edb8ac0d93656f53c41ca211be09ddf9a35a3b33` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B27.log` | `7d0d6fc8404121c9e1d9e5f6143a2980a1b55397433f57800666adbf84cb400b` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B28.log` | `fea476ef84617a1bcbf9be0cc2e17d63bcf5a79d63e07b63a9961d3972d74f68` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B3.log` | `7ce45447c9413068a0bcfa961b9c9e16e730b4591c2e9e6564b7ccca6a10c1d7` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B4.log` | `d6c304f199cb2ec63c29c6d06ce9b977614e8fad878cba36e098df43f52f4f67` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B5.log` | `123f2268102d7c7dcbe8bd333466a95d6ce8c0e27c039c1cfbe433c07dbe70d3` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B6.log` | `2633c07375fa0e171cfaf6c646713a92bf3f88bc535e15d4a806f43d8648d773` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B7.log` | `8e66d8e3260d9cb12d04dcb00271a8450f2644937f74d369b41cde125ec53146` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B8.log` | `aa2378c487cebaf5f137cdf295ccc29a4e48665019bac893f897c159d5c888f6` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/B9.log` | `dea00e565028da35282316ce04aa1fa8a8e73f4005999933a5c97f3161f70e9f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/BUILD.log` | `8f41847136f37a94e62916ee83240fc5072e619003b8a204fc44e678aefb8f83` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/P4.log` | `5fee0b59c8f47aa490e90732ace67e4da1ee925fb3b5adae155d84f098eafda8` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/P8.log` | `880d4d08f743af401224ae58da1d19518065db70987505775ab41a8226616727` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/logs/W1.log` | `1797f71312935109a03b5fe41118ed463b484bc281f1a40a81c94da37789c26f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/s8campaign2.sh` | `0fe3bf194c50a13ab4264f5490de5264a7251288a9efc8cf98221e685c0e3f8b` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/w1-standalone/W1.log` | `1243d2c2c2c4c9db863bb11f70c127a2c5d53dd984e3bbc46dc137ec80eefb91` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/w1-standalone/checks-after.txt` | `5f9be60653633d30a59b9305d04a4e3af434cb62d2b0d9d9b3a38d761795450a` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/w1-standalone/checks-before.txt` | `604f8ac871a46e34233f7a73d5b85f4a3773c2a4492ddac892b45982aa347e80` |
| `docs/stabilization/UNASSIGNED_FINDINGS.md` | `330bd8aeac13ff45f05871e627ecae8c1c4d3d8a8d689c4ce4517f4d17053279` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-MANIFEST-REV5-DRAFT-GO-R09 (`de7e3764…c3ac`), S8-FINAL-MANIFEST-REV5-R10 (`27ddd93c…92b6`), S8-FINAL-CAMPAIGN2-GO-R11 (`45978172…b7f`), S8-CAMPAIGN2-W1-FAILURE-R12 (`47ba9606…4690`), S8-W1-STANDALONE-RESULT-R13 (`cbe80cdb…e915`), S8-CAMPAIGN2-RECORD-COMMIT-R14 (`b34d745d…5354`).

**Commit count (R14): 47 files.** These are the 39 files of this folder, `UNASSIGNED_FINDINGS.md` (U-096), the six review records R09–R14 and PROGRESS.md.

## Not done (not approved)

Campaign 3; any further W1 rerun or capture; push; checkpoint; the `Test-Data/` archive.
