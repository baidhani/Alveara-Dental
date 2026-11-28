import type { Appointment } from "../../services/schedulingApi";
import type { FollowUp, FollowUpPage } from "../../services/followUpsApi";
import { sessionLocalInput } from "../../time/practiceTime";

/**
 * ALV-N027 Amendment A3 R02 (S3-01): the pure selection rules of the dashboard widgets. They never return a count taken from a capped server list (CR-3): only up to five rows
 * and whether more exist, so the page can say "More ..." without a number.
 */
export const WIDGET_ROWS = 5;

export interface Shortlist<T> { rows: T[]; more: boolean }

/** Section 3.1: the next five booked appointments of today in start order. "Next" = not yet ended at `now`, so one in progress stays listed. */
export function nextAppointments(items: Appointment[], now: Date): Shortlist<Appointment> {
  const remaining = items.filter((a) => new Date(a.endUtc).getTime() > now.getTime());
  return { rows: remaining.slice(0, WIDGET_ROWS), more: remaining.length > WIDGET_ROWS };
}

export type DueKind = "overdue" | "today";

/**
 * Section 3.2: an open follow-up is shown when it is overdue or due on or before `today` (the practice day) in the practice zone. Future tasks are left out. The server orders by
 * due time, so the eligible tasks are a prefix of its (capped) list; when every returned task is eligible and the server says more exist, more may be eligible too.
 */
export function dueFollowUps(page: FollowUpPage, today: string): Shortlist<{ task: FollowUp; due: DueKind }> {
  const eligible: { task: FollowUp; due: DueKind }[] = [];
  for (const task of page.items) {
    const localDay = sessionLocalInput(task.dueAtUtc)?.slice(0, 10) ?? null;
    if (task.overdue) eligible.push({ task, due: "overdue" });
    else if (localDay !== null && localDay <= today) eligible.push({ task, due: "today" });
  }
  const more = eligible.length > WIDGET_ROWS || (page.more && eligible.length === page.items.length);
  return { rows: eligible.slice(0, WIDGET_ROWS), more };
}
