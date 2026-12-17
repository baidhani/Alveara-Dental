import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { Button, ButtonLink } from "../../components/Button";
import { LoadingState, EmptyState, ErrorState } from "../../components/StatePatterns";
import { ApiError } from "../../services/authApi";
import { ConfirmDialog } from "../../components/surface/ConfirmDialog";
import { confirmationLink } from "../../services/confirmationRemindersApi";
import { stateLabel } from "./noticeState";
import { clearHistory, hideNotification, listNotifications, markAllRead, markRead, notificationBoardLink, notificationPatientLink, unhideNotification } from "../../services/notificationsApi";
import type { NotificationStatus, NotificationView, Paged } from "../../services/notificationsApi";
import { signalNotificationsChanged } from "../../services/notificationSignals";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

type View = NotificationStatus;
const VIEW_LABEL: Record<View, string> = { unread: "Unread", history: "History", hidden: "Hidden" };
const EMPTY: Record<View, string> = { unread: "Nothing unread", history: "No history", hidden: "Nothing hidden" };
type State = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; data: Paged<NotificationView> };

const KIND_LABEL: Record<string, string> = { "document.duplicate_added": "A duplicate document was added", "message.received": "New message", "followup.due": "A follow-up is due",
  // ALV-N020 (F-021): sent Urgent to administrators and office managers; it carries no patient link, so it shows as text only
  "staff.inactivation_failed": "Deactivating a staff member failed; the login was not disabled",
  "backup.alert": "A backup or restore check result for administrators; see System Status",
  // ALV-N031: confirmation reminders for front-desk staff; the badge says whether the appointment still needs confirming
  "appointment.confirm_reminder": "An appointment needs confirming", "appointment.confirm_summary": "Appointments to confirm",
  // ALV-N032: a patient has not arrived past the late threshold; the badge says whether it still needs attention (Open) or was resolved or rescheduled
  "appointment.late": "A patient is late for an appointment" };
const when = (iso: string) => showInstant(iso);
/** ALV-N032 R02 (brief 5.1): a late notice names its appointment's stored start time; no patient detail. */
const label = (n: NotificationView) =>
  n.kind === "appointment.late" && n.appointmentTime ? `An appointment at ${n.appointmentTime} is running late` : KIND_LABEL[n.kind] ?? "Notification";

/**
 * ALV-N015: the caller's own notifications. Unread ones can be marked read; only read ones can be hidden (a hidden entry is kept, never deleted).
 * ALV-N027 slice 5 Part B (Addendum 03, F-134, Q-5bx): a Hidden view where each hidden notice can be shown again; Clear history asks first in the shared
 * confirmation; after each of its own actions SUCCEEDS the page signals the bell (no data in the signal), so the count follows at once.
 */
export function NotificationsPage() {
  useDateFormat();
  const [view, setView] = useState<View>("unread");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [message, setMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const navigate = useNavigate();
  const latest = useRef(0);                                                              // an answer to an earlier request (another tab) must never replace the current one

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setState({ kind: "loading" });
    try { const data = await listNotifications(view); if (mine === latest.current) setState({ kind: "loaded", data }); }
    catch { if (mine === latest.current) setState({ kind: "error" }); }
  }, [view]);
  useEffect(() => { void load(); }, [load]);

  async function act(fn: () => Promise<unknown>, done?: string) {
    setMessage(null);
    try { await fn(); signalNotificationsChanged(); if (done) setMessage(done); await load(); }
    catch (err) { setMessage(err instanceof ApiError ? err.message : "That did not work. Try again."); }
  }

  async function open(n: NotificationView) {
    setMessage(null);
    try {
      const target = n.messageId ? undefined : n.hasConfirmationLink ? await confirmationLink(n.id) : n.hasBoardLink ? await notificationBoardLink(n.id) : await notificationPatientLink(n.id);
      if (!n.readAtUtc) await markRead(n.id);
      signalNotificationsChanged();
      navigate(n.messageId ? `/messages/${n.messageId}` : target!.path);
    } catch (err) {
      setMessage(err instanceof ApiError && err.status === 403 ? (n.hasConfirmationLink || n.hasBoardLink ? "You cannot open the schedule from here." : "You cannot open that patient's record from here.") : "Could not open it. Try again.");
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Notices for you. An unread notice has to be read before it can be hidden; a hidden notice can be shown again. Nothing is ever deleted."
        actions={<ButtonLink to="/messages">Messages</ButtonLink>}
      />
      <div role="tablist" aria-label="Notification view" className="alv-tabs">
        {(["unread", "history", "hidden"] as View[]).map((v) => (
          <button key={v} role="tab" type="button" className="alv-tab" aria-selected={view === v} onClick={() => setView(v)}>{VIEW_LABEL[v]}</button>
        ))}
      </div>
      <p className="alv-help">A due follow-up sends one notice per task and due time; changing the due time sends a new one. It does not repeat.</p>
      {message && <p role="status">{message}</p>}
      {state.kind === "loading" && <LoadingState label="Loading notifications…" />}
      {state.kind === "error" && <ErrorState title="Could not load notifications" action={<Button onClick={load}>Retry</Button>} />}
      {state.kind === "loaded" && (
        <>
          <p>
            {view === "unread" && state.data.total > 0 && <Button onClick={() => act(markAllRead, "All marked read.")}>Mark all read</Button>}
            {view === "history" && state.data.total > 0 && <Button onClick={() => setConfirmClear(true)}>Clear history</Button>}
          </p>
          {state.data.items.length === 0 && <EmptyState title={EMPTY[view]} />}
          <ul>
            {state.data.items.map((n) => (
              <li key={n.id}>
                <strong>{(n.displayPriority ?? n.priority) !== "Normal" ? `${n.displayPriority ?? n.priority}: ` : ""}{label(n)}</strong>
                {n.reminderState && <>{" "}<span className={`alv-status-badge alv-status-badge--${n.reminderState === "Open" ? "review" : "neutral"}`}>{stateLabel(n)}</span></>}
                {n.senderName && <> from {n.senderName}</>} <small>{when(n.createdAtUtc)}</small>{" "}
                {view === "hidden" && n.hiddenAtUtc && <><small>hidden {when(n.hiddenAtUtc)}</small>{" "}</>}
                {(n.messageId || n.hasPatientLink || n.hasConfirmationLink || n.hasBoardLink) && <Button onClick={() => open(n)}>{n.messageId ? "Open message" : n.hasConfirmationLink ? "Open confirmations" : n.hasBoardLink ? "Open visit board" : "Open patient"}</Button>}
                {!n.readAtUtc && <Button onClick={() => act(() => markRead(n.id))}>Mark read</Button>}
                {n.readAtUtc && view === "history" && <Button onClick={() => act(() => hideNotification(n.id))}>Hide</Button>}
                {view === "hidden" && <Button onClick={() => act(() => unhideNotification(n.id), "Shown again in History.")}>Show again</Button>}
              </li>
            ))}
          </ul>
        </>
      )}
      {confirmClear && (
        <ConfirmDialog title="Clear your notification history?" message="Your read notices move to Hidden, where you can show them again. Nothing is deleted."
          confirmLabel="Clear history" cancelLabel="Cancel"
          onAnswer={(yes) => { setConfirmClear(false); if (yes) void act(clearHistory, "History cleared from your list. The notices are in Hidden."); }} />
      )}
    </>
  );
}
