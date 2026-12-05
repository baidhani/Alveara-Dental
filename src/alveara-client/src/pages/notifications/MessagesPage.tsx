import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { Button, ButtonLink } from "../../components/Button";
import { LoadingState, EmptyState, ErrorState } from "../../components/StatePatterns";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../services/authApi";
import { getMessage, getThread, listMessages, messagePatientLink } from "../../services/notificationsApi";
import { signalNotificationsChanged } from "../../services/notificationSignals";
import type { MessageListItem, MessageView, Paged } from "../../services/notificationsApi";
import { ComposeMessage } from "./ComposeMessage";
import { sentRowText } from "./messagePresentation";
import { SidePanel } from "../../components/surface/SidePanel";
import { useNavigateAfterClose } from "../../components/surface/useNavigateAfterClose";
import "./Notifications.css";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

const when = (iso: string) => showInstant(iso);

/** ALV-N015: the message inbox and sent box. Opening a message marks the caller's own notification read; read receipts are shown to the sender only. */
export function MessagesPage() {
  useDateFormat();
  const { hasPermission } = useAuth();
  const [box, setBox] = useState<"inbox" | "sent">("inbox");
  const [composing, setComposing] = useState(false);
  const [state, setState] = useState<{ kind: "loading" } | { kind: "error" } | { kind: "loaded"; data: Paged<MessageListItem> }>({ kind: "loading" });
  // ALV-N027 S3-11 (A4 F4, row 41): after sending, the sent message opens once the panel has closed (navigating in the same step would meet the leave-page question)
  const openAfterClose = useNavigateAfterClose(composing);
  const latest = useRef(0);                                                              // an answer to an earlier request (another box) must never replace the current one

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setState({ kind: "loading" });
    try { const data = await listMessages(box); if (mine === latest.current) setState({ kind: "loaded", data }); }
    catch { if (mine === latest.current) setState({ kind: "error" }); }
  }, [box]);
  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <PageHeader
        title="Messages"
        description="Internal messages for practice operations. Plain text only: do not put clinical details in a message."
        actions={hasPermission("SendMessages") ? <Button variant="primary" onClick={() => setComposing(true)}>New message</Button> : undefined}
      />
      {/* ALV-N027 S3-11 (A4 F4, row 41): a new message is written in a side panel (the form unchanged; a reply stays inline, row 42) */}
      <SidePanel open={composing} title="New message" onClose={() => setComposing(false)}>
        {composing && <ComposeMessage onSent={(m) => { setComposing(false); openAfterClose(`/messages/${m.id}`); }} />}
      </SidePanel>
      <div role="tablist" aria-label="Message box" className="alv-tabs">
        {(["inbox", "sent"] as const).map((b) => (
          <button key={b} role="tab" type="button" className="alv-tab" aria-selected={box === b} onClick={() => setBox(b)}>{b === "inbox" ? "Inbox" : "Sent"}</button>
        ))}
      </div>
      {state.kind === "loading" && <LoadingState label="Loading messages…" />}
      {state.kind === "error" && <ErrorState title="Could not load messages" action={<Button onClick={load}>Retry</Button>} />}
      {state.kind === "loaded" && state.data.items.length === 0 && <EmptyState title={box === "inbox" ? "No messages" : "Nothing sent"} />}
      {state.kind === "loaded" && state.data.items.length > 0 && (
        <ul>
          {state.data.items.map((m) => (
            <li key={m.id}>
              <Link to={`/messages/${m.id}`} className="alv-notif__link">{m.isUnread ? <strong>{m.subject ?? "(no subject)"}</strong> : (m.subject ?? "(no subject)")}</Link>{" "}
              {m.priority !== "Normal" && <em>{m.priority}</em>} {box === "inbox" ? `from ${m.senderName}` : sentRowText(m)} <small>{when(m.sentAtUtc)}</small>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** One message and the rest of its thread, with a reply form. */
export function MessageDetailPage() {
  useDateFormat();
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<{ kind: "loading" } | { kind: "missing" } | { kind: "error" } | { kind: "loaded"; message: MessageView; thread: MessageView[] }>({ kind: "loading" });
  const [replying, setReplying] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const latest = useRef(0);                                // ALV-N027 slice 5 (F-140): an answer for a message opened earlier never replaces the current one

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setState({ kind: "loading" });
    try {
      const message = await getMessage(id!);
      signalNotificationsChanged();                        // ALV-N027 slice 5 Part B (F-134): opening a message read its notice on the server
      const thread = await getThread(message.threadId);
      if (mine === latest.current) setState({ kind: "loaded", message, thread });
    } catch (err) { if (mine === latest.current) setState(err instanceof ApiError && err.status === 404 ? { kind: "missing" } : { kind: "error" }); }
  }, [id]);
  useEffect(() => { setReplying(false); }, [id]);          // a reply belongs to the message it was opened on
  useEffect(() => { void load(); }, [load]);

  async function openPatient(messageId: string) {
    setNote(null);
    try { navigate((await messagePatientLink(messageId)).path); }
    catch (err) { setNote(err instanceof ApiError && err.status === 403 ? "You cannot open that patient's record from here." : "Could not open it. Try again."); }
  }

  if (state.kind === "loading") return <LoadingState label="Loading message…" />;
  if (state.kind === "missing") return <EmptyState title="That message was not found" description="It may not be addressed to you." />;
  if (state.kind === "error") return <ErrorState title="Could not load the message" action={<Button onClick={load}>Retry</Button>} />;

  return (
    <>
      <PageHeader title={state.message.subject ?? "(no subject)"} actions={<ButtonLink to="/messages">Back to messages</ButtonLink>} />
      {note && <p role="status">{note}</p>}
      {state.thread.map((m) => (
        // ALV-N027 slice 5 (F-141): the thread as a conversation - the person's own messages on one side, everyone else's on the other; sender and time on each
        <article key={m.id} aria-label={`Message from ${m.senderName}`} data-mine={m.isFromMe ? "true" : "false"} className={`alv-msg ${m.isFromMe ? "alv-msg--mine" : "alv-msg--theirs"}`}>
          <p><strong>{m.isFromMe ? "You" : m.senderName}</strong> <small>{when(m.sentAtUtc)}</small> {m.priority !== "Normal" && <em>{m.priority}</em>}</p>
          <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
          {m.hasPatientLink && <Button onClick={() => openPatient(m.id)}>Open patient</Button>}
          {m.isFromMe && (
            <p><small>{m.recipients.map((r) => `${r.name}: ${r.readAtUtc ? `read ${when(r.readAtUtc)}` : "not read yet"}`).join("; ")}</small></p>
          )}
        </article>
      ))}
      {hasPermission("SendMessages") && (replying
        ? <ComposeMessage reply={{ message: state.message }} onSent={() => { setReplying(false); void load(); }} />
        : <Button onClick={() => setReplying(true)}>Reply</Button>)}
    </>
  );
}
