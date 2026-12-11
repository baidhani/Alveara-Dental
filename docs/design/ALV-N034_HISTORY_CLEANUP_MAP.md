# ALV-N034 screenshot history cleanup: old-to-new commit map

- Date: 2026-12-11. Owner order (Go): remove the two ALV-N034 W4b password screenshots from the **unpublished** history, starting with `35e0d0b`; published commits untouched.
- Removed paths (from every commit in `0b3bcf9..main`; added only in `35e0d0b`):
  - `docs/design/evidence/ALV-N034/walkthrough/W-2_screens/W4b-password-reissued.png` (blob `d74fa9ff0008f1ceee19b81ab1c56724e83620a8`)
  - `docs/design/evidence/ALV-N034/walkthrough/W-3_screens/W4b-password-reissued.png` (blob `f223674c22e4998716e86f7611590c3815badbb8`)
- Range: `origin/main` = `0b3bcf985397163cb65a7cd7ba58abe475a4c58c` (unchanged, still the parent of the first rewritten commit); old tip `22057a1cdd50269779ddc4cef323fc1ad12f7396`, cleaned tip `62fdb7a31b49a043df83d44e522d5087d4f921ee` (this record is committed on top of it).
- Method: `git filter-branch --index-filter 'git rm --cached --ignore-unmatch <the two paths>' -- 0b3bcf9..main`. Authors, dates, messages and every other file unchanged. The 9 commits before `35e0d0b` (#1-#9) keep their SHAs; `35e0d0b` and the 15 commits after it (#10-#25) get new SHAs.
- Original history: kept privately off the remote (local bundle and a local-only branch); not published.
- Review files, handoffs and ZIPs (`.alveara/dist/`, untracked) are byte-for-byte unchanged. SHAs quoted inside them, in commit messages, `EXECUTION_STATUS.json`, `BUILD_STATE.md`, `PROGRESS.md` and the regression ledger are the **old** SHAs; translate them with the table below.

| # | Old SHA | New SHA | Subject |
|---|---|---|---|
| 1 | `68e0b4221cf1449f242ebc21af92c7d500d8654b` | `68e0b4221cf1449f242ebc21af92c7d500d8654b` | ALV-N028 Step 0 (P0-D): add the ALV-N030 obligations to the regression ledger |
| 2 | `0094490badba30006f4439c9be7c6eda4f645f77` | `0094490badba30006f4439c9be7c6eda4f645f77` | ALV-N028 Step 0: repair the stale delegation test (U-105) |
| 3 | `17f8697c4b90e6ed4eb5a7ab0701039de2580fc5` | `17f8697c4b90e6ed4eb5a7ab0701039de2580fc5` | ALV-N028 Step 0: rewrite the stale logo test for the SVG (U-106) |
| 4 | `f8cf523503eeec39d0641ddbfa95f945ced20191` | `f8cf523503eeec39d0641ddbfa95f945ced20191` | ALV-N028 Step 0: classify MfaRecoveryHandoffs and UserPreferences as excluded (U-107) |
| 5 | `aae0a1d376ab0c44d693930c5485393a0f34d01a` | `aae0a1d376ab0c44d693930c5485393a0f34d01a` | Planning: pre-ALV-N028 order, combined brief rev3, Part A review request |
| 6 | `ce5c98dc84e29203b0c60eccf1c13f02ae1c81a4` | `ce5c98dc84e29203b0c60eccf1c13f02ae1c81a4` | Pre-ALV-N028 brief: record Part A review R01 (CHANGES_REQUIRED) |
| 7 | `2a9dfbb7fa135d5cf5515f781ac73ea90166fd03` | `2a9dfbb7fa135d5cf5515f781ac73ea90166fd03` | Pre-ALV-N028 brief rev4, regression amendment for five stories, Part A request R02 |
| 8 | `c6316d3b9975cb537da9c565e83906ad4faee9b3` | `c6316d3b9975cb537da9c565e83906ad4faee9b3` | Pre-ALV-N028 brief: record Part A review R02 (APPROVED_FOR_IMPLEMENTATION, ALV-N034) |
| 9 | `532a7b3f0629c915bed1832dd2492fe457411b5d` | `532a7b3f0629c915bed1832dd2492fe457411b5d` | ALV-N034 server slice: practice setup progress record and /api/setup-wizard |
| 10 | `35e0d0b0d9a5d0e3fb9d57d447ed7ae909038887` | `f9b2b3f8d193059a5b511ae8bf5366bc073520fb` | ALV-N034 client slice: guided Practice Setup wizard and real-backend walkthrough |
| 11 | `e7f1d7e169f90a159d1801416d23e5813bda8683` | `8a1dceeda3597846df73617c155fd24cc7fbdfc8` | ALV-N034: record engineering handoff (R01) |
| 12 | `385a97d4746dc8ba194f1d459ccc267d03b3f38c` | `84d3c33f27a86bd9f6cfedf0960ceafb48f6ab20` | ALV-N034 R02 follow-up: resume after sign-out and after Close guided setup (W-5 3/3) |
| 13 | `c7f2cb2a9a625e323fc72d8fcd25e5332681fd6a` | `1676872d1a3822d251417a5c0bad08d1ea21ac3e` | ALV-N034 R02 follow-up: complete-log rerun W-6 (3/3) |
| 14 | `8c2a16886ce695534c280995e70cca8ade2161af` | `78f61e75852a430ad9e483d29ef81f03023bc467` | ALV-N034: record engineering handoff (R02) |
| 15 | `3230f1c4622b376e860b775b4265906fa281bfef` | `eab6a706b4ae084f012445869a8e5a638702758a` | ALV-N034 R03 fix: keep both wizard walkthroughs out of the mocked Playwright run |
| 16 | `cd1628dd322519259cedf39687b8f725abd05b0b` | `b34436bf5e3b8b265ae0154290233468d400bf45` | ALV-N034: record review R02 and engineering handoff (R03) |
| 17 | `4ed69f6fd896b170936d9b883c60fcf9702b5244` | `de57f850e54cd89a408f3470263106f176b9e104` | ALV-N034: record review approval |
| 18 | `20669f6ca3eab7eccdef0ac15f5affaff197910b` | `094875c561ad3916a5f50512af29cd4e4ed8e0cf` | ALV-N035 brief rev1 and review request R01 (documents only) |
| 19 | `e25db50ab7fb517dd74b4880ae4e7bb6e53ab8fd` | `b1f7405943a2a46154e30b47d752a01ede546b6a` | ALV-N035 brief rev2 and review request R02 (documents only) |
| 20 | `f9a0a2c9ee1f5feee9af5a8e6887802ba5fba758` | `50e344af879f20f96a9820fd38ed9aa28978adb5` | ALV-N035: record brief review R02 approval (documents only) |
| 21 | `951409d11c57079af1cf78f34f3b97267e08c14a` | `263cb20a0f6e82b515802b444c1859f9c5152bcb` | ALV-N035: staff profiles with separate names, contact fields, photo and My profile |
| 22 | `6427e085cb9e8e461cdeecab69b21973d64f81ff` | `a5d77c6db264616244584b02e346057bc816ac41` | ALV-N035: record engineering handoff (R01) |
| 23 | `5d37c1cffa553e3a584e575538a49387275bafc7` | `190a3097df25090535caba993b0bd6f4243fa675` | ALV-N035 R02 fix: unique id-tail labels, transfer, legacy-provider and own-photo proof |
| 24 | `df2954b13535c56dde83eb90f21e21f866cf1302` | `3610c90687c7adbc437fc79cac58cb1b979b1e7b` | ALV-N035: record review R01 and engineering handoff (R02) |
| 25 | `22057a1cdd50269779ddc4cef323fc1ad12f7396` | `62fdb7a31b49a043df83d44e522d5087d4f921ee` | ALV-N035: record review R02 approval |
