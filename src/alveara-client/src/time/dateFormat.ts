import { useSyncExternalStore } from "react";

/**
 * ALV-N027 slice 8 (PD-37; brief section 8 as amended by Amendment 01 A2 and A5): the practice's screen date format and the one place that writes a date's
 * day, month and year as text.
 *
 * The authenticated identity owns the value (`practiceDateFormat` in GET /api/auth/permissions). The AuthProvider passes it here on every successful identity
 * load (beside the practice zone), resets it to MDY when the session ends, and keeps it when a refresh fails. Screens never set it.
 *
 * Every component that renders a formatted date calls `useDateFormat()`, so a change re-renders exactly those components - including ones that never read the
 * auth context (route pages are created once and rendered through <Outlet>, so nothing else would reach them). A static test requires that hook in each such
 * component (src/test/dateFormatGuard.test.ts).
 *
 * Screens follow the setting: MDY "03/14/1985" (the default), YMD "1985-03-14", DMY "14/03/1985" - always zero-padded, Latin digits, Gregorian. Print and the
 * named restore-drill exception (S8-D7) use `printDate` instead: "14 Mar 1985", whatever the setting.
 */

export type DateFormat = "MDY" | "YMD" | "DMY";
export const DATE_FORMATS: readonly DateFormat[] = ["MDY", "YMD", "DMY"];
export const DEFAULT_DATE_FORMAT: DateFormat = "MDY";

/** A calendar date's parts: year (4 digits), month 1-12, day 1-31. */
export type YmdParts = { year: number; month: number; day: number };

/** True for exactly the three codes (upper case, no trimming), as the server accepts them. */
export function isDateFormat(value: unknown): value is DateFormat {
  return typeof value === "string" && (DATE_FORMATS as readonly string[]).includes(value);
}

let current: DateFormat = DEFAULT_DATE_FORMAT;
const listeners = new Set<() => void>();

/**
 * Called by the AuthProvider (and test setup) only: anything but the three codes becomes MDY. Subscribers are told only when the value actually changes,
 * so an identity refresh that returns the same format re-renders nothing.
 */
export function setRenderDateFormat(value: string | null | undefined): void {
  const next = isDateFormat(value) ? value : DEFAULT_DATE_FORMAT;
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

/** The format screens currently render in. */
export const getRenderDateFormat = (): DateFormat => current;

/** Subscribe to changes (useSyncExternalStore's contract); returns the unsubscribe. */
export function subscribeDateFormat(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The current screen date format; re-renders the calling component when it changes. Call it in every component that renders a formatted date. */
export function useDateFormat(): DateFormat {
  return useSyncExternalStore(subscribeDateFormat, getRenderDateFormat, getRenderDateFormat);
}

const two = (n: number) => String(n).padStart(2, "0");
const four = (n: number) => String(n).padStart(4, "0");

/** A date's text in the given (or current) format: "03/14/1985", "1985-03-14" or "14/03/1985". */
export function formatYmd(parts: YmdParts, format: DateFormat = current): string {
  const y = four(parts.year), m = two(parts.month), d = two(parts.day);
  return format === "YMD" ? `${y}-${m}-${d}` : format === "DMY" ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The unambiguous form, independent of the setting: "4 Mar 1985" (no leading zero on the day). Used by the restore-drill label (S8-D7). */
export function printDate(parts: YmdParts): string {
  return `${parts.day} ${MONTHS[parts.month - 1]} ${four(parts.year)}`;
}

/** The parts of a "yyyy-MM-dd..." text when it names a real calendar day, else null (no time zone involved). */
export function ymdOf(isoDate: string): YmdParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
}
