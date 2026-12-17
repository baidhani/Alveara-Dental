# ALV-N028 Stage 1 freeze record

**The candidate is the commit that adds this file.** Its parent is `fc7a37909f649559569a06aa6a717333336b6e9a`. A record cannot name its own hash; every Stage 2 window records the full 40-hex candidate it ran on (`window.json`, the `E<n>` report), read from `HEAD`.

- **Contract:** `docs/design/ALV-N028_STAGE1_CONTRACT.md`, revision 2 with C1-C3 (sha256 of the committed blob `2426d87d1041c4c02d0aa4b44352e1a8c84a5793259bd5faa83850f5ee0e940e`). Approved for freeze by review STAGE1-CONTRACT-R02, subject to C1-C3; the corrections passed (`docs/design/evidence/ALV-N028/stage1/R02_CORRECTIONS.md`). No R03 is required.
- **Frozen from this commit on:** sections 3 to 7 of the contract, the plan and every expectation below (contract section 8). Nothing is committed until window 3 has finished; window evidence stays outside git.
- **Not authorised by this record:** any Stage 2 window (each needs the owner's Go), release, the push. ALV-N028 stays PLANNED.
- **Session:** CC-20261123-q4vn. Hashes are of committed blobs (`git show <parent>:<path> | sha256sum`), because git normalises line endings.

## 1. Approved product diff

- **Product paths byte-equal to the approved preflight implementation `9e580f1`.** `git diff --quiet 9e580f1 fc7a37909f649559569a06aa6a717333336b6e9a -- <productPaths of environment.json>` exits 0. The product paths are `src/Alveara.Api`, `src/Alveara.slnx`, the client `src`, `public`, `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, the three `tsconfig` files, `.oxlintrc.json` and `build`. The product under test is therefore exactly the implementation the preflight approval covers (PREFLIGHT-HANDOFF-R02).
- **Every other change since `9e580f1`** (217 paths: 201 added, 16 modified) lies under an allowed prefix: `.alveara/`, `PROGRESS.md`, `docs/`, `scripts/`, `tests/`, `src/alveara-client/e2e/` or `src/Alveara.Api.Tests/`. These are tests, tooling and records only. The full list is in section 7.

## 2. Pinned inputs, re-measured on the parent

The environment check passed: `node scripts/stage2/CheckEnvironment.mjs --candidate fc7a37909f649559569a06aa6a717333336b6e9a --pins docs/design/evidence/ALV-N028/stage1/expectations/environment.json` gave PASS 30 of 30.

| Input | Value |
|---|---|
| Register `docs/stabilization/TRACKED_EXCEPTIONS.json` | **22 entries, 22 CLOSED, 0 OPEN**; sha256 `144ec783a14510668ed17987c78c894d1ace735c79fbf4c4995ebd5e472d5ce7` |
| Chain manifest `docs/design/evidence/ALV-N028/g9/ALV-N028_G9_CHAIN_MANIFEST.json` | 197 steps; sha256 `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250` |
| Regression ledger `.alveara/PROGRAM_REGRESSION_LEDGER.md` | 121 table rows; sha256 `902efd56713b14c2b94c5852864ca14296e4cfb86d86d1e3217e5a86d8e597d4` |
| PDF engine manifest `build/pdf-engine.manifest.json` | sha256 `b9dfe4b0c34837abb1500b13087281aa2ddf466238fa93d668721e4344100fa3`; typst.exe `081217a463adb006f8894b44227fe4b9c9e91fc85f5463d5948e8370db9bb31e`, NotoSans-Regular `478c558ea716033cd60c03438f628dfa75694dcf6b5f6d505a2f05fd2b4f3823`, NotoSans-Bold `1df075a380fc7cb898acf64c1f7b3b4dd780de3caa860178bf929de35817a913` |
| Environment pins `expectations/environment.json` | sha256 `dbdc62a68a0d24dfedc2fc83a1b75860a395c15bbb3e311d778d04d58bda0fb8` |
| .NET SDK / dotnet-ef | 11.0.101 / 10.0.12 |
| Node / npm | v24.19.0 / 11.17.0 |
| Playwright / Vitest | 1.63.0 / 5.0.2 |
| Browsers | Playwright chromium-1243, chromium_headless_shell-1243, firefox-1543; branded Microsoft Edge 159.0.4402.55; branded Google Chrome 158.0.8127.108 |
| SQL Server | 17.0.1165.4 Express Edition (64-bit), `.\SQLEXPRESS` |
| OS | Microsoft Windows 11 Pro 10.0.26300 |
| Migration baseline | `115821d`: 61 migrations, none modified; the candidate adds 45 |
| Ports 5072, 5173, 4173, 4174; processes | free; no API, chain host, Vite, Playwright, Vitest or test host running |
| npm registry (audit source) | reachable (`npm ping` exit 0) |

Browser auto-update must stay paused until window 3 ends; any version change is S-1.

## 3. Checks on the parent

- Coverage map: `python -I docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py --check` → **coverage map current**. The map has 121 ledger rows, 35 section rows, and section C for the 24 S2-G rows. Coverage map sha256 `dd89eedf7b512a4dcabb91916c0d064c636cd2e7ce5bed9c4616f404a805c34f`, `coverage.json` `7ddbedc2d28a335983dcce8e36654c888997473ead1b7bbf50ec9cc624902083`, `s2g_proof.json` `d92825ff7b3dc630f31947fd947f38b8ef56d42788a0bf66e121643dbfae41df`.
- Plan: `node scripts/stage2/BuildStage2Plan.mjs --check` → **PASS plan current: 133 steps** (window 1: 56, window 2: 70, window 3: 7).
- R-1 58/58; R-2 155 (154 passed + 1 named skip) exit 0; R-3 manifest clean; R-4 audit catalogue up to date. Every migration test class has a clean exit-0 run after the C2 corrections (R02_CORRECTIONS.md).

## 4. Plan and expectations

- **Plan** `docs/design/evidence/ALV-N028/stage1/stage2-plan.json`: sha256 `549f5bbb750888727212909b6cd7632087565c3672f7ef3c48a495a51f249c74`. Each window's `window.json` records the plan's sha256 as read from disk; the driver and `Evaluate-Stage2.mjs stage2` require all three windows to carry the same value.
- **Backend discovery** (`expectations/B.json`): 7,623 `--list-tests` entries, 7,623 cases and 4,731 methods.
- **Expectation files** (`docs/design/evidence/ALV-N028/stage1/expectations/`), sha256 of each:

| File | sha256 |
|---|---|
| `B.json` | `4ce89c0c1fbb95ca1f51cb55afadac78ed7a0b2f87a44abf988cfaedd80b9300` |
| `C-5.json` | `440744aee27c8671a80583f21999e6379fe8c329cca99616b77ffe6d4a717b12` |
| `F-chrome-W04.json` | `4bf312dcdf86317157822b87d1957c9ad135646a99450b97f93078965a67ebf4` |
| `F-chrome-W11.json` | `588d752b762deaf1589f813012e6f9b37e6439382983e5eb70b735e3f8a93eb2` |
| `F-chrome-W26.json` | `ebe645e8c8ebaf52f47c1df3739c4748963ffa2ab0d6a94bb783d7725bc79dda` |
| `F-chrome-W32.json` | `e02e6407bc469e136c5049f20f5e3c8d2422a02cdd1251f979b888954cc025c6` |
| `F-chrome.json` | `a942872dd580652678f9757b63a41379c42d7ff587aa7431fc1fa3152adfe0f2` |
| `F-firefox-W04.json` | `fe9a3da4d2962658f5a846edcde12a6292061237b9d071f0e85799093e7df880` |
| `F-firefox-W08.json` | `904432fb63ad7a0b7d909fddc49e0c7683e802936cacf63294c2b9f879972f08` |
| `F-firefox-W11.json` | `e10ececec841e7b5791eb59e2a2e9d4619ed9325d7a0fe4e38a996f580a3d640` |
| `F-firefox-W20.json` | `b18f5f0ea0dce709c8aa02f3cc53f1b96d908007e4baf3d4fd453e253c753e0f` |
| `F-firefox-W26.json` | `44c9e1aef9a3e53a5b491a863f975c539cfc93da1ef7cbf38c564866762301e4` |
| `F-firefox-W30.json` | `37730f83561e1b4e131f490bfdee9c727285771afeb4aebdba7a06e1e9959649` |
| `F-firefox-W31.json` | `aa09353b62908b1e08ff1249c4f86553fe19a432f8b218e2dc87a47f07783e81` |
| `F-firefox-W32.json` | `d493ead33866da3e324f1ee63080d82c1c42f894d823345a8e84a93ec452564a` |
| `F-firefox-W46.json` | `18bfe5c685c3fe59875640ab3369b79b6654202e24db762c7c1cff3682cf1e28` |
| `F-firefox-W54.json` | `0fadf852078575106be72b32880731d5269a17f552325d2049ec1ed54737259c` |
| `F-firefox.json` | `b77697cbe6ead7e80db183f55aae20dafe7d6d4445e2d08bb640b09f5aad63c1` |
| `F-msedge-W04.json` | `cdec272f8d72fd04e944882cafe0899f9f0986df2b8472470b69bea6daf1284b` |
| `F-msedge-W08.json` | `286d956c8180816c9470b40d1b9a770772f1ed4dddb6dd35447787d4d875c3eb` |
| `F-msedge-W11.json` | `342ff51e36ef4fa17c60aa1af1f783852c19763c0f782102eca19577ef6e3a3c` |
| `F-msedge-W20.json` | `d3bdfcc98c083640fc351666b4da9e5bc831e7e14732f550a2ddf330c8ba3508` |
| `F-msedge-W26.json` | `39ea7458024dc0a8c1322b31f8380e6e637e5eab6849f617e7363b40afab7adb` |
| `F-msedge-W30.json` | `0a8187aab04303a0ae9fa839f6030284dd6594d0f087aae87c464dd36ecc75b5` |
| `F-msedge-W31.json` | `3e0bf641445ab1ed2b1691ae555e89a07fdd4c0cab2e81f5959f42ddc19f1805` |
| `F-msedge-W32.json` | `0ef608050730afc96b3b3ed21c68c9196d3baa8638f6d26d54499cac7e788408` |
| `F-msedge-W46.json` | `28c05a7f0232f48e7e09c4c26e7c660d66f5c08ffb74524c0ff34c63e984d26c` |
| `F-msedge-W54.json` | `0657c72416a8de1ce54010331c46606aee6ef594dcaef4501d21f860680f0e20` |
| `F-msedge.json` | `ffbd10542273d0e51339a2136a0ab7ca54d7dabcdce5f2dafe04a59e23c70d5d` |
| `G-rehearsal.json` | `f2342d9a37a84a879471968a96bed6cb732006b33e5dc345b27c185b3d97c9fe` |
| `M.json` | `2dfe6e5e0dc28d8ce9ef884f0e060bb536ed1ae553494dd0142e654af57f32c0` |
| `R-1.json` | `29d2b5414f13e8e6dbaebe9969f4c52948eef118a7b704641353dfb6c098ef18` |
| `R-2.json` | `ca55183163cb450b191edf8b27eca7a8e584ea1146276def0e0865e6f02a2f42` |
| `R-5.json` | `85938c2e4a1deb39f6b97563ce5360ed6c3105f5e7321be8b1b89d11eb3ab723` |
| `V-1.json` | `b4349ff47d7cce3cb5c59023168fd15cd4b8dea5448660399e79e096a16909bd` |
| `V-2.json` | `04bb8d4377ed0c48ee520d7ce686cba44bc17b6ff61f0476c3477daa784c491a` |
| `W01.json` | `f629b5043e85bb9731014d331d96c27571862c262a4ab466ce70692303e769fd` |
| `W02.json` | `d252fbd5ca7ed0b6b58feaf8512540006854106586c87b3d1b5a0c56a56455ab` |
| `W03.json` | `6d29d33920bfe8877c9f184422045595f84c8a537de09ac22d1f58841203e26e` |
| `W04.json` | `25d14b27548cec71652b216cb09b15a5500fe3c5f0d4862387b52618b281fa63` |
| `W05.json` | `9aa82c5e38d714bc640ab9248492021ae3c416a436607a0a47a5122e75c5574a` |
| `W06.json` | `793a083d37a41e91c7be8647f77ff70876d01915440b4813050673f4640d171d` |
| `W07.json` | `7c91ba97ff59738feb4cd70d94916e3fd8b57b9df16884361c587c1ebe38547f` |
| `W08.json` | `c2ee381e60b72ba978eb7fc8e793a03a0fd907e4e261e8f4eb3dfc83894e36f0` |
| `W09.json` | `57baaba60278ac6bdaa8346236e4e6836c64b872c7999fdc531357dd56665b41` |
| `W10.json` | `4edd7e6632c61ff0166420d8760415eb05e38e919e8eea7fa6eff8234fbc5444` |
| `W11.json` | `6be150ae0d84d2775f2f6a31570c56297157889bc5caeda54ece421f42922da5` |
| `W12.json` | `ef023f1a360687cf647f6738d2f614206c00d6e922a4fbf023e3c71eb4d6466b` |
| `W13.json` | `df16195858f88ab3b0990743301df95cab872dc23bc76005fa0a86a6959be88e` |
| `W14.json` | `f427fa7e71b209088dfea948412c88a4f20ebca98b67f9b00f62a0a6482b945f` |
| `W15.json` | `c67a15cf7b412b5ec6babe401178eaa14fb14d23432c6e3effe4339820345dea` |
| `W16.json` | `aac239911fae0ea7d7f63efdfadbc12a87e1454a5180588f4a86aadeccdf8768` |
| `W17.json` | `3bb45af4dec10f77df7c511e1f072bfc9169f4184ed6acbfccb04e6895b447cb` |
| `W18.json` | `1dc09cbd418c4a5d84ee70e12f2d9ca5a8070339c30cab2c7dab09adee9cc9f9` |
| `W19.json` | `f163e74ba07d9d25e75d632b955480879f55060ad0f7e6a4598c3c9e78e3dfc6` |
| `W20.json` | `7196a43661a13ac12eb0b7ce8bbea5cfe607c8486ded1161cf9328526e465ef5` |
| `W21.json` | `249f7ae39f5cc8822926e6c552f30b2af12abd891e21d7006be0145f0bf0fa87` |
| `W22.json` | `ca3ec82a19462fc9203de1bcd245ac37c7491936cea508e9d822bac029afc22c` |
| `W23.json` | `cbb514775d01f90b671db9fd513adcbdd96bd9e309166011c9c723408ed12045` |
| `W24.json` | `008aada515722f83f75c26465d1371e399b0a2de095059bfc4160ed6dfec64c4` |
| `W25.json` | `54f217c3491d42441317dd3091b740d9959ce793ac9070c08299643ceb661419` |
| `W26.json` | `e0c840aef419f85738ab85b3828c77538bf63b578ea674017bdf82f0ce99f21b` |
| `W27.json` | `05b9820653b16f25aff42735fbd2e52bdcb574097c421eda19e521eb97d48b0b` |
| `W28.json` | `4f480658e395315f263783ae7e3ab1b953b0b6cf55a905a0a97802c8b8bacbca` |
| `W29.json` | `422ac8dc0272be5ae202f3be8d84d1e6476efe85b4dab8f82f26a9df7e69031d` |
| `W30.json` | `59a250185c81021f5a44ed9d96f7f0d5773cf1980374dd05d2b7216d20b96d94` |
| `W31.json` | `1424f0786f5a889cb980eed2c40ed00c936a76bafc08ddea0da09af242f3df85` |
| `W32.json` | `cf319266090a43e6a63680e0c86d9253784b7410ef9f5122cb296bcfc06d579b` |
| `W33.json` | `d556c7b405281c21b5ff042245b11ec27d8c2542612a59148243c83d85697437` |
| `W34.json` | `84ac6c8b75ca5e76d1de82c9c02ef7c7d8c6dd5e68082687d8f50f713df2c87d` |
| `W35.json` | `deb5267a41025508b69408c7dd6d69344855260c4b21bbdfc1263f57f528b556` |
| `W36.json` | `ad679b8bf4d305b0eda08deae7117f617bd5b8cfc08cc886733ab12b024d4bde` |
| `W37.json` | `6f851e19d3004f45b18b8391291b03594ec004309b96b68c8109cf9fe96f60c8` |
| `W38.json` | `690bb997ebbdbcbf44d07d59b59058d0af1bc10af4d9c46a552f9c9fe048b467` |
| `W39.json` | `98b2437bc47a2b9b5b58908a4edf6c84ead7fe9b623ee02ac2d41285eb947ed2` |
| `W40.json` | `5e7aa0a243c53aca44c0d5dfe61513cf95d5801ea6c09e408a63a38f27f1dde4` |
| `W41.json` | `c26d16fc9c41ee3f8a3aafa2b2ed0fe7065b52d5bd1b20146a8f2d34712736f7` |
| `W42.json` | `6859f8630b4183e7bdf39b990b1125cc4b9c06ee72945211a558ddcd7feb2f6e` |
| `W43.json` | `5f8bc4f7b119ec4f18e9704941421f5ae3d4be476e576bfe3e332ed93b2b0285` |
| `W44.json` | `1daaa83f96e32047c630b084bd7d61f678e1f413857817ae44d73e9555e078e2` |
| `W45.json` | `3f89f67bd80ffd3bc1a7b2e901edb5dc7d4fb9575a9ff349e2009d6c165758d0` |
| `W46.json` | `42d84f722dd2239b8c4621b7e11583bb9f9de50733cf40ddf8200f30e56a9fa1` |
| `W47.json` | `783832b828a73d087f53dde378eee469837c8b9ffc3c76e5fe6c4cfc8861c4b5` |
| `W48.json` | `b6599eed792f7253c842915991acfb0fd56fccbd04e6368114b3b5b390ddff6f` |
| `W49.json` | `f8eb35933fe785d101fd57172e7fccd033946538ca4c860c22e14ed65a0421c9` |
| `W50.json` | `a3c5e0ff38cf6ec5074f834703202c3d1976430176296e393f5dcf58b5b20238` |
| `W51.json` | `ea6a0a88f185fc9d788cbc5bc53f97914e987f3f91a073387eb495211695de70` |
| `W52.json` | `de0f023bfa7fe6f95332ff667eea24e272a31976e2ae6e877165395e17c8ba93` |
| `W53.json` | `a9c121edc47e204e68e97c1fe85a7491d5d71740f8cc25e9111a62bf1724af14` |
| `W54.json` | `8abcadd2f07cf96a83b24fc2c49c67d4a2fff2045392796579c950b14a8f9d75` |
| `W55.json` | `5325b9773bb0f928cc266e01a40e8697a708b3938fd75a256cda90f51d70ee0c` |
| `W56.json` | `caa067b06facd37e546b432032e038a8dbb007dd9c180e6502fa20cad0a535a3` |
| `W57.json` | `7c1c3972a7be5b919479339b46b81545301c421f0546079bde071149888f7eb2` |
| `W58.json` | `35d7c18153ffa7fceef6bcc42f646fd11068e1bbfb21c9eb5154d8a286bac34a` |
| `W59.json` | `30507b27206cc681161a446cd5afba9c39023d5b76a0f390a61efdd0e3d26dd3` |
| `W60.json` | `7c13f5e54f4af4c39065b68649202c11c556f0a4504693b07dba57d5746168f5` |
| `W61.json` | `ca05acbefe25269baaeb6441088ede1acdcac30459d66ec1840f30af64ce00d8` |
| `W62.json` | `8db67da001da73c154bfa1f3f1966905220376ad2d225bc9dfb165e7c43a0385` |
| `W63.json` | `fb43255d50a03f05c58012d61a57e3de00310f60829cd6a6995b13869f773b61` |
| `X.json` | `57408b955693d4ab3f6089a2262a209155463ed6de8c224c307981a380241551` |
| `environment.json` | `dbdc62a68a0d24dfedc2fc83a1b75860a395c15bbb3e311d778d04d58bda0fb8` |
| `walkthrough-skips.json` | `ffc545f4a81049d30b5eafc6fc3dbf3740d2dcbb9a4495068d47afb6ce3aa804` |

## 5. Build identity procedure

- **Window 1** builds once, on the candidate:
  1. `C-1` (`npx tsc -b`) and `C-3` (`npx vite build`) build the client `dist`;
  2. `BUILD-1` builds the chain host (`dotnet build src\Alveara.Api.ChainHost\Alveara.Api.ChainHost.csproj`);
  3. `BUILD-2` builds the backend tests (`dotnet build src\Alveara.Api.Tests\Alveara.Api.Tests.csproj -c Debug`).
  
  Then step `build-identity` runs `node scripts\stage2\RecordBuildIdentity.mjs --candidate {CANDIDATE} --out {S}\reports\build-identity.json`. It records the sha256 of every assembly of the chain host bin, every test assembly of `src/Alveara.Api.Tests/bin/Debug/net10.0`, and the client `dist` tree. It fails if any of the three is empty or missing (C3).
- **`P-3b`** records the publish inventory (relative path, length, sha256) for ALV-N013.
- **Every window** ends with `build-identity-end` (`--compare` with its start). Windows 2 and 3 start with `build-identity --compare {W1}\reports\build-identity.json`. Any difference fails the step, and nothing is rebuilt after window 1.
- **After window 3**, `node scripts/stage2/Evaluate-Stage2.mjs stage2 --plan docs/design/evidence/ALV-N028/stage1/stage2-plan.json --windows <S1>,<S2>,<S3>` must PASS. It checks the same candidate and plan, the exact 56 / 70 / 7 steps in order all PASS, and every window's build identity non-empty and equal to window 1's.

## 6. Leak baseline at the freeze

`scripts/stage2/LeakInventory.ps1` on 2026-12-14 found **33 databases, 9 files, 15 folders, 211 run folders, 0 logins**. The inventory is kept outside git: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\leak-freeze-2.json`, sha256 `08f59fb9b1c618790e049cb2f9257c314bb1e2fe0912872e4ecf73cb11f03df5`.

Compared with the inventory taken before the corrections (`leak1.json`), the databases, run folders, files and logins are identical. The only new folders are the F-2 rehearsal evidence folders `alv-n028-f2-accept` and `alv-n028-f2-dev`, which are kept as evidence.

The following run-owned leftovers of my stopped or aborted runs were each verified and removed (`c2-cleanup\cleanup.log`):
- 3 databases:
  - `AlveraTest_1a1b38f0b507467ba15dcd23d4acd856`
  - `AlveraTest_63fb8a10ec9b4d83959e79c67ce5e9ee`
  - `AlveraTest_9ad1a050f5c04ecd821b285a13c83933`
- 3 template backups:
  - `AlveraTemplate_a1e84da5bdcf48e194a2bf658cdafb2f.bak`
  - `AlveraTemplate_c5d4497d06bf4aeeb684e919eaed521b.bak`
  - `AlveraTemplate_2c2b793b287b4c4593ef730e5da03547.bak`

Nothing in the earlier baseline was touched. Window 1's own `L1-start` inventory becomes the Stage 2 starting inventory (contract 3.2).

## 7. Candidate rule output: `git diff --name-status 9e580f1 fc7a37909f649559569a06aa6a717333336b6e9a`

```
M	.alveara/BUILD_STATE.md
M	.alveara/EXECUTION_STATUS.json
M	.alveara/PROGRAM_REGRESSION_LEDGER.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01-evidence/ACCEPTANCE_EVIDENCE.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01-evidence/CHANGED_FILES.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01-evidence/DEMO_EVIDENCE.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01-evidence/NEXT_STORY_IMPACT.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01-evidence/PARENT_REGRESSION.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01-evidence/TEST_RESULTS.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R01.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02-evidence/ACCEPTANCE_EVIDENCE.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02-evidence/CHANGED_FILES.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02-evidence/DEMO_EVIDENCE.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02-evidence/NEXT_STORY_IMPACT.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02-evidence/PARENT_REGRESSION.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02-evidence/TEST_RESULTS.md
A	.alveara/handoffs/ALV-N028/PREFLIGHT-R02.md
A	.alveara/reviews/ALV-N028/PREFLIGHT-HANDOFF-R01.md
A	.alveara/reviews/ALV-N028/PREFLIGHT-HANDOFF-R02.md
A	.alveara/reviews/ALV-N028/STAGE1-CONTRACT-R01.md
A	.alveara/reviews/ALV-N028/STAGE1-CONTRACT-R02.md
M	PROGRESS.md
A	docs/design/ALV-N028_STAGE1_CONTRACT.md
A	docs/design/ALV-N028_STAGE1_COVERAGE.md
A	docs/design/evidence/ALV-N028/g8/G8R02_EXIT_CHECKS.md
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G2.log
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G2_filter.txt
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G3.log
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G3_filter.txt
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G3b.log
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G3b_filter.txt
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G4.log
A	docs/design/evidence/ALV-N028/g8/G8R02_backend_G4_filter.txt
A	docs/design/evidence/ALV-N028/g8/G8R02_leftovers_after_cleanup.md
A	docs/design/evidence/ALV-N028/g8/G8R02_leftovers_after_reruns.md
A	docs/design/evidence/ALV-N028/g8/G8R02_leftovers_before.md
A	docs/design/evidence/ALV-N028/g8/G8R02_repository_checks.log
A	docs/design/evidence/ALV-N028/g8/G8R02_u103.log
A	docs/design/evidence/ALV-N028/g8/trx/G8R02_backend_G2.trx
A	docs/design/evidence/ALV-N028/g8/trx/G8R02_backend_G3.trx
A	docs/design/evidence/ALV-N028/g8/trx/G8R02_backend_G3b.trx
A	docs/design/evidence/ALV-N028/g8/trx/G8R02_backend_G4.trx
A	docs/design/evidence/ALV-N028/stage1/R02_CORRECTIONS.md
A	docs/design/evidence/ALV-N028/stage1/STAGE1_PREPARATION_EVIDENCE.md
A	docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py
A	docs/design/evidence/ALV-N028/stage1/calibration/dashboard_loading_commit_experiment_stats.txt
A	docs/design/evidence/ALV-N028/stage1/calibration/mocked_calibration.json
A	docs/design/evidence/ALV-N028/stage1/calibration/mocked_chrome.log
A	docs/design/evidence/ALV-N028/stage1/calibration/mocked_chromium.log
A	docs/design/evidence/ALV-N028/stage1/calibration/mocked_firefox.log
A	docs/design/evidence/ALV-N028/stage1/calibration/mocked_msedge.log
A	docs/design/evidence/ALV-N028/stage1/calibration/walkthrough_listing.txt
A	docs/design/evidence/ALV-N028/stage1/coverage.json
A	docs/design/evidence/ALV-N028/stage1/expectations/B.json
A	docs/design/evidence/ALV-N028/stage1/expectations/C-5.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-chrome-W04.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-chrome-W11.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-chrome-W26.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-chrome-W32.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-chrome.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W04.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W08.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W11.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W20.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W26.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W30.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W31.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W32.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W46.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox-W54.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-firefox.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W04.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W08.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W11.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W20.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W26.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W30.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W31.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W32.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W46.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge-W54.json
A	docs/design/evidence/ALV-N028/stage1/expectations/F-msedge.json
A	docs/design/evidence/ALV-N028/stage1/expectations/G-rehearsal.json
A	docs/design/evidence/ALV-N028/stage1/expectations/M.json
A	docs/design/evidence/ALV-N028/stage1/expectations/R-1.json
A	docs/design/evidence/ALV-N028/stage1/expectations/R-2.json
A	docs/design/evidence/ALV-N028/stage1/expectations/R-5.json
A	docs/design/evidence/ALV-N028/stage1/expectations/V-1.json
A	docs/design/evidence/ALV-N028/stage1/expectations/V-2.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W01.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W02.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W03.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W04.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W05.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W06.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W07.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W08.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W09.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W10.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W11.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W12.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W13.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W14.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W15.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W16.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W17.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W18.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W19.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W20.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W21.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W22.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W23.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W24.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W25.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W26.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W27.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W28.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W29.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W30.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W31.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W32.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W33.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W34.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W35.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W36.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W37.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W38.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W39.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W40.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W41.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W42.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W43.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W44.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W45.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W46.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W47.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W48.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W49.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W50.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W51.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W52.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W53.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W54.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W55.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W56.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W57.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W58.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W59.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W60.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W61.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W62.json
A	docs/design/evidence/ALV-N028/stage1/expectations/W63.json
A	docs/design/evidence/ALV-N028/stage1/expectations/X.json
A	docs/design/evidence/ALV-N028/stage1/expectations/environment.json
A	docs/design/evidence/ALV-N028/stage1/expectations/walkthrough-skips.json
A	docs/design/evidence/ALV-N028/stage1/f1/F1_REPEATS.txt
A	docs/design/evidence/ALV-N028/stage1/f1/f1_chrome.json
A	docs/design/evidence/ALV-N028/stage1/f1/f1_chromium.json
A	docs/design/evidence/ALV-N028/stage1/f1/f1_firefox.json
A	docs/design/evidence/ALV-N028/stage1/f1/f1_msedge.json
A	docs/design/evidence/ALV-N028/stage1/f2/F2_REHEARSAL_DERIVATION.md
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/app-status.json
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/head-use.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/history-head.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/history-preflight-down.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/history-refused.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/postconditions-preflight-down.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/postconditions-reapplied.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/postconditions-upgraded.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/rehearsal.json
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/schema-dump-sha256.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/snapshot-b-before-u108.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/snapshot-reapplied.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/snapshot-refused.txt
A	docs/design/evidence/ALV-N028/stage1/f2/run-3/snapshot-upgraded.txt
A	docs/design/evidence/ALV-N028/stage1/s2g_proof.json
A	docs/design/evidence/ALV-N028/stage1/stage2-plan.json
M	scripts/Invoke-AccumulatedChain.ps1
M	scripts/Invoke-RealBackendWalkthrough.ps1
A	scripts/stage2/BuildStage2Expectations.mjs
A	scripts/stage2/BuildStage2Plan.mjs
A	scripts/stage2/CheckEnvironment.mjs
A	scripts/stage2/Evaluate-Stage2.mjs
A	scripts/stage2/Invoke-MigrationRehearsal.ps1
A	scripts/stage2/Invoke-Stage2Window.ps1
A	scripts/stage2/LeakInventory.ps1
A	scripts/stage2/ListWalkthroughExpectations.mjs
A	scripts/stage2/RecordBuildIdentity.mjs
A	scripts/stage2/SecretScan.mjs
A	scripts/stage2/rehearsal/head-use.sql
A	scripts/stage2/rehearsal/phase-a-baseline.sql
A	scripts/stage2/rehearsal/phase-b-before-u108.sql
A	scripts/stage2/rehearsal/postconditions-preflight-down.sql
A	scripts/stage2/rehearsal/postconditions-reapplied.sql
A	scripts/stage2/rehearsal/postconditions.sql
A	scripts/stage2/rehearsal/schema-dump.sql
A	scripts/stage2/rehearsal/snapshot.sql
A	scripts/stage2/rehearsalChecks.mjs
A	scripts/stage2/selftest/Pass.ps1
A	scripts/stage2/selftest/Throw.ps1
A	scripts/stage2/selftest/expect-junit.json
A	scripts/stage2/selftest/selftest-plan.json
A	scripts/stage2/stage2Checks.mjs
M	src/Alveara.Api.Tests/AppointmentMergeScopeMigrationTests.cs
M	src/Alveara.Api.Tests/AppointmentMoveDestinationMigrationTests.cs
M	src/Alveara.Api.Tests/IndexRecallPlanAuditMigrationTests.cs
M	src/Alveara.Api.Tests/MfaRecoveryMigrationTests.cs
A	src/Alveara.Api.Tests/N026MigrationRollbackGuardTests.cs
M	src/Alveara.Api.Tests/PrescriptionWorkflowSchemaTests.cs
M	src/Alveara.Api.Tests/PrintIssueVersionsMigrationTests.cs
M	src/Alveara.Api.Tests/RealMigrationInventory.cs
M	src/Alveara.Api.Tests/RealMigrationInventoryTests.cs
M	src/Alveara.Api.Tests/RetiredRecordGuardTests.cs
M	src/alveara-client/e2e/dashboard-loading.spec.ts
A	tests/stabilization/migration-rehearsal.test.mjs
A	tests/stabilization/stage2-driver-chaining.test.mjs
A	tests/stabilization/stage2-evaluator.test.mjs
```
