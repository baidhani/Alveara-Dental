/** Weekly-availability rules shared by the availability editor, the scheduling preview, and tests. */
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface WindowRow {
  key: number;
  dayOfWeek: string;
  startLocal: string;
  endLocal: string;
}

/** Client mirror of the server's rules; returns a message per row, keyed by the row's stable `key` (ALV-N027 slice 6 Part C: never its position). */
export function validateWindows(rows: WindowRow[]): Record<number, string> {
  const errors: Record<number, string> = {};
  rows.forEach((row) => {
    if (!row.startLocal || !row.endLocal) errors[row.key] = "Enter both a start and an end time.";
    else if (row.endLocal <= row.startLocal) errors[row.key] = "A window must end after it starts.";
  });
  DAY_NAMES.forEach((_, day) => {
    const sameDay = rows
      .filter((row) => Number(row.dayOfWeek) === day && errors[row.key] === undefined)
      .sort((a, b) => a.startLocal.localeCompare(b.startLocal));
    for (let k = 1; k < sameDay.length; k++) {
      if (sameDay[k].startLocal < sameDay[k - 1].endLocal) {
        errors[sameDay[k].key] = `Overlaps another ${DAY_NAMES[day]} window.`;
      }
    }
  });
  return errors;
}
