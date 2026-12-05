import { formatYmd, ymdOf, type DateFormat } from "../time/dateFormat";

/**
 * ALV-N021 A1 (F-107): a date-only value from the server ("1985-03-14": a date of birth, a document date) shown WITHOUT passing through a time zone. `new Date("1985-03-14")`
 * is read as midnight UTC, which is the evening before in any zone behind UTC, so a date of birth printed one day early. The day is taken from its parts, so it is the same day
 * everywhere. A value that is not a date is shown as it came (never as "Invalid Date").
 * ALV-N027 slice 8 (PD-37): the text follows the practice's date format (MDY by default), not the viewer's locale. A component that calls this must call useDateFormat().
 */
export function formatDateOnly(isoDate: string, format?: DateFormat): string {
  const parts = ymdOf(isoDate);
  return parts ? formatYmd(parts, format) : isoDate;
}

// ALV-N021 A3: todayDateOnly (the viewer's own calendar day) is gone; "today" is the practice day from the session zone (time/practiceTime.ts sessionToday).
