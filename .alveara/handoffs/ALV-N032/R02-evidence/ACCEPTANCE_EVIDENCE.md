# ALV-N032 R02: acceptance evidence

| AC | R02 status | Proof |
|---|---|---|
| 4. Recipients exactly section 6; no PHI; Late flag on Calendar and Board, clears on check-in; **notice per brief 5.1 (time + that day's board)** | proposed passed | R01 proof carried forward for recipients, PHI scans and the flag. **New for 5.1:** `LateNoShowViewsTests.A_late_notice_shows_its_stored_start_in_practice_time_and_links_to_that_days_board_even_after_a_reschedule` (09:30 shown; path `/flow?date=<day>`; after moving to the next day the old notice still shows 09:30, is Rescheduled and links to the original day; another user's and an unknown id give 404; `RelatedPatientId` null). `LateNoticeBoardLinkApiTests.The_owner_with_ViewSchedule_gets_the_board_day_others_get_404_and_Billing_gets_403` (answer has only `date` and `path`). `LateNoticeBoardLink.test.tsx` (text, navigation with mark-read, 403 message, date parse). Walkthrough r9 CHECK 2 (`check2-c-notices-open.png`, `check2-d-notice-opens-board.png`). |
| 1-3, 5-10 | accepted at R01 | unchanged paths; `R01-evidence/ACCEPTANCE_EVIDENCE.md`. Walkthrough r9 re-ran CHECKs 1, 3 and 4 green on the R02 tree. |

The R01 acceptance map did not check brief section 5.1; that gap is the cause of the R01 finding. For R02 I re-read section 5.1 against the screen: both the time text and the link appear in r9.
