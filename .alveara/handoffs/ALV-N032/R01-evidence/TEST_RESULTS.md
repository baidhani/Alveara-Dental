# ALV-N032 R01: test results

Implementation `03349ff` (seven step commits on `f5ec3ef`). The standing 10-minute rule applies (owner, 2026-12-10). One run reached the limit: S1 c1 (5 billing classes together) was **stopped** at about 10 minutes against a 5-minute estimate. It was split into c1a, c1b and c1c, and the stop is disclosed. Failing runs are kept as evidence and never replaced. Per-slice detail is in `docs/design/evidence/ALV-N032/<slice>/S*_RESULTS.md`.

| Slice / run | Scope | Result |
|---|---|---|
| S1 a_new, a_rerun | new schema + settings classes | 20/22 (`Down`), then 6/6 |
| S1 b_neighbours, b_rerun | notification schema/migration neighbours | 69/70 (guard line break), then 9/9 |
| S1 c1 | 5 billing schema classes | **stopped** at ~10 min, no result lines (own processes stopped by id) |
| S1 c1a, c1b, c1c, c2a, c2b | billing schema, ledger migrations, refund schema, settings, billing services | 23/23, 42/42, 60/60, 28/28, 52/52 |
| S1 c2c, base | 3 migration classes / the same 3 tests on base `c646ccd` | 45/48 / 0/3 with the same errors, so the failures predate this story (U-112) |
| S1 final | new classes + notification migration | **25/25** |
| S2 a, b, c | `LateNoShowJobTests` | 0/25 (helper sent null thresholds), 21/25 (3 test defects), **25/25** |
| S2 d, e | settings, schema, lifecycle / flow | **47/47**, **48/48** |
| S2b | job + coverage / 2 recipient tests / final / lifecycle / flow | 35/37 (fixture: provider without account), 2/2, **37/37**, **25/25**, **13/13** |
| S3 a | fee tests | 14/15: T-F8 found S3-D1 (a product behaviour, not a test defect; owner option (a)) |
| S3 b - f, d2b | all LateNoShow, ledger, billing service and refunds, billing API and reports, statements and documents, builder, templates and checkout | **74/74**, **76/76**, **64/64**, 44/47 then **52/52** (3 tests pinned the 10-line report contract), **49/49**, **63/63** |
| S3b a, a2, a3 | all LateNoShow / views + fee ledger / views | 78/80, 10/11 (test-setup defects), **5/5** |
| S3b b, c, d | notifications / board, lifecycle, calendar / financial reports | **42/42**, **82/82**, **17/17** |
| S4 a, a2 | views with the undone-check-in test | 5/6 (test went Scheduled to CheckedIn directly), **6/6** |
| S4 b - e | client focused / fee ledger + views / statements and documents / builder, templates, PDF / billing API and service | **586/586**, **14/14**, **49/49**, **58/58**, **52/52** |
| S4 f, h | `tsc -p tsconfig.app.json --noEmit` / `vite build` | clean / built |
| S4 g, **g2** | full client suite | 2,950/2,953, then **2,951 passed, 2 failed** on the final S4 tree: **the full-client result of record** (U-110 and U-113 guard items from earlier stories; U-072 flake in g) |
| S4 walkthrough r1-r3, r4, r5 | real backend | failed (guard refused an UPDATE of the session row; spec timing), **5/5**, **5/5** |
| S5 a | targeted guard rerun after row 47c | 16/18, with this story's panel no longer flagged (recorded separately; does not replace g2) |
| S5 NC-1..NC-12 | negative controls (`s5/nc*.log`) | all 12 caught. Kept with reasons: nc07 and nc10 invalid (model edits; template DB not built); nc07b and nc07c survived the interceptor test because of where they were placed; nc08 single site survived. **nc07d**, nc08b and nc10b are the controls of record |
| S5 d run1, run2, **run3** | new fee-on race test | failed (recorder listened to the wrong EF callback), failed (expected NotEligible; the S2b rule counts ConflictsSkipped), **1/1** |
| S5 c | `BillingLedgerServiceTests` reversal-reason test | **1/1** |
| S5 e1, e2 | LateNoShowJob + LateNoShowFeeJob / Views + Schema + FeeLedger + Settings | **47/47** (245 s), **36/36** (175 s) |
| S5 walkthrough r6, r7, **r8** | real backend, check 4 waits for the settled aging panel | failed (relative `-OutputDir`), failed (assertion expected 0, API returns `"0.00"`), **5/5** (51.3 s) |
| S5 listings | mocked `playwright.config.ts` before / after the exclusion / dedicated config | 262 in 20 files (the new spec included on two projects) / **252 in 19 files, none from the new spec** / 5 in 1 file |

Not run: the full backend suite, client lint, the mocked Playwright run (listing only) and the accumulated chain. These are deferred to ALV-N028.

## Logs (committed blobs at `03349ff`)

| Log | SHA-256 |
|---|---|
| `s1/S1_RESULTS.md` | `1d67c5b6ac5f9509e44907eaa208d0424ae6b9dc4e93003b6d23071058799f97` |
| `s1/a_new.log` | `645e2d2d16bc484421becec9a32c04ac4cfd260c7ce1e639bf0977434b5a15d1` |
| `s1/a_new.time` | `24359b1e4b72c857f46edaba6def8f3ae89586bcaeff099d6a692c3bf6522ee6` |
| `s1/a_rerun.log` | `f4142b172a3367688b5103c93fa5c3afd15d1707b76280be2a65b93fea252121` |
| `s1/a_rerun.time` | `c547d8e4e4e6652c613c2df058bdb6b49180f78dd56579bea44f4e3a0391c157` |
| `s1/b_neighbours.log` | `bd645c269c5148d06177e52bde027b3801be5b33e959b39559c47420c7fb178a` |
| `s1/b_neighbours.time` | `37d1e5e4b3195451c086d24dae8b2aa6de1e0c8340f13c2150df3e3ef5924bdf` |
| `s1/b_rerun.log` | `3e59e2949c03d9d67ed3d7e3d9d2633240f1a72299c10e0db32e50899b3be393` |
| `s1/b_rerun.time` | `8603340ac3071ca580ddbe5f83301e7098e0e515fbd1baf7956815368a9988af` |
| `s1/base_c646ccd_three.log` | `0e1441d5524dc8935b1c9b5ceedf3fe0df5815f2a07986173bf19ac2846dbaad` |
| `s1/base_c646ccd_three.time` | `5f8fe80b1f4a599a868f40dd516e9da2ceef2c77c97f4e1a45c9753a9de7b6a4` |
| `s1/c1_billing_schema.log` | `e9cbf1b94f34e0f2852faa81bd82bdd44c1a860363aae00a576cc605057bbea4` |
| `s1/c1_billing_schema.time` | `0fbb34582835361aed2df732221738616f29a1f0bbae68c592078ff190cba11a` |
| `s1/c1a_billing_schema.log` | `ca16a53317fe7be1dab128469aefb5bd0da9a632380d410fab962cbcd48c316b` |
| `s1/c1a_billing_schema.time` | `0be26a033ae12b184db3990f79b216d9f391c692904f6c645fd0c8322b0c9a69` |
| `s1/c1b_ledger_migrations.log` | `679318cd26bd5a6978b3f13218cfd936648136c89efded8b49e5cc81c19197eb` |
| `s1/c1b_ledger_migrations.time` | `2fa3e7075564f60105857bc6bcc43e7f06979f5f436994042f5071573956342c` |
| `s1/c1c_refund_schema.log` | `484c2165c79014a15327511684a9ae59318788a09546905350ed65d49530086e` |
| `s1/c1c_refund_schema.time` | `f5481dd8068a50520b02298c4d38cc4299640a30fa7a01c7827bfa8dd90b28fd` |
| `s1/c2a_settings.log` | `c09b837afe6dec6fb32c79608bc011981d8c1422cbfe900555b18a24db9d550b` |
| `s1/c2a_settings.time` | `bf48872860358ce747a98e3a04af63d9e32a681524c278f17b952abf5f6bf83e` |
| `s1/c2b_billing_services.log` | `b76de9afb6dd99c1c779ba09d4a3114d4bf437f6f245a9df57a37c944466b1fd` |
| `s1/c2b_billing_services.time` | `e38fc69afc2c927175f9cd6487952a06d2532135818aa6abf61c3b66a2dd7448` |
| `s1/c2c_migrations.log` | `b84af8b80b7f4d6343175f475c085a7d0d060332f961781dfa19b7211538b06a` |
| `s1/c2c_migrations.time` | `9daba7296a0f6025bdc20e3dd1012d04c7370f822cb6703de68be52414c57593` |
| `s1/final_new.log` | `4554b00a5ab6ddf0dc827ae3d9bcee8b117ad11ba32f4bdefb4ee5c723aa2218` |
| `s1/final_new.time` | `d0130dded6864937748ec7281445716c0baa17952727c3ae2e7a03c20c4d46d0` |
| `s2/S2_RESULTS.md` | `d641539b15fa8e5ed4eb7b1ac050e5a6315670727b9e4eda921d00266b2b0b76` |
| `s2/a_job_tests.log` | `b1f92fbf93c661db251aa39c6eb99843ac5a521019aeff09af9e457dc255eab4` |
| `s2/b_job_tests_rerun.log` | `d5ae587e5c175d5ae489914ae91f44bbedeb28fd07916dd0257d3ee283a3db20` |
| `s2/c_job_tests_rerun2.log` | `9ab2122a7ccf74c3fa48a0ed52192000c02eaba83c0a7aa6f0cbc32f1bc163b9` |
| `s2/d_neighbours_settings_lifecycle.log` | `fc72026fc14345ac32cbd9f12b9bbd2660d13819feae628bd5d14d04a9984b2e` |
| `s2/e_neighbours_flow.log` | `5ede6aa040c72dc1e74f895c1a8e5d5914ab7e672d891e459a79277c03bdafe0` |
| `s2b/S2B_RESULTS.md` | `80fad07e86a96ecc870b4e848e5cee694ba49fa86fe522bd84baf5186ba9056a` |
| `s2b/final-group1-late-no-show-job.log` | `f6395958d5446e08fb56ffe3fa21a3e16611f7767461b01925d1d6d38e61ce70` |
| `s2b/group1-late-no-show-job.log` | `fbc306b4e2c946f42ccbb1f202a08191edc2f35268643372279c363566cfe7d3` |
| `s2b/group1b-rerun-two-recipient-tests.log` | `0a673bb7e85288c10490156d241e7068d5770cddc1b20e8f4adfcd085c70cd1d` |
| `s2b/group2-appointment-lifecycle.log` | `4cfbaa3ab7fb0375c08ac9f0c5b93a4c0b5c0810d151a9bac9ad1cb8b6d4d2f0` |
| `s2b/group3-patient-flow-lifecycle.log` | `63e40bd6b167e2d572a2608eb03072bc8553ca18be5e55b256a3e072ec2f8f82` |
| `s3/S3_RESULTS.md` | `a30e500fc2c1329dad807b0f533a80f2c449c4c09f3a636a3335a7fa357e72d1` |
| `s3/a_fee_tests.log` | `32f0946b40c688de1f93a0b0a51c2807875ce1bd62da2644c06848874830793a` |
| `s3/b_late_no_show_all.log` | `d66841e163b4310c7eade7ab1c63018b9422c4b6a78d0cd1d9f55857d1633250` |
| `s3/c_ledger.log` | `5ff0ccf4a3db7cb2e7fa512317ff6c3eabb1c642ce4528c108bf3695f4dfbcd6` |
| `s3/d1_billing_service_refunds.log` | `c481e998af706a3caa7711222533c6aa145cb4987a6ee7fc4f2f0873017501c7` |
| `s3/d2_billing_api_reports.log` | `d9ed37a37d1d7d83c03b96646f974e3d2a4a357af416f833e1587d7ad03b35d2` |
| `s3/d2b_billing_api_reports_rerun.log` | `c02e70829b054f1fcbcfddefffa08b7e06453485a922a737c2b69f6c0b6b44a4` |
| `s3/e_statements_documents.log` | `3937ee26cf1b4a7d66f619cf642da6d97072231b9b5bcf20a44eee2cdffca93a` |
| `s3/f_builder_templates_checkout.log` | `9e46ca524cbf4efac1c2ed2f0c85c7da4af85c30baeeec3a77b1469e940366ac` |
| `s3b/S3B_RESULTS.md` | `6b5e486ffaf397efc839850b2ce80c5fd78d89e12f5f321a96f564254f8c255e` |
| `s3b/a-late-no-show-all.log` | `b2481f94ea0fdd22f24d4020d9ae5c155a6172e8362b4e45f545443a0644d249` |
| `s3b/a2-views-and-fee-ledger-rerun.log` | `2a1b30f2995a5534718b1a787a480bc8b208b66f3b1348ed1e7eb44cac4102fb` |
| `s3b/a3-views-rerun.log` | `2c9807440ca2d0abe42e06c8f00db8d2e265d467de58154896fec53895a8b4cc` |
| `s3b/b-notifications.log` | `d7a64ce502625b319b1beae40ec5de7b7dd7b240aaf72a3f20e2f0889a7d838e` |
| `s3b/c-views.log` | `5d3f41f8564f07fffcede5e1e3415b2b47daaebcd21962ad5c0e93d7a8ddece3` |
| `s3b/d-financial-reports.log` | `3fb6ff0d0fe24cbbb4e5e91037fd725c1e3d05e42d2513977c22386ce4e4a5af` |
| `s4/S4_RESULTS.md` | `bc126747c746a31a5e4fa789be5009a4595f6054c4f19b60e6d50b504ab6e4cd` |
| `s4/a-views-undone-check-in.log` | `aa618bb1a280a509bae4b85caa059dbe35af3fab18e6a9a49b4c3e343d04ca82` |
| `s4/a2-views-rerun.log` | `93dbce7458aec023af2b5a2542926a9e76cd2c7fe02607759a36eeac8a366532` |
| `s4/b-client-focused.log` | `f2d0a23e6d3a243934c68dc1028e11a5807435a58f06a5fd800382a41c41c97f` |
| `s4/c-fee-ledger-views.log` | `335f0932a12dec1d92adf32aad6d3720eb742bd4766c09896171ee0e79b52ecd` |
| `s4/d1-statements-documents.log` | `03c06a6e9b7dafb15e9b20299a1697f6727725a4abfb7723c3075a0af5736c95` |
| `s4/d2-builder-templates-pdf.log` | `9ea28ad5a18e54f5377e6352b842c92d117913456c428892eceb755edbbd441f` |
| `s4/e-billing-api-service.log` | `b055003c5244a154e922712cf28795dcd843188c873d7862dd703a7c86217683` |
| `s4/f-tsc.log` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `s4/g-client-full.log` | `8d37a864d6c93439dfb598d413b0c612762b610f253f662e51009164983622fe` |
| `s4/g2-client-full-rerun.log` | `c23fb6d36b6d937add36616e617dbe9367e344ab03792d3cefa1ac8e4139afcc` |
| `s4/h-vite-build.log` | `1b2b7c5cf5e89e6ea827aafde580c392e409aaade16cad819d7ec02e5350ae0e` |
| `s4/walkthrough-r1/evidence.json` | `cb28820df74460b221c96ac53149dde24f1c2e7a84d3f86bf1a32258bb68cdbb` |
| `s4/walkthrough-r2/clock-advances.jsonl` | `d3b09f9e0f9ac1fd76ef3f7639bc77668075373a697a518769acce597e9b858a` |
| `s4/walkthrough-r2/evidence.json` | `2e8f78d731f10a8da5c096f4da238d02fbc1a03c6ed3fd944b8af432d0a535a7` |
| `s4/walkthrough-r3/clock-advances.jsonl` | `117de8c4a69bdbab43066258c070b3f4e09bbd3782f7a6227419e5a842b6781a` |
| `s4/walkthrough-r3/evidence.json` | `2e8f78d731f10a8da5c096f4da238d02fbc1a03c6ed3fd944b8af432d0a535a7` |
| `s4/walkthrough-r3/runner-output.log` | `925d77460ea788fcc100f9d4b83aab889a638e0b149ab9c4cb3eca12b2a054a6` |
| `s4/walkthrough-r4/clock-advances.jsonl` | `a990cf683637f6bca8fb631989a351961b55afdeea0d647dd20a4b57d53ef0de` |
| `s4/walkthrough-r4/evidence.json` | `0d8729c5fe6c12f5c908697d408816e0dd64ed0757237cd52731e6c7dc1af61f` |
| `s4/walkthrough-r4/runner-output.log` | `43c945c952a65d99074de5708040d1b506da6fd18abdace5c1b1b204071e3ff1` |
| `s4/walkthrough-r5/clock-advances.jsonl` | `c578fe2873502833798f64139fc35f5fceacecbcbf42d5d155a8c87009a04dc1` |
| `s4/walkthrough-r5/evidence.json` | `0d8729c5fe6c12f5c908697d408816e0dd64ed0757237cd52731e6c7dc1af61f` |
| `s4/walkthrough-r5/runner-output.log` | `26a889b520af76a4209af589648b1ecd881bbc85dcc75667a09844cbdb96f562` |
| `s5/S5_RESULTS.md` | `3273502ed66e4ee1f4ebbde29d6cdc3b790871c50a63d6a14300aed33133eec7` |
| `s5/a-guards-after-47c.log` | `37cbff567eeaf8461ba04454d28a9c71371db7fdc807541d86e4d1ff8107c0db` |
| `s5/b-playwright-list-late-no-show.txt` | `762e902d844e7226ca2f9316a592b0095c7236bdf4aa25e6983c2e32725a94d3` |
| `s5/b-playwright-list-mocked-BEFORE-exclusion.txt` | `c68a40ab23d3adc01cda3e990ee820f2d749bebc113c8476b2ba973b41b368fc` |
| `s5/b-playwright-list-mocked.txt` | `ad41bdff6ba48fb07f1d7a96d7a9f2f9abb2cf6b686509adc9cb555918fcf43f` |
| `s5/c-reversal-reason-direct-test.log` | `0df3667c73f39521fb776fb8a266871ab1466c5a08d2d64c9cca1c1fc62e6d4d` |
| `s5/d-nc7-test-run1-recorder-defect.log` | `a91cab3034cebb927016e5706b3bc294d8085a2c4f8a298e708cd727af60d3b4` |
| `s5/d-nc7-test-run2.log` | `8d40346f8ce33a7f6d81f018b9c74360adf3495d27613b13213023732c279936` |
| `s5/d-nc7-test-run3.log` | `8f1795eb5ede296d89996e26a70416b34305b857c5736d296f13e13fd73b5ebc` |
| `s5/e1-jobs.log` | `c352c791d9bf7f7d42a8557f33ef1475b3bfdd609c1cb567fd4b5a0e9d7fd52a` |
| `s5/e2-views-schema-ledger.log` | `14054f3db4dc2f32b4b7126f18aa835ebe254905477c3866bc419faa0677851b` |
| `s5/nc01-ignore-switch.log` | `49c464e55a53d27978a485df9296a4e0436b0da8119bb44699df82bc8bacae7f` |
| `s5/nc02-ignore-cutoff.log` | `af2d1da9fee134292063d7aa23058dc5a45772459afc1d0d6a16dcfc9a2c5015` |
| `s5/nc03-drop-state-row-1.log` | `dafba9f32435e4fa53f01fe22c29784559ee8647e9a4b69e74cd3e0743e13217` |
| `s5/nc04-blind-retry.log` | `29cbf1f66b6bbe78613dfe20be894efdccfb8746d9f6f6429101e3037d4d44db` |
| `s5/nc05-drop-same-patient-trigger-branch.log` | `c753288ed9ac0f5297e7627de04ecf3f10e04295103c63e021e7082271a984cc` |
| `s5/nc06-threshold.log` | `b6988115b72037a7d6fac6dc2892f3fd1127d0d15797398b5ba1b0b90862f2d6` |
| `s5/nc07-no-row-version-check.log` | `c20932f850dcf38889eece1fa83ce61a36a3a67365ce18a46a82730ddf816e2c` |
| `s5/nc07b-job-save-ignores-row-version.log` | `9ad3bb257291a67140d7221a6b4fee1cc2839173da1a245131297755374bf53f` |
| `s5/nc07c-failure-reason.log` | `145ab11481cb5ce667252773b2b60a6c5c8c407964568adc4c88fd94339e97ea` |
| `s5/nc07c-job-save-ignores-row-version-after-hook.log` | `1a7a50ff336841e946a9e0bfeb9eae7fb2b849bbaafb244d7a7d3f9b57f1708d` |
| `s5/nc07d-client-wins-on-conflict.log` | `e4fb17fed334657abedac5db76c7e7ff56e463e31e44a42b0423f326defe75ca` |
| `s5/nc08-drop-never-checked-in.log` | `f873642166fb020e9bdb46b8cbdabc6116eb1b4f6d8e0038772ab27eaad6e614` |
| `s5/nc08b-drop-never-checked-in-both-sites.log` | `09fa0ceb578ab3c7e650c5425aa28ad150c9f3aa508db2a59916394bd6b7adab` |
| `s5/nc09-fee-on-manual-no-show.log` | `6381ee0493649ea83284b5ce329584173e60d349f945e013cbee833024e0c124` |
| `s5/nc10-drop-one-fee-index-and-key-check.log` | `e3545064c9a9e112916f899553fe3ada5718aa7937f6451f8c95dbae56b4c6f7` |
| `s5/nc10b-drop-one-fee-index-and-key-check.log` | `3f28f443885a3effaaf7429538293c9f0aae4cc328981caa99e38b9d8fe4069c` |
| `s5/nc11-fee-counted-as-charge-line.log` | `d33fa5d6b2c2d932987d1420c6a64d93163d9c1fd83ed0ee464130ece37e5a18` |
| `s5/nc12-drop-signed-in-today-filter.log` | `3200a9537a3356ac01acd93e16745f1d8dcf113b08e2a2c3f8f72bf1cbd5636b` |
| `s5/walkthrough-r6-failed-relative-outputdir/evidence.json` | `5c3133d8982d7b381f5914afd5c62332242697aeb76e2988711ed258741c99d1` |
| `s5/walkthrough-r6-failed-relative-outputdir/runner-output.log` | `99f164afebdcd7e92a21ac1a2c1e5b39bfe2dae1d4fd6c389024a9767d4dda13` |
| `s5/walkthrough-r7-failed-aging-assertion/clock-advances.jsonl` | `244a854d7fa26c984906b6b1a657c489cf81c118090373419e712eb4b99a5e8f` |
| `s5/walkthrough-r7-failed-aging-assertion/evidence.json` | `e76f9b14051deb0a342648b79a22f170f14570f261516fd1b396cd889f4a933a` |
| `s5/walkthrough-r7-failed-aging-assertion/runner-output.log` | `9c61a68e0cb9b52597afe20e932446abbf1d832e9bb5ab8cf103a6a046a15f39` |
| `s5/walkthrough-r8/clock-advances.jsonl` | `2cd502bc9909d0fc279c07e8ff71d4cc98759a2f6000362907477a2e0e70b0a9` |
| `s5/walkthrough-r8/evidence.json` | `476bb527532813f92eb90310822284d5161bee209097c1805c9d1d412161644b` |
| `s5/walkthrough-r8/runner-output.log` | `3a0a41efea4e0ccc5591a6afb68ff0c21d371a7a5f8a50e24bc67d94c98c4876` |
