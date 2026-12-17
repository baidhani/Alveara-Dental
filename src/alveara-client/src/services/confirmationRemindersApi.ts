/**
 * ALV-N031 (OD-34): typed client for the practice calendar, the confirmation reminder settings and the confirmation list
 * (Controllers/PracticeCalendarController, Controllers/ConfirmationListController).
 *
 * - Every calendar change sends the calendar `version` the screen loaded; a change made meanwhile by someone else is refused with 409 `calendar_changed`.
 * - Confirming sends the version the administrator reviewed (from the same read as the days and closures); until a confirmation succeeds reminders are paused.
 * - A summary's link carries the exact date range saved when it was sent.
 */
import { ApiError, request, requestWithCsrf } from "./authApi";

export interface OpeningDay { dayOfWeek: number; isOpen: boolean; opensAt: string | null }
export interface Closure { date: string; label: string | null }
export interface PracticeCalendar {
  configured: boolean; version: number; confirmed: boolean; confirmedAtUtc: string | null; confirmedVersion: number | null;
  days: OpeningDay[]; closures: Closure[];
}
export interface ReminderSettings {
  configured: boolean; enabled: boolean; individualEnabled: boolean; individualDays: number; summaryEnabled: boolean; summaryDays: number;
  calendarConfirmed: boolean; paused: boolean; rowVersion: string | null;
}
export interface ConfirmationLink { path: string; from: string; to: string; appointmentId: string | null }
export interface ConfirmationListItem { appointmentId: string; startUtc: string; patientName: string; state: ReminderState }
export interface ConfirmationList { from: string; to: string; items: ConfirmationListItem[] }
export type ReminderState = "Open" | "Confirmed" | "NoLongerDue";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const PAUSED_MESSAGE = "Reminders are paused until the practice calendar is confirmed.";
export const REMINDER_STATE_LABEL: Record<ReminderState, string> = { Open: "Not yet confirmed", Confirmed: "Confirmed", NoLongerDue: "No longer due" };

export const getCalendar = () => request<PracticeCalendar>("/api/config/practice/calendar");
export const saveOpeningDays = (days: OpeningDay[], calendarVersion: number) =>
  requestWithCsrf<PracticeCalendar>("/api/config/practice/calendar/opening-days", "PUT", { days, calendarVersion });
export const addClosure = (date: string, label: string | null, calendarVersion: number) =>
  requestWithCsrf<PracticeCalendar>("/api/config/practice/calendar/closures", "POST", { date, label, calendarVersion });
export const removeClosure = (date: string, calendarVersion: number) =>
  requestWithCsrf<PracticeCalendar>(`/api/config/practice/calendar/closures/${date}?calendarVersion=${calendarVersion}`, "DELETE");
export const confirmCalendar = (calendarVersion: number) => requestWithCsrf<PracticeCalendar>("/api/config/practice/calendar/confirm", "POST", { calendarVersion });

export const getReminderSettings = () => request<ReminderSettings>("/api/config/practice/confirmation-reminders");
export const saveReminderSettings = (body: { enabled: boolean; individualEnabled: boolean; individualDays: number; summaryEnabled: boolean; summaryDays: number; rowVersion: string | null }) =>
  requestWithCsrf<ReminderSettings>("/api/config/practice/confirmation-reminders", "PUT", body);

export const confirmationLink = (notificationId: string) => request<ConfirmationLink>(`/api/notifications/${notificationId}/confirmation-link`);
export const confirmationList = (from: string, to: string) =>
  request<ConfirmationList>(`/api/schedule/confirmations?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);

/** True when the server refused a calendar change because the calendar changed since this screen read it. */
export const isCalendarChanged = (err: unknown) => err instanceof ApiError && err.status === 409 && err.body?.error === "calendar_changed";

const days = (n: number) => `${n} business day${n === 1 ? "" : "s"}`;

/** The settings in words, as the settings screen states them (brief rev2 section 2). */
export function reminderSummaryWords(s: Pick<ReminderSettings, "enabled" | "individualEnabled" | "individualDays" | "summaryEnabled" | "summaryDays">): string {
  if (!s.enabled || (!s.individualEnabled && !s.summaryEnabled)) return "Reminders are off.";
  const parts: string[] = [];
  if (s.summaryEnabled) parts.push(`Summary ${days(s.individualDays + s.summaryDays)} before`);
  if (s.individualEnabled) parts.push(`reminder ${days(s.individualDays)} before`);
  const text = parts.join(", ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}, at the practice's opening time.`;
}
