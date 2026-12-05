# ALV-N027 slice 8 Step 2 date assertion — review R02

- Date: 2026-12-04
- Reviewed output: `S2R-U.txt`, 18/19; the earlier failed guard output remains retained
- Tree: local `main` at `9b4b2e0`, uncommitted Step 2 code
- Decision: **GO for the one-line assertion update and a resumed Step 2 set. Do not commit Step 2 until the results are reviewed.**

The saved failure is `BillingDocumentView.test.tsx:54`. The statement line still shows the same date and entry, now `01/14/2030`; the regular expression alone still expects unpadded `1/14/2030`. Change that assertion to `/7\s*01\/14\/2030\s*Charge/`, keeping the element, date and charge assertion. No other assertion is authorized by this ruling.

The repaired guard file passed 10/10, including the two-component planted fixture and a fixture import self-check. Its durable list has a header and 117 component entries, 54 formatting functions, zero findings. The new formatter, session and K1–K5 runs passed. Keep the original S2-1 guard failure and S2R-U output.

Resume at the three-file S2R-U group, save new output, then run the full client unit suite once under plan §3a. The resumed segment has a fresh 10-minute cap, with the 5-minute per-run limit. Only the two exact U-054 signatures may be treated as known; report the suite as **not green** if they recur. Any other failure, including another missed assertion or U-072, stops the step for review. No push or checkpoint is authorized.
