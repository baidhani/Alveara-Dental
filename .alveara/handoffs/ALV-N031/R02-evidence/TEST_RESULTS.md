# ALV-N031 R02: test results

## R02 runs (implementation on `d9bc3f4`)

| Run | Scope | Result | Duration |
|---|---|---|---|
| client | `tsc -p tsconfig.app.json --noEmit`; vitest `ConfirmationReminders.test.tsx` | clean; **11/11** | seconds |
| control | old Confirm condition restored temporarily | new vitest fails on `disabled`; restored, SHA-256 identical | seconds |
| T-19 | `ConfirmationReminderJobTests.T19_...` | **1/1** | 25 s |
| control | job appends the patient last name to the reminder key | T-19 fails (`Assert.DoesNotContain() Failure: Filter matched in collection`); restored, SHA-256 identical | ~1 min |
| job class | `ConfirmationReminderJobTests` | **12/12** | 1m10s |

## Carried forward from R01 (unchanged paths)
Every R01 run stands as recorded in `.alveara/handoffs/ALV-N031/R01-evidence/TEST_RESULTS.md`: S1 159/176 first run (kept) then 75/75 and 101/101; S2 14/14 and 56/56; S3 66/66; S4 vitest, neighbours 72/72, walkthrough r1-r3 kept (r3's CHECK 1 not counted) and **r4 5/5**, default-path notifications **13/13** with "Clock control: disabled (advance route answers 404)"; S5 NC-1..NC-7 with the **original NC-5 not caught** (`nc/NC-5_original_not_caught.log`) and the **revised NC-5 caught** by T-5b, focused group 83/83, listings 252/19 and 5.

## R02 logs (committed blobs)

| Log | SHA-256 |
|---|---|
| `r02/R02_RESULTS.md` | `908b91c8df20b24ad204ed662c5ba4dd17e11f3a5584933965c2a6043e9025e7` |
| `r02/client.txt` | `890f3e5cba2c29a9c0d876144ab3bcfef08deecd20c390800e63ab32e6c64a98` |
| `r02/job-class.log` | `10e29acce64526a31373e9e29fbe1a2e1c4ad74d14d9ea48444fbc5281f51529` |
| `r02/nc-confirm-button.txt` | `7bb7c5ca322e5ef1d9591b0a57c55811aaffd31aa7e5527cf08320504d87edd9` |
| `r02/nc-t19.log` | `c6cc25c50e155817ae37c23d2232d0efa090b7f417f1760621b5198928066b04` |
| `r02/nc_t19.py` | `75bb9098ff4788d58b49bf2939fc6d5c29c8bca27b123cd3441387a27db94c6d` |
| `r02/t19-run1.log` | `c8089cad4900293cc5180cce3d794a7b86e950e03d9f238b849aa9e6790d8fc3` |
