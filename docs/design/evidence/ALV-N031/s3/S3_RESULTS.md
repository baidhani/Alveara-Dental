# ALV-N031 S3 - reminder display, counts, banner and the summary link: focused results

Base 8474cd4 (S2). Owner S3 instruction: prove the list, Important count and banner agree when an appointment is confirmed, cancelled or past its start; prove the summary link opens the full stored range even after a calendar edit.

| Run | Scope | Result | Duration | Log |
|---|---|---|---|---|
| g1 | ConfirmationReminderDisplayTests (4), ConfirmationReminderJobTests (10) | 13/14 - product defect: the list's practice-day ordering (AtTimeZone(...).DateTime.Date) could not be translated by EF | 1m36s | g1_display.log |
| g2 | display tests after ordering by DATEPART year/month/day of AT TIME ZONE | 3/4 - product defect: AT TIME ZONE needs a Windows zone name; the clock carried the IANA id | - | g2_display.log |
| g3 | display tests after converting IANA -> Windows id | 4/4 | - | g3_display.log |
| **final** | Display (4), Job (10), BusinessCalendar (4), NotificationApi (24), NotificationVisibility (8), FollowUpReminder | **66/66** | 4m55s | final.log |

Proof points (ConfirmationReminderDisplayTests):
- Agreement: for every read, Important count = list entries shown Important, Unread = list length, each reminder's DisplayPriority follows its state, banner time = newest Open reminder or null. Checked with all Open; after confirm, cancel, confirm-then-cancel and a past never-confirmed appointment (1 Open left); and after every start has passed (0, banner null).
- Precedence: past never-confirmed = NoLongerDue (never Open); confirmed then cancelled = NoLongerDue; unit test of the rule in order (incl. replaced, no-show, at start).
- Stored rows (id, kind, priority, key, links, created time, row version) byte-identical before and after.
- Sort: handled reminders below the open entries of the same practice day.
- Summary link: range Sat 9 .. Tue 12 (weekend + closure) stored on Thursday; the closure is removed and every day opened afterwards; the link still opens 2030-02-09..2030-02-12; the list holds exactly the 4 appointments of the range, none outside.
- Reminder link opens its appointment's day; another person's notification is 404; a range over 31 days or reversed is 400.
