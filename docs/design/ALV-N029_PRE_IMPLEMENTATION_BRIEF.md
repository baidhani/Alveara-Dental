# ALV-N029 Pre-Implementation Brief: DentalKeep Scheduled Login Theme Rotation

**Status:** Revision 5, final; committed as a documentation-only change on the owner's Go (2026-12-09). The plan item 65a wording change it relies on was committed separately in `6cdb0a6`. ALV-N029 stays `PLANNED`; implementation and test runs each need separate approval.

**Story:** ALV-N029, execution plan v4 item 65a. Status `PLANNED`, acceptance placeholder 0/5 in `EXECUTION_STATUS.json` until this brief is approved.

**Dependencies:** ALV-N020-C01, ALV-N027, ALV-N033 (all COMPLETE).

**Order:** ALV-N027 → ALV-N033 → **ALV-N029** → ALV-N028. ALV-N028 waits until ALV-N029 closes and U-105 is fixed and verified before the regression candidate is frozen (owner, 2026-12-09).

**Regression route:** ALV-N029 is already under the post-Gate-E deferred-regression route (amendment of 2026-11-12; `.alveara/PROGRAM_REGRESSION_LEDGER.md` authority line). It closes on focused proof with `fullRegression: "DEFERRED_TO_ALV-N028"` and `releaseCertified: false`.

## 0. Rulings and changes

### 0.1 Decisions (all decided, owner 2026-12-09)
| Id | Decision |
|---|---|
| D-1 | An administrator-chosen ordered list rotates, not the whole catalog. |
| D-2 | All boundaries use the practice's configured time zone, never the server machine's zone. |
| D-3 | An unusable entry is skipped (section 3.5). Inactivating an image that is in the rotation list is allowed. The saved fixed background keeps its inactivation protection (3.6). |
| D-4 | The image-link grace covers the current and previous period only, and uses the same resolved selection as the sign-in page (3.7). |
| D-5 | The migration's `Down` is allowed; it loses only the rotation configuration. |
| D-6 | If the real-backend runner has no clock control, the walkthrough crosses boundaries with a date fixture that moves the stored start date and both epoch dates back together in the walkthrough's own database, and the boundary arithmetic is proven by pure tests. |
| D-7 | 2 to 12 entries. A start date that is *changed* must be today or later and within one year, and for Weekly must fall on the configured week-start day (no silent rounding). An unchanged start date that has since passed stays valid (3.8). |
| D-8 | Random order uses a stored server-generated seed, renewed only by "Shuffle again". A renewed order takes effect at the **next** practice-local daily or weekly boundary, never mid-period (3.4.1). |
| D-9 | No history is kept. The no-repeat guarantee holds while the schedule settings and the usable backgrounds stay unchanged. A catalog or schedule-settings change can alter the current or previous period's resolved background (3.5). |

### 0.2 Changes from revision 3 (revisions 4 and 5)
| Area | Revision 3 | Revision 4 and 5 |
|---|---|---|
| **Revision 5:** a second shuffle | revision 4 promoted the pending order to current and kept only two orders, so a shuffle requested during the first period of a new order discarded the order that governed the previous period; the outgoing image link then resolved yesterday or last week with the wrong order | up to **three** orders are kept: the one governing the previous period, the active one, and any scheduled one. An order is deleted only once it governs neither the previous, the current nor a future period, so the outgoing link works through the end of its grace period (3.4.1) |
| "Shuffle again" timing | the seed is renewed, with no effective time | the new order starts at the **next** practice-local boundary; the current period keeps the old order; the previous-period image link resolves the outgoing background with the old order (3.4.1) |
| Weekly start date | normalised to its week's start day | must **be** the week-start day; a non-matching date is refused, never rounded back (3.8) |
| Unchanged start date | every save re-validated "today or later" | only a *changed* start date is validated; unrelated saves keep a passed start date (3.8) |
| D-9 exception | in the brief only | in the plan wording and in AC-4, AC-5 and AC-9; the walkthrough checks the drop-out, then no repeats with the usable set held steady |

Revision 3 corrected the random cycle boundary (two backgrounds alternate; for three or more only positions 0 and 1 are swapped), made the rotation run over usable entries only, introduced the one shared resolver, showed the fixed background until the start date, and kept its inactivation protection in every mode. Revision 2 added daily rotation and random order.

### 0.3 Owner direction for revisions 2 to 4 (carried)
- **Daily and weekly schedules.** Daily changes at practice-local midnight. Weekly changes at practice-local midnight on the configured week-start day.
- **Random order** stays stable for the whole day or week, including across restarts, and never repeats consecutively while at least two selected backgrounds are usable.
- **Fallback and the image-link grace** apply to both schedules.
- **Revision 4:** "Shuffle again" takes effect at the next boundary; a weekly start date must fall on the week-start day; an unchanged passed start date does not block unrelated saves; the D-9 exception is carried into the plan and the acceptance criteria.

## 1. What the plan requires (item 65a, as amended in `6cdb0a6`)
- **Scope:** an automatic scheduling mode for the curated local login-theme catalog. Manual selection stays available. Scheduling offers a daily or weekly schedule, in sequential or random order, over an administrator-selected list. It changes only *which* already-approved bundled image or active administrator-added derivative is shown. No external content, no new upload capability, no new authentication path.
- **Acceptance (as committed in `6cdb0a6`):**
  - Daily changes at practice-local midnight. Weekly changes at practice-local midnight on the configured week-start day.
  - The saved fixed background shows until the rotation start date. A weekly start date falls on the week-start day.
  - "Shuffle again" takes effect at the next daily or weekly boundary.
  - The selection is the same for every user at a given instant, and stable for the whole day or week across restarts, time-zone and DST boundaries, and empty or missing-catalog recovery.
  - Random order never repeats consecutively while at least two selected backgrounds are usable and the schedule settings and usable backgrounds stay unchanged (D-9). A catalog or settings change can alter the current or previous period's resolved background.
  - The image link serves only the current and previous period's resolved backgrounds.
  - Changes are validated, concurrency-safe and audited, with a safe fallback.
  - No PHI, credential, browser identity or client fingerprint influences the selection.
- **Required coverage:**
  - both schedules and both orders;
  - transitions between modes, and the start date;
  - local boundaries and DST cases;
  - restart stability;
  - both repeat cases (cycle boundary and fallback), and the shuffle boundary;
  - invalid configuration rejected;
  - missing-asset fallback and the image grace;
  - the fixed background's protection;
  - authorization denial;
  - audit evidence;
  - login security and accessibility unchanged.

## 2. What exists (survey at `be1830b`)

| Area | Today | Source |
|---|---|---|
| Settings | one singleton row `LoginPresentationSettings`: `BackgroundKind` (Bundled/Added), `BundledKey`, `AddedImageId`, `DisplayMode` (Tile/Stretch/Fill), footer notice, `RowVersion` | `LoginPresentationEntities.cs` |
| Bundled catalog | 5 fixed keys in code, default `teal-doodle` (Tile); the client keeps a matching asset map, and an architecture test keeps the two lists equal | `LoginBackgroundCatalog.cs` |
| Added images | up to 30 active, server-generated derivatives; inactivated, never deleted (database triggers); each has `SuggestedDisplayMode` | `LoginBackgroundImage` |
| Public read | `GET /api/public/login-presentation` (anonymous, rate-limited, `no-store`) resolves the selection, falling back to `teal-doodle` Tile for an invalid bundled key, or a missing, inactive or file-less added image (logged as `login_background_fallback`) | `LoginPresentationService.GetPublicAsync` |
| Public image | `GET /api/public/login-background/{sha}.{ext}` serves an added derivative **only if it is the current selection** | `OpenSelectedAsync` |
| Writes | `PUT /api/config/login-presentation` (permission `ManageLoginPresentation`, optimistic concurrency, audited `LoginBackgroundSelected`); catalog changes take the transaction-scoped app lock `LoginBackgroundCatalogGuard`; the selected image cannot be inactivated (`background_in_use`, plus database triggers 51276-51279 as the backstop) | service, controller |
| Time | `IPracticeClock`: `UtcNow`, `PracticeTimeZone`, `StartOfPracticeDayUtc(date)`, the single DST-safe day-boundary rule; injectable in tests | `PracticeClock.cs` |
| Backup and export | settings and images are in `ExportDomainCatalog`; restore checks every active image has its file | `ExportDomainCatalog.cs:60`, `LoginBackgroundRestoreCheck` |
| Client | `SignInScreenTab.tsx` (184 lines), `LoginLayout.tsx`, `loginPresentationApi.ts` | |

## 3. Proposed design

### 3.1 One resolver, computed and not stored
- **`Resolve(instant)`** is a pure function of **(the stored configuration including the saved fixed background and the seed, the catalog state at the time of the read, the instant)**. It returns a theme: a bundled key or added image, and a display mode.
- **Every caller uses it:** the public read, the image route (for the current and previous period), and the administrator's preview.
- **No timer, hosted service or per-period write exists.** A restart cannot skip, repeat or re-draw a period, and two servers or requests at the same instant agree.
- **Fixed background fields:** they stay as they are and are never cleared by scheduling. They are what Manual mode shows, what shows before the rotation start date, and what Manual restores.

### 3.2 Periods and boundaries (practice time zone, D-2)
- **Practice date of an instant:** the practice-local calendar date `d` with `StartOfPracticeDayUtc(d) <= instant < StartOfPracticeDayUtc(d + 1)`. This is the repository's one DST-safe day rule: a missing midnight starts the day at the first instant that exists, and a doubled midnight starts it at the earlier one.
- **Daily:**
  - Period index `p` = calendar days from the rotation start date to the instant's practice date.
  - It changes at practice-local midnight.
  - A 23- or 25-hour DST day is one period.
- **Weekly:**
  - The start date is always a week-start day (3.8), so no normalisation is needed.
  - `p` = whole weeks from the start date to the week containing the practice date.
  - It changes at practice-local midnight on the week-start day.
  - A 167- or 169-hour DST week is one period.
- Counting calendar dates, not elapsed hours, is what makes both schedules DST-proof. The arithmetic is a pure function, tested without a database.

### 3.3 Mode and the rotation start date
- **Manual:** `Resolve` returns the fixed background, with the existing fallback to `teal-doodle` Tile when it cannot be shown.
- **Scheduled, before the rotation start date** (instant earlier than the start of its practice day): `Resolve` returns the **fixed background**, exactly as Manual does. Turning scheduling on with a future start date therefore changes nothing on the sign-in page until that midnight.
- **Scheduled, from the start date on:** period `p >= 0`; the rotation decides (3.4, 3.5). Negative indexes no longer occur.
- **The start date** must be today or later, within one year, when it is saved (D-7). A start date saved earlier naturally lies in the past later on, which is fine.

### 3.4 Order over the usable entries
**Usable entries `U`:** the list entries, in list order, that can be shown now (3.5). `M = |U|`. If `M = 0`, `Resolve` returns `teal-doodle` Tile, as in 3.5.

**Sequential:** `U[p mod M]`.

**Random (D-8):** random order is computed within an **epoch**: a stored `(seed s, epoch start date e, preceding background k)`. Here `q` = the period index counted from `e` (3.2 with `e` in place of the rotation start date), and `k` is the background that showed in the period just before `e` (3.4.1).
- `M = 1`: `U[0]`.
- `M = 2`: alternation.
  - If `k` is in `U`, the epoch starts with the other entry.
  - Otherwise it starts with `U[HMAC(s, "start") mod 2]`.
  - Period `q` then alternates from that start.
- `M >= 3`: cycles of `M` periods, `c = floor(q / M)`, `i = q mod M`.
  - The raw order of cycle `c` is `P(c)`, a Fisher-Yates permutation of `0..M-1` driven by HMAC-SHA256 over `(s, M, c)`.
  - **Boundary rule:** cycle `c` swaps positions 0 and 1 when its first element equals the element before it:
    - for `c >= 1`, that is the raw last element `P(c-1)[M-1]`;
    - for `c = 0`, it is `k`'s position in `U`, if `k` is usable.
  - **Why this is not recursive:** the swap changes only positions 0 and 1, and `M - 1 >= 2`, so a cycle's last element is never moved. After the swap, the new first is the old second, which differs from the only element equal to the predecessor.
  - Period `q` shows `U[order(c)[i]]`.
- **Properties while the schedule settings and the usable set stay unchanged (D-9):**
  - each usable background appears once per cycle;
  - no consecutive repeat when `M >= 2`, including at cycle boundaries and at the start of an epoch;
  - the same background for the whole period, for every caller, and after any restart;
  - constant work per call.

#### 3.4.1 Epochs and "Shuffle again"
- **Stored epochs:** rows of a small table `LoginThemeRotationEpochs`, each `(start date, seed, preceding background)`, with the start date unique.
- **Resolution:** for any period, `Resolve` uses the epoch with the **latest start date on or before that period's start date**. The choice depends only on stored rows and the instant, so it survives restarts, and the same rule picks the epoch for the current period and for the previous period (3.7).
- **What is kept:** an epoch is kept while it governs the **previous period**, the **current period**, or **any future period**. At most three rows are therefore needed:
  - the order that governed the previous period (kept for the image-link grace);
  - the active order;
  - one scheduled order.
- **Pruning:** an epoch is deleted only in a save transaction, and only when it governs none of the three. Pruning never changes what any of those periods resolves to.
- **First Random save:** one epoch `(rotation start date, new seed, the fixed background)`. A rotation that begins right after the fixed background therefore does not open with the same image.
- **"Shuffle again"** (`newRandomOrder`), inside the save transaction:
  1. Compute the **next boundary**: tomorrow (Daily) or the next week-start day (Weekly), as a practice-local date. If the rotation has not started yet, use the rotation start date; the epoch starting there is simply re-seeded.
  2. Set `k` = `Resolve(the current period)`, the background shown now, which becomes the predecessor of the new order.
  3. Insert the epoch `(next boundary, new seed, k)`, or replace the seed and `k` of an existing epoch that starts at that boundary. A second "Shuffle again" in the same period therefore replaces only the scheduled order.
  4. Prune (above).
  - The epoch governing the current period, and the one governing the previous period, are never modified by a shuffle.
- **Effect at the boundary:**
  - The current period, until the boundary, keeps its order. Nothing changes mid-day or mid-week.
  - From the boundary, the sign-in page uses the new order.
  - Its first period never repeats `k` when at least two backgrounds are usable.
  - The previous-period image link (3.7) resolves the period before the boundary with the epoch that governed it.
  - That remains true for the whole grace period, even if another shuffle is requested during the new period, because the outgoing order is still "the order governing the previous period" and is kept.
- **Worked example (Daily):**
  - Order A governs up to day D.
  - On day D, a shuffle schedules order B from D+1.
  - On D+1, a second shuffle schedules order C from D+2. A is kept, because it governs D, the previous period. The rows are A, B and C.
  - Through the end of D+1, the link for D's background resolves with A.
  - On D+2, A governs neither D+1, D+2 nor the future, so the next save prunes it.
- **Other schedule changes** (period, order, week-start day, the list, display modes) apply immediately, as revision 3 specified. Changing to Random, or between Daily and Weekly while Random, inserts an epoch starting at the current period with `k` = the previous period's background, and deletes any scheduled epoch; the audit says so. Under D-9 such changes may alter today's or this week's background, and the previous period's.

### 3.5 Usability and fallback
**An entry is unusable** at read time when:
- its bundled key is not in the catalog; or
- its added image is inactive, has no row, or has no file; or
- its mode is Tile where tiling is not allowed.

**The fallback is built into 3.4.** The rotation runs over `U`, the usable entries only. An unusable entry therefore never takes a period, and no separate "next entry" or "no-repeat" step exists. This removes revision 2's fallback-induced repeat. For example, with A, B and C where B is unusable, revision 2 sequential could show A then C then C; now it rotates A, C, A, C.

**No usable entry, or an empty list:** the deployment default `teal-doodle` Tile, logged as `login_background_fallback` with reason `rotation_empty`. An entry found unusable is logged once per read with reason `rotation_entry_unusable`.

**The stated exception (D-9):**
- The no-repeat guarantee holds while the schedule settings and the usable backgrounds stay unchanged.
- `U` is evaluated against the catalog *as it is now*. If an image becomes unusable or usable again, or a schedule setting changes, `M` or the order is rebuilt, and the current **or previous** period's resolved background can change immediately.
- The guarantees hold again from that state on. No history is kept, so a repeat across such a change is possible and accepted.
- The plan wording and AC-4, AC-5 and AC-9 carry this exception.
- The administrator's preview states it when an entry is unavailable.
- "Shuffle again" is **not** such a change: it waits for the next boundary (3.4.1).

### 3.6 Inactivation protection
- **The saved fixed background:** if it is an added image, it **cannot be inactivated in any mode**, with the existing `background_in_use` (409), extended from "Manual and selected" to "saved as the fixed background". This holds in Manual, before the start date (where it is shown), and after it (Manual restores it).
  - The protection covers **only** this background.
  - The database triggers 51276-51279 are reviewed during implementation. If any assumes "selected implies shown", its message and check are adjusted in the migration, and a test pins the new behaviour.
- **Images in the rotation list:** inactivation is allowed (D-3). The entry drops out of `U` (3.5), and the editor shows it as unavailable.

### 3.7 The image route uses the same resolver (D-4)
- An added derivative is served if and only if it equals `Resolve(now)` or `Resolve(start of the current period − 1 tick)`, i.e. the theme of the previous period. It must also be active and have its file.
- **Daily:** today and yesterday. **Weekly:** this week and last week.
- **Before the start date, or in Manual:** the previous period is the fixed background itself, so the route serves exactly what the sign-in page could have shown.
- **On the first day or week of a rotation:** the previous period resolves to the fixed background (3.3), so a page loaded just before the start keeps its image.
- **No new route, no listing.** At most two images are servable at any instant, both computed by the function the sign-in page uses.
- **Across a "Shuffle again" boundary:** the previous period is resolved with the epoch that governed it, so it is the outgoing background, under the old order.
- **Across a catalog or settings change:** the previous period is resolved against the current state (D-9).

### 3.8 Configuration and validation
**Write route:** `PUT /api/config/login-presentation` gains optional fields:
- `mode`: `Manual` or `Scheduled`;
- `period`: `Daily` or `Weekly`;
- `order`: `Sequential` or `Random`;
- `rotation`: an ordered list of `{kind, bundledKey | addedImageId, displayMode}`;
- `weekStartDay` (Weekly only);
- `startDate`;
- `newRandomOrder`: a boolean that asks for a fresh seed.

**Validation, each failure a 400 with a stable code and nothing written:**
- 2 to 12 entries when Scheduled;
- no duplicate theme;
- every bundled key in the catalog;
- every added image existing and active at save time;
- display modes in the allow-list, with Tile only where allowed;
- `period` and `order` from their lists;
- `weekStartDay` a weekday name, and only with Weekly;
- `startDate`, **only when it is changed** (it differs from the stored value, or there is no stored value):
  - a valid date, today or later (practice date), within one year;
  - for Weekly, it must fall on the configured week-start day (`start_date_not_week_start`). It is never rounded.
- an omitted or unchanged `startDate` is kept, even if it has since passed, so unrelated settings (footer notice, fixed background, list entries, display modes, order) can be saved without replacing it;
- a change of `period` to Weekly, or of `weekStartDay`, re-checks the stored start date against the week-start rule; if it does not match, the save needs a new start date that passes the rules above (`start_date_not_week_start`);
- `newRandomOrder` only with Random;
- no client-supplied seed.

**Seed:**
- It is set the first time Random is saved, and renewed only by `newRandomOrder`, which takes effect at the next boundary (3.4.1).
- A save that only changes the list keeps the seed. Because the permutation is keyed on `M`, a changed list re-shuffles immediately (D-9).

**Concurrency:**
- Optimistic concurrency on the settings `RowVersion` (409 on a stale version).
- Rotation rows and the seed are written in the same transaction, under `LoginBackgroundCatalogGuard`. That makes "save a rotation" versus "inactivate an image" one decision on current data.

### 3.9 Audit
New audit events, written in the same transaction:
- `LoginThemeModeChanged`, with the before and after modes;
- `LoginThemeRotationChanged`, with period, order, entry count and names or keys, week start, start date, and "random order renewed: yes/no, effective <date>" (or "scheduled order dropped"). **Never the seed value.**

A save that changes nothing writes no audit row.

### 3.10 Client
**Configuration, sign-in screen tab:**
- a Manual / Scheduled choice;
- the fixed background picker, always present and labelled as the background "shown in Manual and until the rotation starts";
- in Scheduled mode:
  - Daily / Weekly;
  - Sequential / Random;
  - an ordered list editor (add from the catalog, remove, move up or down, display mode per entry);
  - week-start day (Weekly only);
  - start date;
  - "Shuffle again" (Random only).
- A server-computed preview: the current and next three periods with their dates and themes. It includes "until <start date>: <fixed background>" when the start date is in the future, "new random order from <date>" when a shuffle is scheduled, and a note when an entry is unavailable (D-9).
- The start-date picker for Weekly offers only week-start days. The server rule is still authoritative.

**Sign-in page:** no change. It renders whatever the public read returns.

**Standards:**
- keyboard-operable and labelled;
- both themes;
- axe clean;
- dates in the practice's date format.

### 3.11 Data and migration
- **New columns** on `LoginPresentationSettings`:
  - `ThemeMode` (default `Manual`);
  - `RotationPeriod`;
  - `RotationOrder`;
  - `RotationWeekStartDay`;
  - `RotationStartDate` (`date`);
  - (no seed columns: the random orders live in `LoginThemeRotationEpochs`, below).

  All are nullable except `ThemeMode`.
- **New table** `LoginThemeRotationEpochs`: `StartDate` (`date`, unique), `Seed` (`binary(16)`), preceding background (a bundled key, or an added-image id plus display mode; nullable). At most three rows by the pruning rule (3.4.1), with a test pinning it.
- **New table** `LoginThemeRotationEntries`: `Position`, `Kind`, `BundledKey`, `AddedImageId` (foreign key to `LoginBackgroundImages`, restrict), `DisplayMode`; check constraints matching the existing row rules.
- **Existing databases** upgrade to `Manual` with no entries; the visible behaviour is unchanged.
- **`Down`:** allowed (D-5).
- **Wiring for the new tables:** add both to `ExportDomainCatalog` (U-020 lesson), `RealMigrationInventory`, the restore check (a list entry pointing at an inactive image is acceptable) and the backup.
- **Export:** the seed is exported as configuration; it is not PHI.

### 3.12 What does not change
- Authentication, the login form, rate limits, CSRF and the `no-store` header.
- The upload pipeline and its limits.
- The 30-active-image cap.
- The bundled catalog.
- The Manual behaviour.

## 4. Out of scope
- Periods other than daily and weekly; per-user or per-device themes; a fresh draw on every page load.
- Rotation of the footer notice.
- Any selection input from cookies, headers, IP or account.
- New bundled images or changes to the upload pipeline.
- A history of what was shown (D-9).

## 5. Acceptance criteria (proposed: 9)
On approval, the status placeholder of 5 becomes 9.

1. **AC-1 Modes, transitions and start date.**
   - An administrator with `ManageLoginPresentation` switches between Manual and Scheduled, between Daily and Weekly, and between Sequential and Random. Returning to Manual restores the fixed background unchanged. Each change is audited.
   - With a future start date, the fixed background shows until that practice-local midnight and the rotation from it.
   - A changed start date before today, more than one year ahead, or (Weekly) not on the week-start day is refused with its code and never rounded.
   - Saving unrelated settings with an unchanged start date that has passed succeeds and keeps it.
   - Changing to Weekly or changing the week-start day with a non-matching stored start date requires a new one.
2. **AC-2 Daily boundaries.**
   - The selection changes exactly at practice-local midnight: one instant before shows the old theme, midnight the new.
   - Tested in at least two practice zones (one with DST, one without), with the host's own zone set differently.
   - Includes the spring-forward and fall-back days (one period each) and a zone whose DST change happens at midnight.
3. **AC-3 Weekly boundaries.**
   - The selection changes exactly at practice-local midnight of the week-start day, for at least two week-start days, and at no other midnight.
   - The same zones, a DST week in each direction, and a year boundary.
4. **AC-4 Random order, repeats and "Shuffle again".**
   - For a fixed configuration, every period of both schedules gives the same background for every caller and after a restart.
   - Each usable background appears once per cycle.
   - **Cycle-boundary repeat case:** for M = 2, 3, 4 and 12, over at least 1,000 consecutive periods in both schedules, no two consecutive periods show the same background. A seed is searched for whose raw permutations collide at a boundary, and the test shows the swap applies. For M = 2 the sequence alternates.
   - **Shuffle boundary, both sides:** after "Shuffle again" mid-period, in both schedules:
     - the current period's background is unchanged up to one instant before the next boundary, after the save and after a restart;
     - from the boundary, the new order applies (it matches the new seed's sequence), after a restart too;
     - the first new period does not repeat the outgoing background when at least two are usable;
     - at the boundary, the previous-period image link serves the outgoing background computed with the old order, and not the new order's predecessor;
     - two shuffles in one period leave one scheduled order;
     - **a second shuffle during the new order's first period keeps the outgoing image link (Daily and Weekly):** let a shuffle take effect at a boundary; during the new period, request another shuffle; restart the host; the outgoing background's image link still loads at the start of, in the middle of, and one instant before the end of the grace period (the new order's first period), and from the next boundary returns 404 **only if neither the current nor the previous period then selects it**. The sign-in page meanwhile shows the new order, and then the second scheduled order from its boundary.
       - **404 case:** uses three distinct usable backgrounds, arranged so the outgoing background is selected by neither of the two periods after its grace ends; the link is then 404.
       - **Two-background case, A → B → A (tested separately):** with two usable backgrounds, A is outgoing, B is shown during the grace period, and A is current again at the next boundary. A's link stays valid throughout, because A is the current period's selection, and later the previous period's;
     - a shuffle before the rotation start applies from the first rotation period.
   - Other saves keep the seed.
   - **Exception (D-9):** these guarantees are asserted only while the schedule settings and usable backgrounds stay unchanged. A test documents that a catalog change can alter the current period's background.
5. **AC-5 Sequential order, fallback repeats and restart stability.**
   - Sequential follows list order over the usable entries.
   - **Fallback repeat case:** with one or more entries unusable (inactive image, missing row or file, invalid key or mode) and the usable set then held steady, in both orders and both schedules, no two consecutive periods show the same background while at least two entries are usable. This includes the revision 2 counter-example (A, B unusable, C).
   - No usable entry, or an empty list, gives `teal-doodle` Tile. Each fallback is logged with its reason.
   - A restarted host (a second host on the same database) gives the same theme for every instant tested, in both orders.
6. **AC-6 Validation and concurrency.**
   - Every rule in 3.8 is refused with its stable code, and nothing is written.
   - A stale `RowVersion` gives 409.
   - A rotation save racing an inactivation is decided under the catalog lock.
   - Two concurrent saves leave one winner.
   - A client-supplied seed is refused.
7. **AC-7 Public surface and the shared resolver.**
   - The public read and the image route use the same `Resolve`. A test asserts that the image served for the previous period is exactly the previous period's public-read result, including on the first day or week of a rotation (the fixed background) and in Manual.
   - The route serves only the current and previous period's resolved added images (today and yesterday; this week and last week); anything else is 404.
   - Both routes stay anonymous, rate-limited and `no-store`.
   - No request attribute influences the result: a test varies cookies, headers and the signed-in account.
8. **AC-8 Protection, authorization, audit, migration.**
   - The saved fixed background, if it is an added image, cannot be inactivated in Manual, in Scheduled before the start date, or in Scheduled after it (409 `background_in_use`).
   - An image only in the rotation list can be inactivated.
   - Without `ManageLoginPresentation`: 403 and nothing written. Without sign-in: 401.
   - Audit as in 3.9, with the seed never in an audit row, a log line or a public response (scan). A no-op save writes no audit row.
   - `Up` keeps an existing manual selection. `Down` and a re-`Up` succeed.
   - Both new tables are in the export catalog and the migration inventory, and the restore check passes with a rotation configured.
9. **AC-9 UI and real-backend proof.**
   - The scheduling editor, fixed-background picker and preview pass component and mocked-browser tests (keyboard, dark theme, axe); the sign-in page's existing tests stay green.
   - A real-backend walkthrough:
     - a Daily Random rotation starting tomorrow (the fixed background still shows);
     - cross into the start date (the rotation's first theme shows, and the fixed background's link still loads);
     - cross the next midnight;
     - a restarted backend shows the same theme;
     - switch to Weekly Sequential and cross the week-start boundary;
     - inactivate a listed image: it drops out at once (D-9; the current background may change);
     - with the usable set then held steady, cross at least three further boundaries with no consecutive repeat;
     - "Shuffle again": the background stays until the next boundary, then the new order applies, and the outgoing background's link still loads;
     - try to inactivate the fixed background (refused);
     - back to Manual.

## 6. Verification plan
- **Server (xUnit):**
  - `LoginThemeScheduleTests`, pure and without a database:
    - the period arithmetic for both schedules (zones, DST days and weeks, midnight-DST zone, year boundary, start date);
    - sequential and random order;
    - **both repeat cases:**
      - cycle boundary: M = 2, 3, 4, 12; a searched colliding seed; at least 1,000 periods;
      - fallback: unusable entries in both orders and both schedules, including A, B unusable, C, with the usable set held steady;
    - epochs: the latest-start-on-or-before rule, the predecessor rule at an epoch start (M = 2 and M >= 3), and pruning that never changes the previous, current or future periods (at most three rows);
    - the second-shuffle grace test of AC-4, Daily and Weekly, including the restart;
    - fixed-seed golden values, so a later change to the algorithm is caught;
  - `LoginThemeRotationApiTests`:
    - modes, start date, validation, concurrency;
    - the shared resolver for the public read and both grace periods, including both sides of a shuffle boundary with a restart in between;
     - start-date validation (week-start rule, changed versus unchanged, the passed start date on an unrelated save);
    - fixed-background protection in all three states;
    - audit and the seed scan, authorization, the request-attribute test;
    - restart (a second host on the same database);
  - the migration tests.
- **Kept green:** `LoginPresentationApiTests`, `LoginBackgroundCatalogTests`, `LoginBackgroundCatalogConcurrencyTests`, `LoginBackgroundBackupRestoreTests`, `LoginPresentationSchemaTests`, plus the export-catalog and migration-inventory tests. Durations are to be measured; any group above 5 minutes is asked for first.
- **Client:** vitest for the tab, the picker, the preview and the API client; mocked Playwright for the editor (light and dark, keyboard, axe).
- **Walkthrough:** if the runner cannot move the injected clock, the boundary steps move the stored start date and both epoch dates back by one period together, in the walkthrough's own database (D-6). This shifts every period index exactly as a day or week passing would.
- **Owed to ALV-N028:** the full suites, the login walkthroughs and the visual matrix.

## 7. Slices (after approval)
1. **Server:** entities and migration; the resolver (periods, orders, usable set); fixed-background protection; write validation and audit; public routes; server tests.
2. **Client:** tab editor, picker and preview, API client, tests.
3. **Walkthrough:** the real-backend walkthrough and evidence.

Each slice is reviewed, run and committed on its own Go.
