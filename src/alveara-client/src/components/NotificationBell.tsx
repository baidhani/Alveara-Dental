import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSummary } from "../services/notificationsApi";
import type { NotificationSummary } from "../services/notificationsApi";
import { onNotificationsChanged } from "../services/notificationSignals";
import "./NotificationBell.css";

export const NOTIFICATION_POLL_MS = 60_000;

type Check = { kind: "loading" } | { kind: "failed"; last: NotificationSummary | null } | { kind: "ok"; summary: NotificationSummary };

/**
 * ALV-N015: the bell and the Important/Urgent banner. It asks the server for counts only, every 60 seconds and when the window regains focus.
 * A failed check says so ("could not check") and never shows zero; the banner text is generic - it never carries a patient, a file or a message.
 * ALV-N027 slice 5 Part B (F-134): it also checks at once when a page signals that its own action changed the notifications (the signal carries no data).
 * Checks may overlap (poll, focus, signal): each is numbered, and an answer is applied only if no later-started check has already been applied, so a
 * late, older answer never replaces a newer count; the newest started check that completes always decides the final count.
 */
export function NotificationBell() {
  const [check, setCheck] = useState<Check>({ kind: "loading" });
  const last = useRef<NotificationSummary | null>(null);
  const started = useRef(0);                                                                         // checks started
  const applied = useRef(0);                                                                         // the newest check whose answer is shown
  const [dismissed, setDismissed] = useState<{ at: string | null } | null>(null);                    // the newest banner entry the person has dismissed (this session only)

  const refresh = useCallback(async () => {
    const mine = ++started.current;
    try {
      const summary = await getSummary();
      if (mine < applied.current) return;                                                          // a newer check already answered
      applied.current = mine;
      last.current = summary;
      setCheck({ kind: "ok", summary });
    } catch {
      if (mine < applied.current) return;
      applied.current = mine;
      setCheck({ kind: "failed", last: last.current });
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), NOTIFICATION_POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    const stopListening = onNotificationsChanged(() => void refresh());
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); stopListening(); };
  }, [refresh]);

  const summary = check.kind === "ok" ? check.summary : null;
  const label = check.kind === "ok" ? `Notifications, ${check.summary.unread} unread` : check.kind === "failed" ? "Notifications, could not check" : "Notifications, checking";

  return (
    <>
      {summary && (summary.unreadUrgent > 0 || summary.unreadImportant > 0) && dismissed?.at !== summary.newestBannerAtUtc && (
        <div className={`alv-bell-banner${summary.unreadUrgent > 0 ? " alv-bell-banner--urgent" : ""}`} role={summary.unreadUrgent > 0 ? "alert" : "status"}>
          {summary.unreadUrgent > 0 ? "You have an urgent notification." : "You have an important notification."}{" "}
          <Link to="/notifications">Open notifications</Link>{" "}
          <button type="button" className="alv-bell-banner__dismiss" onClick={() => setDismissed({ at: summary.newestBannerAtUtc })}>Dismiss</button>
        </div>
      )}
      <Link to="/notifications" className="alv-bell" aria-label={label}>
        <span aria-hidden="true">Notifications</span>
        {summary && summary.unread > 0 && <span className="alv-bell__count" aria-hidden="true">{summary.unread > 99 ? "99+" : summary.unread}</span>}
        {check.kind === "failed" && <span className="alv-bell__failed">Could not check</span>}
      </Link>
    </>
  );
}
