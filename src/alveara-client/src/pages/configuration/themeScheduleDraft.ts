import { addDaysToDate } from "../../time/practiceTime";
import { WEEK_DAYS } from "../../services/loginPresentationApi";
import type {
  AdminLoginPresentation, RotationEntry, RotationOrder, RotationPeriod, SaveLoginPresentation, ThemeMode, ThemeScheduleView, WeekDay,
} from "../../services/loginPresentationApi";

/**
 * ALV-N029 (brief 3.8, 3.10): the editable schedule of the Sign-in screen tab and the date rules the editor shows. The server stays authoritative for every rule
 * (it answers each refusal with a stable code); these helpers only keep the editor honest: the same list limits, the week-start rule, "today or later, within
 * one year" for a changed start date, and when a "Shuffle again" would take effect.
 */
export interface ScheduleDraft {
  mode: ThemeMode;
  period: RotationPeriod;
  order: RotationOrder;
  weekStartDay: WeekDay;
  startDate: string | null;
  rotation: RotationEntry[];
  newRandomOrder: boolean;
}

export const MIN_ENTRIES = 2;
export const MAX_ENTRIES = 12;

export function scheduleDraftOf(s: ThemeScheduleView | undefined): ScheduleDraft {
  return {
    mode: s?.mode ?? "Manual",
    period: s?.period ?? "Daily",
    order: s?.order ?? "Sequential",
    weekStartDay: s?.weekStartDay ?? "Monday",
    startDate: s?.startDate ?? null,
    rotation: (s?.rotation ?? []).map(({ kind, bundledKey, addedImageId, displayMode }) => ({ kind, bundledKey, addedImageId, displayMode })),
    newRandomOrder: false,
  };
}

const same = (a: ScheduleDraft, b: ScheduleDraft) => JSON.stringify(a) === JSON.stringify(b);

/** The scheduling fields of the save body: nothing when the schedule is unchanged (the server keeps it); an unchanged start date is sent as null (kept). */
export function scheduleFields(draft: ScheduleDraft, saved: ScheduleDraft): Partial<SaveLoginPresentation> {
  if (same(draft, saved)) return {};
  if (draft.mode === "Manual") return { mode: "Manual" };
  return {
    mode: "Scheduled", period: draft.period, order: draft.order, rotation: draft.rotation,
    weekStartDay: draft.period === "Weekly" ? draft.weekStartDay : null,
    startDate: draft.startDate === saved.startDate ? null : draft.startDate,
    ...(draft.newRandomOrder && draft.order === "Random" ? { newRandomOrder: true } : {}),
  };
}

/** The weekday of a "yyyy-MM-dd" date (no zone involved). */
export function weekDayOf(day: string): WeekDay {
  const [y, m, d] = day.split("-").map(Number);
  return WEEK_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** The same calendar date one year later; 29 February becomes 28 February (as the server's AddYears does). */
export function oneYearAfter(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
  return `${String(y + 1).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Every date from today to one year ahead that falls on the week-start day: the only dates a weekly rotation can start on. */
export function weekStartDates(today: string, weekStart: WeekDay): string[] {
  const shift = (WEEK_DAYS.indexOf(weekStart) - WEEK_DAYS.indexOf(weekDayOf(today)) + 7) % 7;
  const last = oneYearAfter(today);
  const dates: string[] = [];
  for (let day = addDaysToDate(today, shift); day <= last; day = addDaysToDate(day, 7)) dates.push(day);
  return dates;
}

/** The first date of the period containing `day` (Weekly: the latest week-start day on or before it). */
export function periodStart(day: string, period: RotationPeriod, weekStart: WeekDay): string {
  if (period === "Daily") return day;
  return addDaysToDate(day, -((WEEK_DAYS.indexOf(weekDayOf(day)) - WEEK_DAYS.indexOf(weekStart) + 7) % 7));
}

/** When a "Shuffle again" saved today takes effect: the next period start, or the start date when the rotation has not started (brief 3.4.1). */
export function shuffleEffectiveDate(draft: ScheduleDraft, today: string): string | null {
  if (!draft.startDate) return null;
  if (today < draft.startDate) return draft.startDate;
  return addDaysToDate(periodStart(today, draft.period, draft.weekStartDay), draft.period === "Weekly" ? 7 : 1);
}

/** What the editor refuses before sending (the server checks the same and more). Empty = nothing to say. */
export function scheduleProblems(draft: ScheduleDraft, saved: ScheduleDraft, today: string): string[] {
  if (draft.mode === "Manual") return [];
  const problems: string[] = [];
  if (draft.rotation.length < MIN_ENTRIES || draft.rotation.length > MAX_ENTRIES) problems.push(`Choose ${MIN_ENTRIES} to ${MAX_ENTRIES} backgrounds for the rotation.`);
  if (!draft.startDate) problems.push("Choose the date the rotation starts.");
  else {
    const changed = draft.startDate !== saved.startDate;
    if (changed && draft.startDate < today) problems.push("The start date cannot be before today.");
    if (changed && draft.startDate > oneYearAfter(today)) problems.push("The start date can be at most one year ahead.");
    if (draft.period === "Weekly" && weekDayOf(draft.startDate) !== draft.weekStartDay) problems.push(`A weekly rotation must start on a ${draft.weekStartDay}.`);
  }
  return problems;
}

/** The display name of a theme in the catalog the tab already holds. */
export function themeName(data: AdminLoginPresentation, theme: { kind: "Bundled" | "Added"; bundledKey: string | null; addedImageId: string | null }): string {
  if (theme.kind === "Bundled") return data.bundled.find((b) => b.key === theme.bundledKey)?.displayName ?? `Unknown background (${theme.bundledKey ?? "none"})`;
  return data.added.find((a) => a.id === theme.addedImageId)?.displayName ?? "Unknown added background";
}

export const entryKey = (e: RotationEntry) => (e.kind === "Bundled" ? `b:${e.bundledKey}` : `a:${e.addedImageId}`);
