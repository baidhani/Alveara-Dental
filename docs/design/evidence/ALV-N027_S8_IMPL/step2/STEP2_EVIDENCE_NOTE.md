# ALV-N027 slice 8 step 2: evidence note

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-04.
- **Plan:** `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 3, step 2 (items 1-10) and §3a.
- **Reviews (committed byte-unchanged in `.alveara/reviews/ALV-N027/`):** step 1 commit review R04 (`S8-STEP1-COMMIT-R04.md`, `34911d5a…`), step 2 code review R01 (`S8-STEP2-CODE-R01.md`, `52470558…`), guard failure review R01 (`S8-STEP2-GUARD-FAILURE-R01.md`, `0c6f98e4…`), assertion review R02 (`S8-STEP2-ASSERTION-R02.md`, `9210df85…`), form guard review R03 (`S8-STEP2-FORM-GUARD-R03.md`, `9f4f8f8b…`), results review R04 (`S8-STEP2-RESULTS-R04.md`, `f1c6ff79…`).
- **Hashes:** committed-blob SHA-256 (`git show <commit>:<path>`).
- **Final result:** the full client unit suite is **2797/2798, not green**: its only failure is U-054's line-68 signature (an exact match to the frozen text). Everything else in step 2 passed.

## What step 2 adds

- `time/dateFormat.ts`: the screen date-format store (notifies only on a real change), `formatYmd`, `useDateFormat()`, `printDate`, `ymdOf`.
- `formatInstant` and `showInstant`: the date part follows the practice format (built from the exact practice-zone parts); the time part is unchanged. `formatDateOnly` follows it too (its viewer-locale options were removed). New `practiceClockParts`.
- `AuthContext`: sets the format on every identity load, resets to MDY on sign-out, keeps it on a failed refresh.
- The Date format settings control (`DateFormatPanel`, its own save, then an identity refresh). Toast corrected under code review R01 to "Date format saved. Printed documents are unchanged." - it no longer promises that screens updated, since a later identity refresh can fail.
- Group A's five direct date sites converted; the restore-drill label is the named exception (`printDate`, 12-hour time).
- `useDateFormat()` in all 117 components that render a formatted date (98 files).
- The hard guard and per-component hook check (`test/dateFormatCheck.ts`, `test/dateFormatGuard.test.ts`).
- Form inventory row 47b and its `INL` allowlist entry (form guard review R03).
- The implementation plan's step 1 wording now describes the two exact CHECK pins and the direct-SQL behaviour proof (step 1 commit review R04).

## Runs, in order (each output kept)

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| S2-0-typecheck | `S2-0-typecheck.txt` | exit 0 | 11 s | `a71dc6a267019573e7c6069e3a0a723a4ee9ea95fe1db5ffd84287eff085c235` |
| S2-1-guard | `S2-1-guard.txt` | **4/9, failed** (see repair 1) | 8 s | `4b16b17e77c37f2c69b3bf64b882682fe12527cc64443b5126e4fde2f155e596` |
| S2R-0-typecheck | `S2R-0-typecheck.txt` | exit 0 | 12 s | `75a735672891bd7658d5a8cefd33ab243f8ece9fd4568397e8f54a3ca8b94be6` |
| S2R-1-guard | `S2R-1-guard.txt` | 10/10 | 9 s | `a8f14330d75bfdf3afedd3319e23bd4c8b8ee4a57c6c9083f4be73ede673c9b2` |
| (list) | `S2R-1-hook-renderers.txt` | 117 rendering components, 54 formatting functions, 0 findings | - | `e281ed815fdec04935fc9d4baeca9d0961b8892102a344486403ae0ddb253831` |
| S2R-2-dateFormat | `S2R-2-dateFormat.txt` | 8/8 | 4 s | `361d23183c44ffda3f63f2a5558b13565e9cef6c6e9c7d85fc17dfb6d0e01411` |
| S2R-3-AuthContext.dateFormat | `S2R-3-AuthContext.dateFormat.txt` | 4/4 | 4 s | `c48717607e537dcb7742fb6d1556c4daae217b953591255bfd5e376611ca41c8` |
| S2R-K1 | `S2R-K1.txt` | 25/25 | 3 s | `f2e340ddb52d1e59d0a4fdb9884998ba3fd96169a7b05f367298d591d801448d` |
| S2R-K2 | `S2R-K2.txt` | 24/24 | 3 s | `58343d861918db970fae0a2db0e9816b8e3c84de79dca2b94e1569879e049ba3` |
| S2R-K3 | `S2R-K3.txt` | 43/43 | 6 s | `226fbc0bdadcd26bc2095f107f412a1eb27fb595f6378d85541755bb103f4866` |
| S2R-K4 | `S2R-K4.txt` | 39/39 | 21 s | `16ad8a726e6c55c5a39b2a969f650064083b73df2788ce8282434df3c4571fa7` |
| S2R-K5 | `S2R-K5.txt` | 35/35 | 13 s | `99c66d2d0b1a1f0c2eae561193fc078d2b1e76ce8fe425fe6c20f2c8ca0b79b8` |
| S2R-U | `S2R-U.txt` | **18/19, failed** (see repair 2) | 7 s | `acfcb9d039162870063e65c0a0eea1396300751a507e3b564531859af6ee5d12` |
| S2R2-U | `S2R2-U.txt` | 19/19 | 7 s | `00ea84cf2d5b70383f9bada914a1cf832b738bc7c1e60f7fd57868904e194c10` |
| K-full | `K-full.txt` | **2795/2798, failed**: 2 U-054 + 1 form guard (see repair 3) | 223 s | `11c2a901256ba323d4fae1cbec9e901f36981f04ad075b7fb49caf820888630d` |
| S2R3-formGuard | `S2R3-formGuard.txt` | 8/8 | 3 s | `41f9446c0094677a18f39bd19005132d79356bf2cde123593c621063e1fd38dc` |
| K-full-2 | `K-full-2.txt` | **2797/2798, not green**: U-054 line 68 only | 222 s | `acce634d621b90908c00b2f508abf3ba29ba775d2ab82efc51ee8d039240ff2d` |

## Repairs, each approved before it was made

1. **Hook-fixture harness (guard failure review R01).** In S2-1 the two real-source checks and both guard fixtures passed, but all five hook fixtures found no rendering component at all: the in-memory compiler host did not resolve the fixtures' `./fmt` import. Repair, test code only: explicit resolution of relative imports between the virtual files; a self-check (`importTarget`) on every hook fixture, with its own negative case, so an unresolved import can never yield an empty result; and the real-source list written to `S2R-1-hook-renderers.txt` (path from `DATE_FORMAT_RENDERERS_FILE`), with the test checking the file exists and holds one line per component. The guard file went from 9 to 10 tests. S2R-1 then passed 10/10, including R03's two-component fixture.
2. **A missed assertion (assertion review R02).** `BillingDocumentView.test.tsx:54` was a regular expression with escaped slashes, `/7\s*1\/14\/2030\s*Charge/`, which my search for old-format dates did not match. The screen showed the same statement line and date in padded MDY (`701/14/2030Charge`). The one line now expects `/7\s*01\/14\/2030\s*Charge/`.
3. **Form registration (form guard review R03).** The first full suite (K-full) also failed `formPresentationGuard.test.ts`: the new `DateFormatPanel` form was in no surface and not in the allowlist. Repair: form inventory row 47b (INLINE settings, keep - as row 47, Visit workflow) and one `INL` allowlist entry. The guard itself is unchanged.

## Known failures (§3a)

- K-full: both U-054 signatures (line 68 and line 89), exact matches.
- K-full-2: only the line-68 signature, an exact match; the line-89 test passed on that run (recorded as an observation, not a fix). U-072 did not fail in either run.

## Expected assertion changes (§2), each tied to an entry point, same element and date

- `practiceTime.test.ts` (`formatInstant`, `showInstant`, `formatMoment`): unpadded US dates and the month-word moment style became padded MDY; the Buddhist-calendar case now expects the Gregorian practice day; new cases for each format, the date line and a leap day.
- `dateOnly.test.tsx` (`formatDateOnly`): expectations computed with `toLocaleDateString` became explicit MDY text, plus each format.
- `AppShell.practiceZone.test.tsx` (3), `BillingDocumentView.test.tsx` (7 assertions, including repair 2, and one comment), `TreatmentPlanAnswers.test.tsx` (2: was the browser's `toLocaleString()`, now `showInstant` as the screen writes it).

## Authoring note

To find the components that needed the hook, the static check was run three times as a plain Node script (an analysis of the source, not a test run) before the vitest runs above. It is not evidence; the runs above are.
