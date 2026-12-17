# ALV-N028 Stage 1 freeze record, revision 2 (after the authorized react-router exception)

**The candidate is the commit that adds this file.** Its parent is `9dc14dfdd42c5a08192c090aa9cc0bd4a8c3d348`. This record does not name its own hash. Each Stage 2 window records, in `window.json` and the `E<n>` report, the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `ebbaef5a6a5b36a1559c19c7877b02d09a6f07b0`. That freeze record (`FREEZE_RECORD.md`, committed blob sha256 `ff57559a3558e522f58c5d4c855d86291a6965b9f0cdebc99ebf2fa612dbccb8`) is kept unchanged. The record of its failed Window 1 (run `20261214-102859-w1-825a1ac5`, stopped at P-2) is also kept, outside git.
- **Authority:** owner Option A, 2026-12-14. Record: `RR_UPGRADE_RECORD.md`, blob sha256 `998ab105f33bb7d8c7cb12f134dd186d0392f3c15b0c53e5628718f60f2f2d0e`.
- **Unchanged:** every acceptance criterion, the plan, and every expectation except `environment.json`. P-2 is not weakened. The window is not resumed: Window 1 starts again from E1.
- **Not authorized by this record:** any Stage 2 window (each needs the owner's Go), release, or push. ALV-N028 stays PLANNED.
- **Session:** CC-20261123-q4vn. Hashes are of committed blobs.

## 1. Approved product diff

- `git diff --quiet 9e580f1 9dc14dfdd42c5a08192c090aa9cc0bd4a8c3d348 -- <productPaths> ':(exclude)src/alveara-client/package.json' ':(exclude)src/alveara-client/package-lock.json'` exits 0. Every product path except the two authorized files is byte-equal to the preflight implementation.
- **Authorized exception** (commit `db87782a362bd3bc5d9ea8c75803d034f4de2c8e`): react-router and react-router-dom 7.18.4 to 7.18.7, which fixes GHSA-2rq8-3rm6-2w8f and GHSA-qhgm-jj2j-75wj.
  - `package.json` sha256 `fe98dadc8e9c72b537509e840da8ea4dfebdebcc6fdcde6d07af431b34325532`.
  - `package-lock.json` sha256 `c95ffdffc454d8aa94d86be7de14c6b9c7b036331fcae341fee07852a19bcb05`.
  - The environment check (S2-E) enforces both values.
- **Every other change** since `9e580f1` (221 paths in total, including the two exception files) is under an allowed prefix. These are tests, tooling and records.

## 2. Pinned inputs

`node scripts/stage2/CheckEnvironment.mjs --candidate 9dc14dfdd42c5a08192c090aa9cc0bd4a8c3d348 --pins docs/design/evidence/ALV-N028/stage1/expectations/environment.json` gave **PASS 32 of 32**. These are the 30 earlier checks plus the two exception checks. The result is at `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\rr-upgrade\envcheck\result-parent-9dc14df.json`.

- **Unchanged from `FREEZE_RECORD.md` section 2:** the versions, browsers (Edge 159.0.4402.55, Chrome 158.0.8127.108), SQL Server, OS, PDF engine, register (22 CLOSED), chain manifest, ledger and ports.
- **Changed:**
  - `expectations/environment.json` sha256 `9f23870a1ce65a96cff2caa82197885154675c61a0e25a3510806b5f5eab5744`; the earlier value was `dbdc62a6…`.
  - Contract `docs/design/ALV-N028_STAGE1_CONTRACT.md` sha256 `9adc9ecc6f253e3cd73e9a5e134b7f35d1242d74d6406848dd8d421ab6ed5af3`. Only section 1.1 changed, to record the exception.

## 3. Checks on the parent

- Coverage `--check`: **coverage map current**.
- Plan `--check`: **PASS plan current: 133 steps**.
- Stage 2 tooling tests: 20 of 20 passed.
- Client checks on the upgraded lockfile:
  - P-2 command: 0 vulnerabilities.
  - `tsc -b`: exit 0.
  - vitest: 3,006 of 3,006 passed.
  - `vite build`: exit 0.
  - oxlint: 0 errors.
  - Routing tests: 9 files and 42 tests passed.

## 4. Plan and expectations (sha256 of committed blobs)

| File | sha256 |
|---|---|
| `expectations/B.json` | `4ce89c0c1fbb95ca1f51cb55afadac78ed7a0b2f87a44abf988cfaedd80b9300` |
| `expectations/C-5.json` | `440744aee27c8671a80583f21999e6379fe8c329cca99616b77ffe6d4a717b12` |
| `expectations/F-chrome-W04.json` | `4bf312dcdf86317157822b87d1957c9ad135646a99450b97f93078965a67ebf4` |
| `expectations/F-chrome-W11.json` | `588d752b762deaf1589f813012e6f9b37e6439382983e5eb70b735e3f8a93eb2` |
| `expectations/F-chrome-W26.json` | `ebe645e8c8ebaf52f47c1df3739c4748963ffa2ab0d6a94bb783d7725bc79dda` |
| `expectations/F-chrome-W32.json` | `e02e6407bc469e136c5049f20f5e3c8d2422a02cdd1251f979b888954cc025c6` |
| `expectations/F-chrome.json` | `a942872dd580652678f9757b63a41379c42d7ff587aa7431fc1fa3152adfe0f2` |
| `expectations/F-firefox-W04.json` | `fe9a3da4d2962658f5a846edcde12a6292061237b9d071f0e85799093e7df880` |
| `expectations/F-firefox-W08.json` | `904432fb63ad7a0b7d909fddc49e0c7683e802936cacf63294c2b9f879972f08` |
| `expectations/F-firefox-W11.json` | `e10ececec841e7b5791eb59e2a2e9d4619ed9325d7a0fe4e38a996f580a3d640` |
| `expectations/F-firefox-W20.json` | `b18f5f0ea0dce709c8aa02f3cc53f1b96d908007e4baf3d4fd453e253c753e0f` |
| `expectations/F-firefox-W26.json` | `44c9e1aef9a3e53a5b491a863f975c539cfc93da1ef7cbf38c564866762301e4` |
| `expectations/F-firefox-W30.json` | `37730f83561e1b4e131f490bfdee9c727285771afeb4aebdba7a06e1e9959649` |
| `expectations/F-firefox-W31.json` | `aa09353b62908b1e08ff1249c4f86553fe19a432f8b218e2dc87a47f07783e81` |
| `expectations/F-firefox-W32.json` | `d493ead33866da3e324f1ee63080d82c1c42f894d823345a8e84a93ec452564a` |
| `expectations/F-firefox-W46.json` | `18bfe5c685c3fe59875640ab3369b79b6654202e24db762c7c1cff3682cf1e28` |
| `expectations/F-firefox-W54.json` | `0fadf852078575106be72b32880731d5269a17f552325d2049ec1ed54737259c` |
| `expectations/F-firefox.json` | `b77697cbe6ead7e80db183f55aae20dafe7d6d4445e2d08bb640b09f5aad63c1` |
| `expectations/F-msedge-W04.json` | `cdec272f8d72fd04e944882cafe0899f9f0986df2b8472470b69bea6daf1284b` |
| `expectations/F-msedge-W08.json` | `286d956c8180816c9470b40d1b9a770772f1ed4dddb6dd35447787d4d875c3eb` |
| `expectations/F-msedge-W11.json` | `342ff51e36ef4fa17c60aa1af1f783852c19763c0f782102eca19577ef6e3a3c` |
| `expectations/F-msedge-W20.json` | `d3bdfcc98c083640fc351666b4da9e5bc831e7e14732f550a2ddf330c8ba3508` |
| `expectations/F-msedge-W26.json` | `39ea7458024dc0a8c1322b31f8380e6e637e5eab6849f617e7363b40afab7adb` |
| `expectations/F-msedge-W30.json` | `0a8187aab04303a0ae9fa839f6030284dd6594d0f087aae87c464dd36ecc75b5` |
| `expectations/F-msedge-W31.json` | `3e0bf641445ab1ed2b1691ae555e89a07fdd4c0cab2e81f5959f42ddc19f1805` |
| `expectations/F-msedge-W32.json` | `0ef608050730afc96b3b3ed21c68c9196d3baa8638f6d26d54499cac7e788408` |
| `expectations/F-msedge-W46.json` | `28c05a7f0232f48e7e09c4c26e7c660d66f5c08ffb74524c0ff34c63e984d26c` |
| `expectations/F-msedge-W54.json` | `0657c72416a8de1ce54010331c46606aee6ef594dcaef4501d21f860680f0e20` |
| `expectations/F-msedge.json` | `ffbd10542273d0e51339a2136a0ab7ca54d7dabcdce5f2dafe04a59e23c70d5d` |
| `expectations/G-rehearsal.json` | `f2342d9a37a84a879471968a96bed6cb732006b33e5dc345b27c185b3d97c9fe` |
| `expectations/M.json` | `2dfe6e5e0dc28d8ce9ef884f0e060bb536ed1ae553494dd0142e654af57f32c0` |
| `expectations/R-1.json` | `29d2b5414f13e8e6dbaebe9969f4c52948eef118a7b704641353dfb6c098ef18` |
| `expectations/R-2.json` | `ca55183163cb450b191edf8b27eca7a8e584ea1146276def0e0865e6f02a2f42` |
| `expectations/R-5.json` | `85938c2e4a1deb39f6b97563ce5360ed6c3105f5e7321be8b1b89d11eb3ab723` |
| `expectations/V-1.json` | `b4349ff47d7cce3cb5c59023168fd15cd4b8dea5448660399e79e096a16909bd` |
| `expectations/V-2.json` | `04bb8d4377ed0c48ee520d7ce686cba44bc17b6ff61f0476c3477daa784c491a` |
| `expectations/W01.json` | `f629b5043e85bb9731014d331d96c27571862c262a4ab466ce70692303e769fd` |
| `expectations/W02.json` | `d252fbd5ca7ed0b6b58feaf8512540006854106586c87b3d1b5a0c56a56455ab` |
| `expectations/W03.json` | `6d29d33920bfe8877c9f184422045595f84c8a537de09ac22d1f58841203e26e` |
| `expectations/W04.json` | `25d14b27548cec71652b216cb09b15a5500fe3c5f0d4862387b52618b281fa63` |
| `expectations/W05.json` | `9aa82c5e38d714bc640ab9248492021ae3c416a436607a0a47a5122e75c5574a` |
| `expectations/W06.json` | `793a083d37a41e91c7be8647f77ff70876d01915440b4813050673f4640d171d` |
| `expectations/W07.json` | `7c91ba97ff59738feb4cd70d94916e3fd8b57b9df16884361c587c1ebe38547f` |
| `expectations/W08.json` | `c2ee381e60b72ba978eb7fc8e793a03a0fd907e4e261e8f4eb3dfc83894e36f0` |
| `expectations/W09.json` | `57baaba60278ac6bdaa8346236e4e6836c64b872c7999fdc531357dd56665b41` |
| `expectations/W10.json` | `4edd7e6632c61ff0166420d8760415eb05e38e919e8eea7fa6eff8234fbc5444` |
| `expectations/W11.json` | `6be150ae0d84d2775f2f6a31570c56297157889bc5caeda54ece421f42922da5` |
| `expectations/W12.json` | `ef023f1a360687cf647f6738d2f614206c00d6e922a4fbf023e3c71eb4d6466b` |
| `expectations/W13.json` | `df16195858f88ab3b0990743301df95cab872dc23bc76005fa0a86a6959be88e` |
| `expectations/W14.json` | `f427fa7e71b209088dfea948412c88a4f20ebca98b67f9b00f62a0a6482b945f` |
| `expectations/W15.json` | `c67a15cf7b412b5ec6babe401178eaa14fb14d23432c6e3effe4339820345dea` |
| `expectations/W16.json` | `aac239911fae0ea7d7f63efdfadbc12a87e1454a5180588f4a86aadeccdf8768` |
| `expectations/W17.json` | `3bb45af4dec10f77df7c511e1f072bfc9169f4184ed6acbfccb04e6895b447cb` |
| `expectations/W18.json` | `1dc09cbd418c4a5d84ee70e12f2d9ca5a8070339c30cab2c7dab09adee9cc9f9` |
| `expectations/W19.json` | `f163e74ba07d9d25e75d632b955480879f55060ad0f7e6a4598c3c9e78e3dfc6` |
| `expectations/W20.json` | `7196a43661a13ac12eb0b7ce8bbea5cfe607c8486ded1161cf9328526e465ef5` |
| `expectations/W21.json` | `249f7ae39f5cc8822926e6c552f30b2af12abd891e21d7006be0145f0bf0fa87` |
| `expectations/W22.json` | `ca3ec82a19462fc9203de1bcd245ac37c7491936cea508e9d822bac029afc22c` |
| `expectations/W23.json` | `cbb514775d01f90b671db9fd513adcbdd96bd9e309166011c9c723408ed12045` |
| `expectations/W24.json` | `008aada515722f83f75c26465d1371e399b0a2de095059bfc4160ed6dfec64c4` |
| `expectations/W25.json` | `54f217c3491d42441317dd3091b740d9959ce793ac9070c08299643ceb661419` |
| `expectations/W26.json` | `e0c840aef419f85738ab85b3828c77538bf63b578ea674017bdf82f0ce99f21b` |
| `expectations/W27.json` | `05b9820653b16f25aff42735fbd2e52bdcb574097c421eda19e521eb97d48b0b` |
| `expectations/W28.json` | `4f480658e395315f263783ae7e3ab1b953b0b6cf55a905a0a97802c8b8bacbca` |
| `expectations/W29.json` | `422ac8dc0272be5ae202f3be8d84d1e6476efe85b4dab8f82f26a9df7e69031d` |
| `expectations/W30.json` | `59a250185c81021f5a44ed9d96f7f0d5773cf1980374dd05d2b7216d20b96d94` |
| `expectations/W31.json` | `1424f0786f5a889cb980eed2c40ed00c936a76bafc08ddea0da09af242f3df85` |
| `expectations/W32.json` | `cf319266090a43e6a63680e0c86d9253784b7410ef9f5122cb296bcfc06d579b` |
| `expectations/W33.json` | `d556c7b405281c21b5ff042245b11ec27d8c2542612a59148243c83d85697437` |
| `expectations/W34.json` | `84ac6c8b75ca5e76d1de82c9c02ef7c7d8c6dd5e68082687d8f50f713df2c87d` |
| `expectations/W35.json` | `deb5267a41025508b69408c7dd6d69344855260c4b21bbdfc1263f57f528b556` |
| `expectations/W36.json` | `ad679b8bf4d305b0eda08deae7117f617bd5b8cfc08cc886733ab12b024d4bde` |
| `expectations/W37.json` | `6f851e19d3004f45b18b8391291b03594ec004309b96b68c8109cf9fe96f60c8` |
| `expectations/W38.json` | `690bb997ebbdbcbf44d07d59b59058d0af1bc10af4d9c46a552f9c9fe048b467` |
| `expectations/W39.json` | `98b2437bc47a2b9b5b58908a4edf6c84ead7fe9b623ee02ac2d41285eb947ed2` |
| `expectations/W40.json` | `5e7aa0a243c53aca44c0d5dfe61513cf95d5801ea6c09e408a63a38f27f1dde4` |
| `expectations/W41.json` | `c26d16fc9c41ee3f8a3aafa2b2ed0fe7065b52d5bd1b20146a8f2d34712736f7` |
| `expectations/W42.json` | `6859f8630b4183e7bdf39b990b1125cc4b9c06ee72945211a558ddcd7feb2f6e` |
| `expectations/W43.json` | `5f8bc4f7b119ec4f18e9704941421f5ae3d4be476e576bfe3e332ed93b2b0285` |
| `expectations/W44.json` | `1daaa83f96e32047c630b084bd7d61f678e1f413857817ae44d73e9555e078e2` |
| `expectations/W45.json` | `3f89f67bd80ffd3bc1a7b2e901edb5dc7d4fb9575a9ff349e2009d6c165758d0` |
| `expectations/W46.json` | `42d84f722dd2239b8c4621b7e11583bb9f9de50733cf40ddf8200f30e56a9fa1` |
| `expectations/W47.json` | `783832b828a73d087f53dde378eee469837c8b9ffc3c76e5fe6c4cfc8861c4b5` |
| `expectations/W48.json` | `b6599eed792f7253c842915991acfb0fd56fccbd04e6368114b3b5b390ddff6f` |
| `expectations/W49.json` | `f8eb35933fe785d101fd57172e7fccd033946538ca4c860c22e14ed65a0421c9` |
| `expectations/W50.json` | `a3c5e0ff38cf6ec5074f834703202c3d1976430176296e393f5dcf58b5b20238` |
| `expectations/W51.json` | `ea6a0a88f185fc9d788cbc5bc53f97914e987f3f91a073387eb495211695de70` |
| `expectations/W52.json` | `de0f023bfa7fe6f95332ff667eea24e272a31976e2ae6e877165395e17c8ba93` |
| `expectations/W53.json` | `a9c121edc47e204e68e97c1fe85a7491d5d71740f8cc25e9111a62bf1724af14` |
| `expectations/W54.json` | `8abcadd2f07cf96a83b24fc2c49c67d4a2fff2045392796579c950b14a8f9d75` |
| `expectations/W55.json` | `5325b9773bb0f928cc266e01a40e8697a708b3938fd75a256cda90f51d70ee0c` |
| `expectations/W56.json` | `caa067b06facd37e546b432032e038a8dbb007dd9c180e6502fa20cad0a535a3` |
| `expectations/W57.json` | `7c1c3972a7be5b919479339b46b81545301c421f0546079bde071149888f7eb2` |
| `expectations/W58.json` | `35d7c18153ffa7fceef6bcc42f646fd11068e1bbfb21c9eb5154d8a286bac34a` |
| `expectations/W59.json` | `30507b27206cc681161a446cd5afba9c39023d5b76a0f390a61efdd0e3d26dd3` |
| `expectations/W60.json` | `7c13f5e54f4af4c39065b68649202c11c556f0a4504693b07dba57d5746168f5` |
| `expectations/W61.json` | `ca05acbefe25269baaeb6441088ede1acdcac30459d66ec1840f30af64ce00d8` |
| `expectations/W62.json` | `8db67da001da73c154bfa1f3f1966905220376ad2d225bc9dfb165e7c43a0385` |
| `expectations/W63.json` | `fb43255d50a03f05c58012d61a57e3de00310f60829cd6a6995b13869f773b61` |
| `expectations/X.json` | `57408b955693d4ab3f6089a2262a209155463ed6de8c224c307981a380241551` |
| `expectations/environment.json` | `9f23870a1ce65a96cff2caa82197885154675c61a0e25a3510806b5f5eab5744` |
| `expectations/walkthrough-skips.json` | `ffc545f4a81049d30b5eafc6fc3dbf3740d2dcbb9a4495068d47afb6ce3aa804` |
| `stage2-plan.json` | `549f5bbb750888727212909b6cd7632087565c3672f7ef3c48a495a51f249c74` |

## 5. Leak baseline

`scripts/stage2/LeakInventory.ps1` was run on 2026-12-14 after the failed Window 1.

- **Found:** 33 databases, 9 files, 16 folders, 211 run folders, 0 logins.
- **One more folder than `leak-freeze-2.json`:** `alv-n028-stage2`, the Stage 2 evidence root created by Window 1. It is kept.
- **Inventory file:** `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.

## 6. Open item before Window 1

C-4 needs an owner decision; see `RR_UPGRADE_RECORD.md` section 6. oxlint 1.85 leaves out its `Found N warnings and 0 errors` line when it detects AI-agent environment variables, so a window started from an agent session would fail C-4.
