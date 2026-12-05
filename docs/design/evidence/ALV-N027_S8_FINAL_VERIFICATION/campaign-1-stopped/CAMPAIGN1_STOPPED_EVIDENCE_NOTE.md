# ALV-N027 slice 8 final verification campaign 1 (stopped) and the chain repair: evidence note

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:** campaign Go R05 (`f3b93c92…6ed1`), under the frozen manifest revision 4 (`9948e98b…0f09`, freeze commit `ab6ae04`, tree under test `3fd756d`); chain failure review R06 (`7518b2df…9e9c`); repair preparation review R07 (`b2e3f1a2…f457`).
- **Status:** campaign 1 **stopped** at the chain, under stop rule 1. It is kept as evidence and is **not** the slice 8 final record. Per R06 option (a), a full revised campaign under manifest revision 5, on the repaired test tree, will be the single final record.

## Campaign 1 results (`campaign.progress.txt`, `logs/`)

| Part | Result |
|---|---|
| P1–P8 pre-run checks | all passed (HEAD `ab6ae04`; four-file diff; three tree entries; `Test-Data/` 72 files rehashed; model check clean; 51316 and 51315 once each; residue 1 0 0; variables unset; wrapper self-check 7/7) |
| Backend build plus B1–B28 | **339/339**: every class exactly its pinned Total, Skipped 0 |
| Walkthroughs W1–W9 | **100/100** (13, 10, 8, 18, 7, 16, 2, 10, 16), nothing skipped |
| F-157 (W3) | valid record, 39 calls, slowest startup call 12 ms, slowest post-startup call 75 ms; none over 1,000 ms, so no rerun |
| CH chain | **stopped**: wrapper exit 1; `evidence.json` counts PASS 42, FAIL 1, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 1 (expected PASS 44 only). Case **3.13 failed**; case **3.14 was blocked** by it |
| K1, KG, K2, K3, K4 | **not run** |

- **Timing:** the stop came at 2,577 s, inside the 65-minute cap.
- **Tree and `Test-Data/`:** the tree check and the full `Test-Data/` rehash passed between every pair of runs.
- **Residue:** `1 0 0` at the stop.

## The chain failure and its cause

- **What failed:** case 3.13 (`chain/stage-3.spec.ts:197`) expected a heading named `/2026-01-15/`. Slice 8 shows the calendar day heading as `Thursday 01/15/2026`, through `dayLabel` → `formatDateOnly` (MDY by default).
- **Cause: a step 5 inventory gap.** The step 5 inventory searched only `src/alveara-client/e2e/`. The chain specs are in `src/alveara-client/chain/`, a folder the inventory never covered.

## The repair (test-only, three lines)

| File:line | Before | After |
|---|---|---|
| `chain/stage-3.spec.ts:197` | heading `/2026-01-15/` | heading `/01\/15\/2026/` |
| `chain/stage-3.spec.ts:211` | `"Week of 2026-01-12 to 2026-01-18"` | `"Week of 01/12/2026 to 01/18/2026"` |
| `chain/stage-1.spec.ts:171` | `getByText("1985-03-14")` count 0 | `getByText("03/14/1985")` count 0 |

- **Lines 197 and 211:** product sites `calendarLayout.dayLabel` and the "Week of" heading in `CalendarPage.tsx:173`.
- **Line 171:** a negative check. After sign-out, the date of birth must not be on screen. It passed in campaign 1, but no longer proved anything, because the screen never shows that ISO form any more. It now looks for the MDY form the header would actually show.

## Full spec inventory (R06, R07)

| Folder | Tracked spec files searched | Result |
|---|---|---|
| `e2e/` | **68** `*.spec.ts`. The earlier report said 64, which was a miscount; the searches used the glob `e2e/*.spec.ts`, and the searched set equals `git ls-files 'e2e/*.spec.ts'`, 68 files | covered in step 5; nothing new |
| `chain/` | 4 specs plus `stage3-support.ts` (5 files) | the three lines above; everything else is clock values, API fields, URLs or inputs (ISO stays) |
| `gate-a/` | 5 | no dates |
| `gate-c/` | 1 | one ISO date, as request input only |
| `gate-b/tablet-generated/` | 7, untracked | gitignored build output, copied from the `e2e` originals by `gate-b/make-tablet-specs.mjs`; regenerating picks up the step 5 and R06 fixes. Not in the campaign |

**Negative display checks** (count 0, `not.`, `=== 0`) across `e2e/`, `chain/` and the gate folders:
- `chain/stage-1:171` was the only weakened check; it is now fixed.
- `auth:738` is already correct (fixed under R14).
- `bulk-import:462` checks two dates of birth are absent from the import audit entries. That is server text read from the API, which stays ISO, so it remains valid.
- The rest involve no displayed date.

## Preserved records (in this folder)

| File | What | SHA-256 |
|---|---|---|
| `logs/` (41 files) | full output of P4, P8, BUILD, B1–B28, W1–W9, CH | listed below |
| `campaign.progress.txt` | the runner's progress record | in the table below |
| `chain-evidence.json` | the chain's verdict, run `65a5ee6f66ce44aa99ec437b6715403d`, byte-identical copy (no CR; committed blob equals the source) | in the table below |
| `chain-clock-mode.json` | requested and reported "injected". The working copy is byte-identical to the source (262 bytes, CRLF, source SHA-256 `5e7a7fdd27120a66…`). The **committed blob** has LF line endings (253 bytes), because the repository's `core.autocrlf=true` normalises CRLF; the content is otherwise identical | in the table below |
| `W3-reports-evidence.json` | the 39-call F-157 timing record, byte-identical copy (no CR; committed blob equals the source) | in the table below |
| `s8campaign.sh` | the campaign runner exactly as it ran | in the table below |

**Not copied, kept in place:**
- **The automatic failure trace.** The chain's own Playwright config retained it; no capture was enabled for this campaign. Path: `C:\.alvera-data\Test-Data\Temp\chain-output\65a5ee6f66ce44aa99ec437b6715403d\playwright-artifacts\stage-3-3-13-day-and-week--60020-wn-working-hours-are-marked-chromium\trace.zip`, 1,710,752 bytes, SHA-256 `2085f2045930d4e1f0c4a4f9ce7f5ebaac829e794691e6e149be746fad110f24`. It may contain screenshots of synthetic test data; it is not committed.
- **The rest of the chain run folder** (`C:\.alvera-data\…\65a5ee6f…\`) and the W1–W8 artifact folders in the scratchpad.

**Evidence scan:** no secrets and no patient data. The only matches are test titles and boolean flag names containing "password", and a build warning naming `TemporaryPasswordGeneratorTests`.

## Count (R08)

This folder holds **47 files**: 41 logs and six others (this note, `campaign.progress.txt`, `chain-evidence.json`, `chain-clock-mode.json`, `W3-reports-evidence.json`, `s8campaign.sh`). The commit holds **54 files**: these 47, the two specs, the four review records R05–R08 and PROGRESS.md.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified against the commit afterwards. Text files are stored with LF line endings (`core.autocrlf=true`), so a log's committed-blob hash can differ from its working-copy hash.

| File | Committed-blob SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/W3-reports-evidence.json` | `8f92dc0a319b0755ea6fd2d9ebf81ff8cec866c6930658f35ba494bd618c1b1f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/campaign.progress.txt` | `a881633beab9301123167664acdffdac5ecb47c08077e0566d1e6fcff3e45115` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/chain-clock-mode.json` | `60228661d692e467e284dd5fc3399f35a55485820d615963ca392115b63ddc8c` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/chain-evidence.json` | `d554ebfbe36df79ae6c7b9c46bcb2f672f601ca9aec5d4d403f9bc62e4d4a6d8` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B1.log` | `f29f79dcd5897f18b6b0d904e49bfa93084f921b711144b3b37dece54bad9063` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B10.log` | `fa04bf0849787ccd79822a3cb254699707002356ac60d1064609a4984d158429` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B11.log` | `2e9009e89b1c36d2b5a56d14d819318b116830bef6057b4cffaaa3029b69d1ae` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B12.log` | `8f4907722d10b2f01e4c99ad43f30ea0031a2e9616a6447ebf5cdda0fd73e795` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B13.log` | `55ca78864b8313563c568b3d86d309c94819f683282d7e8eee72f39f7c8bf6e2` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B14.log` | `d8ed45d229c1e8063b203249ca296812d5e08d8a6923ad9a7d2aed668571af9f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B15.log` | `0bf3258869a31eef578aa6851b4f94d899736af7d006ce62247f41a928cb9524` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B16.log` | `3b8e4ca8befcaba276de25d02964d8b515d3fcfb1877aa65ca52d66322999cbb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B17.log` | `e7c96fd9a7d7201963a3201c4f63c6fa08f01e7999b9ba204c159c08e18c67c4` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B18.log` | `19042d6acaef8859eed5a832d65ffbcc722e71c590691d50fe4accfc055078d9` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B19.log` | `da363fa80e84bef4758ef11e823e9f0a2bfe922123b5a12640926cad3267828a` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B2.log` | `2e0176beeddc95ba9d1c49cd30156fc3dd4dfc4f8f647d94df52ec4507301581` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B20.log` | `527b420e050e5d9e5b47a1de2b6a8fe68794bef0e5715db01c7e18f6b194bd14` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B21.log` | `fd5d6eba9cd01a66e7a2eb664dba60e72146c222ec1c6a7715464f58c4ddcf91` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B22.log` | `8b8f3f84d92a1b4442959ece7962193bf69833910387b14e558da3340a44d6d6` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B23.log` | `9468a7b5b0b53bc19d5f6b47bbf261f9f318e8d96f561e2d3783942c82c4ea2e` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B24.log` | `1e31cf8917cdce18c04932c90fc38939d64a213d949bcec18f63e8b0d986f982` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B25.log` | `d5653b5a85b9c7adfd3f479b9d05d8bb387a87c688970aad1cc077e79ebda897` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B26.log` | `b7b822464dcbcd1cb0c905e5ff8d26d077b9f243d87ba850e193070bfdcf2d9d` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B27.log` | `29a673dac12a035cd9a991a272b97919ba86c925f85cccc65418c446c1ec5deb` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B28.log` | `a9196a4fa6543e33224fe15a74b41e9610433435522e0d51190434a5b0559d8f` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B3.log` | `b2e4364daa852a086c5bc02d74d98c9de8ad1c216c5173be67f1a9d6e358e9fd` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B4.log` | `2fea8344e27c25cdcc841a772777b589ee9b5d7128de779bf31fc497f88d6680` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B5.log` | `da7b60938db890f650d428ff49a601336986bbcc441da9a617838d69dc6290be` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B6.log` | `ed9110749c75d0cb8379d746e53b7b779e91d1822c9ca712d3adc35ac61770ae` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B7.log` | `1cbe14d4c1bf1f8b0ea59566c6969cfca6e4c2fa59e9a2e83c871d5322b3c672` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B8.log` | `69746967f8ee067c7946ebb3c9502d6db0f136018a39c4020c89ebb58fe99746` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/B9.log` | `4287bf0937c00641c3f45769d4b93443901935bb273bd66b121c07adf9509962` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/BUILD.log` | `d5edc678ff0a43646955aeef1790c0d50565a32826edd28894e0b9c808557209` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/CH.log` | `79fa346fc312080513e29e02c461179de522a25be09c139388cde34fc5110d6a` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/P4.log` | `d590db898933ee91ab0d37445187aab59f22779e97468f15edd9a6f4d0a954f8` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/P8.log` | `880d4d08f743af401224ae58da1d19518065db70987505775ab41a8226616727` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W1.log` | `70f891f6fd28c33c46559def2c4af689a2721d1eff86a8d014cb143221279368` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W2.log` | `93ae6b084c1e0e7c53f2d1670e8623095265b9a97aabb6236068111669e48fde` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W3.log` | `5a6e013acd3bdaf7b7aa5be3c8df3dfc7ea9e742f0a2dea61b97873ad00db0cd` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W4.log` | `435ad9a8e977562e446008e83484941b8f71fe204a25081350071c43e400d297` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W5.log` | `75e705d48fa47fe8256c72d72d30f176a304ef6b254080f43cae67c6ab632b98` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W6.log` | `f2736251f0621ebcc8d0139dee35dd533a0df218480f18aa769476fd37cc0277` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W7.log` | `290274b9ca5d6ace7779063fc39e7ba7db6e0991c7ebdcc7730f743b617eeb6e` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W8.log` | `b831817839d6afc05ca2d73114b453dc1f7d80fcc62360b23ea74b24863e43ca` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/logs/W9.log` | `1165ac3d13ab712f99932db358d21111c7c7f02fd700d94201842e77a7e12650` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/s8campaign.sh` | `d06d7a17a82f3413cb5fc763d53990059fb2bed99e1c237c29855c896ff5632d` |
| `src/alveara-client/chain/stage-1.spec.ts` | `63d88084d33058e0362ac3b6e69d682f103d8fa79d20ad8c4f51d6d1249b8a0e` |
| `src/alveara-client/chain/stage-3.spec.ts` | `d5d53a78c27cb138dec9ba204311af464bad938c85ca338298064012b4353306` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-FINAL-CAMPAIGN-GO-R05 (`f3b93c92…6ed1`), S8-CHAIN-FAILURE-R06 (`7518b2df…9e9c`), S8-CHAIN-REPAIR-PREP-R07 (`b2e3f1a2…f457`), S8-CHAIN-REPAIR-COMMIT-R08 (`8bb50b90…41af`).

## Not done (not approved)

Manifest revision 5 and its freeze; the revised campaign (option (a)); push; checkpoint; the `Test-Data/` archive.
