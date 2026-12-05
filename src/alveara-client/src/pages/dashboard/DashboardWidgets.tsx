import { useCallback } from "react";
import { listAppointments, timeOf } from "../../services/schedulingApi";
import { listMine } from "../../services/followUpsApi";
import { listMessages } from "../../services/notificationsApi";
import { showInstant } from "../../time/practiceTime";
import { DashboardWidget } from "./DashboardWidget";
import { dueFollowUps, nextAppointments, WIDGET_ROWS } from "./dashboardRules";
import { isCountedPage, isList, isPage, useWidgetLoad } from "./useWidgetLoad";
import { useDateFormat } from "../../time/dateFormat";

/**
 * ALV-N027 Amendment A3 R02 (S3-01): the three operational widgets. The page renders a widget only when the viewer holds its permission, so a widget that is not rendered never
 * requests anything. `today` is the practice day from sessionToday(); when it is null the schedule and follow-up widgets show the unavailable state and make no request (CR-4).
 * No widget shows a number taken from a capped list (CR-3); the unread count is the server's exact `total` (CR-2).
 */
const NEVER = () => new Promise<never>(() => {});

/** Section 3.1. */
export function TodayScheduleWidget({ today, now = () => new Date() }: { today: string | null; now?: () => Date }) {
  const load = useCallback((signal: AbortSignal) => (today ? listAppointments(today, today, undefined, signal) : NEVER()), [today]);
  const { state, retry } = useWidgetLoad(load, isList);
  return (
    <DashboardWidget title="Today's schedule" link="/calendar" linkText="Open Calendar" load={today ? state : null} retry={retry}
      isEmpty={(items) => nextAppointments(items, now()).rows.length === 0} emptyText="No more appointments today.">
      {(items) => {
        const { rows, more } = nextAppointments(items, now());
        return (
          <>
            <ul className="alv-dashboard-widget__list">
              {rows.map((a) => <li key={a.id}><strong>{timeOf(a.startLocal)}</strong> {a.patientName} <span className="alv-dashboard-widget__muted">with {a.providerName}</span></li>)}
            </ul>
            {more && <p>More appointments today in the Calendar.</p>}
          </>
        );
      }}
    </DashboardWidget>
  );
}

/** Section 3.2. */
export function MyFollowUpsWidget({ today }: { today: string | null }) {
  useDateFormat();
  const load = useCallback((signal: AbortSignal) => (today ? listMine("open", signal) : NEVER()), [today]);
  const { state, retry } = useWidgetLoad(load, isPage);
  return (
    <DashboardWidget title="My follow-ups due" link="/follow-ups" linkText="Open My follow-ups" load={today ? state : null} retry={retry}
      isEmpty={(page) => today === null || dueFollowUps(page, today).rows.length === 0} emptyText="Nothing overdue or due today.">
      {(page) => {
        const { rows, more } = dueFollowUps(page, today ?? "");
        return (
          <>
            <ul className="alv-dashboard-widget__list">
              {rows.map(({ task, due }) => (
                <li key={task.id}>{task.title} <span className="alv-dashboard-widget__muted">{due === "overdue" ? "Overdue" : "Due today"}, {showInstant(task.dueAtUtc, "time")}</span></li>
              ))}
            </ul>
            {more && <p>More in My follow-ups.</p>}
          </>
        );
      }}
    </DashboardWidget>
  );
}

/** Section 3.3. */
export function UnreadMessagesWidget() {
  useDateFormat();
  const load = useCallback((signal: AbortSignal) => listMessages("inbox", 1, { unread: true, pageSize: WIDGET_ROWS, signal }), []);
  const { state, retry } = useWidgetLoad(load, isCountedPage);
  return (
    <DashboardWidget title="Unread messages" link="/messages" linkText="Open Messages" load={state} retry={retry}
      isEmpty={(page) => page.total === 0} emptyText="No unread messages.">
      {(page) => (
        <>
          <p><strong>{page.total} unread</strong></p>
          <ul className="alv-dashboard-widget__list">
            {page.items.map((m) => (
              <li key={m.id}>
                {m.priority !== "Normal" && <span className="alv-dashboard-widget__priority">{m.priority} </span>}
                <strong>{m.senderName}</strong>: {m.subject ?? "(no subject)"} <span className="alv-dashboard-widget__muted">{showInstant(m.sentAtUtc)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </DashboardWidget>
  );
}
