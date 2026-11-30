import { getRenderZone, isUsableZone, TIME_UNAVAILABLE } from "../../time/practiceTime";
import type { RestoreDrill } from "../../services/backupApi";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 15, row 83; owner 2026-11-30): a restore drill is named for people by its start time in the practice zone, with the month
 * as a word so the day and the month cannot be confused ("30 Nov 2026 at 2:03 PM"). Never by the drill's internal id.
 */
export function drillStartText(utc: string, zone: string | null = getRenderZone()): string {
  const d = new Date(utc);
  if (!isUsableZone(zone) || Number.isNaN(d.getTime())) return TIME_UNAVAILABLE;
  const parts = new Intl.DateTimeFormat("en-US-u-nu-latn-ca-gregory", {
    timeZone: zone, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
  }).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")} at ${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()}`;
}

/** Each drill's start text; only when two drills read the same is a short ordinal added ("(1 of 2)"), never an id. */
export function drillStartLabels(drills: RestoreDrill[], zone: string | null = getRenderZone()): Map<string, string> {
  const texts = new Map(drills.map((d) => [d.id, drillStartText(d.startedAtUtc, zone)]));
  const totals = new Map<string, number>();
  texts.forEach((t) => totals.set(t, (totals.get(t) ?? 0) + 1));
  const seen = new Map<string, number>();
  return new Map(drills.map((d) => {
    const t = texts.get(d.id)!;
    const total = totals.get(t) ?? 1;
    if (total === 1) return [d.id, t];
    const n = (seen.get(t) ?? 0) + 1;
    seen.set(t, n);
    return [d.id, `${t} (${n} of ${total})`];
  }));
}
