# ALV-N031 R01: test results

Implementation `3d2da73` (step commits S1-S5 on `01e824c`). Standing 10-minute rule (owner, 2026-12-10). One group exceeded it: S1 g1 (12m22s against a 5-8 minute estimate), disclosed; the owner kept it. Failing runs are kept as evidence, never replaced. Per-slice detail: `docs/design/evidence/ALV-N031/s1..s5/S*_RESULTS.md`.

| Slice / run | Scope | Result | Duration |
|---|---|---|---|
| S1 g1 | 13 classes (new + notification + practice settings) | **159/176**: snapshot isolation not allowed on test databases (calendar read now takes the settings row lock), tests used a random actor id (FK), DBNull parameters, two existing migration tests adapted | 12m22s |
| S1 g2, g3 | the failing classes | 29/31 (moving clock exact-instant check; CHECK before trigger), then 13/13 | 2m58s, - |
| S1 final A / final B | notification schema and migration classes / calendar, settings, schema, API, practice configuration | **75/75** / **101/101** | 6m05s / 6m59s |
| S2 g1, g2 | `ConfirmationReminderJobTests` (10), `BusinessCalendarTests` (4) | 11/14 (three test-data faults), **14/14** | 1m20s, 1m19s |
| S2 g3 | host start with the job: NotificationApi, settings, calendar, FollowUpReminderJob | **56/56**, no job failure lines | 4m22s |
| S3 g1, g2, g3 | display tests | 13/14 and 3/4 (product defects: EF day ordering; AT TIME ZONE needs a Windows zone id), 4/4 | 1m36s |
| S3 final | Display, Job, BusinessCalendar, NotificationApi, NotificationVisibility, FollowUpReminder | **66/66** | 4m55s |
| S4 client | `tsc` / vitest new + notifications / neighbours / vitest after not-configured state | clean / 18/18 / **72/72** / **10/10** | seconds |
| S4 walkthrough r1 | real backend | SETUP failed: two fixture patients shared DOB and phone (duplicate refused) | - |
| S4 walkthrough r2 | real backend | CHECK 1 failed: practice row missing, tab showed version 0 (product gap fixed; spec saves practice info) | - |
| S4 walkthrough r3 | real backend | CHECK 2 failed: helper read only read notices (`status=history`); **r3's CHECK 1 pass is not counted** | - |
| S4 walkthrough **r4** | real backend, injected clock, `-ClockControl`, poll 3 s | **5/5** - the result of record | 28.5 s |
| S4 default path | `notifications-real-backend` without `-ClockControl` | **13/13**; runner line "Clock control: disabled (advance route answers 404)" | 45.1 s |
| S5 baseline | all control filters, clean tree | 10/10 | 92 s |
| S5 NC-1..NC-7 | negative controls | NC-1, 2, 3, 4, 6, 7 caught on the intended assertion; **NC-5 NOT caught** (kept as `nc/NC-5_original_not_caught.log`) | 6m19s |
| S5 T-5 + T-5b | after the test-only hook (owner option A) | 2/2 | 30 s |
| S5 NC-5 revised | T-5 + T-5b | caught by T-5b (real duplicate-key error escapes the pass) | 55 s |
| S5 focused group | Display, Job, BusinessCalendar, NotificationApi, NotificationVisibility*, FollowUpReminder* (substring filter, wider than S3's) | **83/83** | 5m42s |
| S5 NC-1, NC-4 rerun | on the final job file | caught | ~1 min each |
| Listings | mocked `playwright.config.ts` / dedicated config | 252 tests in 19 files, 0 from the new spec / 5 tests in 1 file | - |

## Logs (committed blobs at `3d2da73`)

| Slice | Log | SHA-256 |
|---|---|---|
| s1 | `s1/final_A.log` | `20596581d3117b9a6ade339981d628e39bde2bad6d8bbba2cfbc4b7b7cd98067` |
| s1 | `s1/final_B.log` | `34e7e4ccf7cb0c77e693d3121c4f82faa69774989f56598e7fc1304cd7976e65` |
| s1 | `s1/g1_focused.log` | `aa5f35e0aef9afc3a40bc7a3aec5e81264df0bd555cfdd86fb3a80bac2507c4b` |
| s1 | `s1/g1_started.txt` | `d14de9757b7305e8467f7df7a6fd055da7a514a37c72f992f19352369e0c4a7c` |
| s1 | `s1/g2_rerun.log` | `24252d3fb18ea3ca3e4084adbdd232ff14ce90092c1df8a0ad0fc48272c98386` |
| s1 | `s1/g2_started.txt` | `179551dbb3ef46d072b82e0bb8c5ed57bd83e2563cdb8cb9260a2d1084a550e0` |
| s1 | `s1/g3_rerun.log` | `6c4ccc94574327cebee6ce094ff0700a96ab547348a4f64229268ed46fea3b22` |
| s2 | `s2/g1_job.log` | `79d02bd05bd6cbc8089b6f4af53f95db1c6521cdcbc200682153875962015b64` |
| s2 | `s2/g2_job.log` | `7e4c12e3c0e9d7dc77adaba59bd29ec810b6d563c51698189e8667762c3cb2bd` |
| s2 | `s2/g3_host.log` | `cb22fde800fbdaa0dccb7aad3e3bc3caddb1a36768b1f67346f288921dfd3767` |
| s3 | `s3/final.log` | `295019a3cf5fc216114e3b94650389bf893b1c8f958ec23858f54e71acd5c42f` |
| s3 | `s3/g1_display.log` | `9a6051c7d1c80f35873bd8d6a77931ee67a0f76cfe7f26e1bbfe2d1f37c5e4fc` |
| s3 | `s3/g2_display.log` | `5aced7a2d90c62eb3f1bafd1c464084f6f178cc3d773c3f5cb1eff15e3245255` |
| s3 | `s3/g3_display.log` | `2ecf9c1ed8b9794e432128f8d08835469401204f1af6a1c06390e70824436cdf` |
| s4 | `s4/default-path-notifications.txt` | `3f3c9f876d427941fa31d2be66de285f1adbc18823a644a058e684d51eeb07a0` |
| s4 | `s4/vitest-r1.txt` | `a3b915fa56b964687490494412512dd0eb0cda960e87edab4408fcea73fa5cc7` |
| s4 | `s4/vitest-r2-neighbours.txt` | `f3fd298e4ac85e92f643695a8cd2c20f5421c0ceddb1d9fa7b13e41b6c6a6063` |
| s4 | `s4/vitest-r3.txt` | `867ff8e9290f712ebe362515b4e98213d3d8d6fc57ae1b91e361ae8d222b776b` |
| s4 | `s4/walkthrough-r1.txt` | `0e0d511b21abc8c61606297ea917f2a8bed62d8ef28eeaf831209593affac87a` |
| s4 | `s4/walkthrough-r2.txt` | `1be13e1a24de4236bb4efd077174816b92094e1b880e0f1cdf19a7b77dfac87f` |
| s4 | `s4/walkthrough-r3.txt` | `37593aa60a11a0ee1f311828a315df4792719ab17183b4e45cee4057390fba86` |
| s4 | `s4/walkthrough-r3/clock-advances.jsonl` | `9c486c1fb5e7ffe9acb724deb3d01c9967dd1aafe9a5d1ef897ea789952de860` |
| s4 | `s4/walkthrough-r4.txt` | `6f2e9f75fd32212e430c79bf4cc17a412a46876a7f693855dff9914c18d187fc` |
| s4 | `s4/walkthrough-r4/clock-advances.jsonl` | `81c5d99ef6867898092de737e9bc1a5beb5e66319f53907cd31ce26aa0a43696` |
| s5 | `s5/final_group.log` | `15f3087cee44b89a8f814de4a59669ac24115c39b99ed8df4dc64509f9e970b4` |
| s5 | `s5/list_confirmation_reminders_config.txt` | `bb1d2a95ca7c32f8503c52337ec552e6e27b706a048a4198783702e509137800` |
| s5 | `s5/list_mocked.txt` | `ad41bdff6ba48fb07f1d7a96d7a9f2f9abb2cf6b686509adc9cb555918fcf43f` |
| s5 | `s5/mocked_discovery.txt` | `8e5fd2990027cc975c9f324d04d64d45ccc5db31a84d91a0e754a56ff6f60fad` |
| s5 | `s5/nc/NC-1.log` | `12148ed48fc42826ed0bbee64705a0dc27125f345fab60783e6072779ae4e557` |
| s5 | `s5/nc/NC-2.log` | `768850e80aad2f9a04288d9aa3f38c6313bdd110a1bf3a3ec02bd143a9d3ea64` |
| s5 | `s5/nc/NC-3.log` | `2d4ced6ab113be14049a68e43a9d66bf627c79621206408bd7d121f21c5a1381` |
| s5 | `s5/nc/NC-4.log` | `b7367a961f3dabab7ad8d48099197493c5cf0845da9c13330cd86af6406a05ca` |
| s5 | `s5/nc/NC-5.log` | `22165bb9fb2334bff82e3228b2b93e40902fe7958c67d37717a2dfd43cebff3c` |
| s5 | `s5/nc/NC-5_original_not_caught.log` | `1919a58e57f289a9b009f96babf0742aafc9b5be4354940b147a652a7e1bab6e` |
| s5 | `s5/nc/NC-6.log` | `5ab87ebe55f95644fb3bbde7a190aba30484f03c746a16791472d8218e1be8c6` |
| s5 | `s5/nc/NC-7.log` | `a6f550fba4a64ce937f8e0d40c9898d5407164fa81917d606aafa01bfff302e3` |
| s5 | `s5/nc/baseline.log` | `e883a7f0ad4b09eecbc1ca4b2494f3ded8a0193e9f8b290c2f05271a330cca69` |
| s5 | `s5/nc/negative_controls_summary.txt` | `3b200004febc167c2fd26d85e141c2c7b360edb174106d55f8ca79c115b8b003` |
| s5 | `s5/nc1_nc4_rerun.txt` | `45a1176325d3fc008bf6c08ae744c15b12ff683d13a3f3a6bf57264c7ccb87f6` |
| s5 | `s5/nc5_rerun.txt` | `57b9ec54f7e7dcfdbfdff11d1ab3a7d24fd9e1b92625bfe190ba3560ba55ad5e` |
| s5 | `s5/nc_baseline_run.txt` | `9c6ae736aed3f03340484b8ad6514173e1df4f2a2748fb215a5afa3f554b3c72` |
| s5 | `s5/nc_run.txt` | `d2ef667c95568b94ca8740db773142fd228de1f15a5796781de86c43311e3386` |
| s5 | `s5/t5_t5b_green.log` | `ee27f087a2c18033406e61ac08c9001a933445b870a0eb0d8a3c11967f8f62ee` |
