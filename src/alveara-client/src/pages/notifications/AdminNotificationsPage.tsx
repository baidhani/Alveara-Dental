import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "../../components/Button";
import { LoadingState, EmptyState, ErrorState } from "../../components/StatePatterns";
import { PermissionDenied } from "../../components/PermissionDenied";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../services/authApi";
import { adminHistory } from "../../services/notificationsApi";
import type { HistoryItem, Paged } from "../../services/notificationsApi";
import { showInstant } from "../../time/practiceTime";
import { BreakGlassPanel } from "./BreakGlassPanel";
import { useDateFormat } from "../../time/dateFormat";

const when = (iso: string | null) => (iso ? showInstant(iso) : "");

/**
 * ALV-N015: the administrator's notification history (metadata only: who, what kind, when, read or hidden - never a subject, a body or a patient) and, for
 * those who hold the permission, the break-glass action that opens ONE message or ONE thread with a written reason and a confirmation. Every attempt is audited.
 * ALV-N027 F5 part 14 (row 76): the break-glass action lives in BreakGlassPanel and asks in a dialog.
 */
export function AdminNotificationsPage() {
  useDateFormat();
  const { hasPermission } = useAuth();
  const [status, setStatus] = useState("");
  const [state, setState] = useState<{ kind: "loading" } | { kind: "denied" } | { kind: "error" } | { kind: "loaded"; data: Paged<HistoryItem> }>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try { setState({ kind: "loaded", data: await adminHistory(status) }); }
    catch (err) { setState(err instanceof ApiError && err.status === 403 ? { kind: "denied" } : { kind: "error" }); }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <PageHeader title="Notification history" description="Who was notified, of what kind, and whether it was read or hidden. This view never shows message text or patients." />
      <label>Status{" "}
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option>Unread</option><option>Read</option><option>Hidden</option>
        </select>
      </label>
      {state.kind === "loading" && <LoadingState label="Loading history…" />}
      {state.kind === "denied" && <PermissionDenied requiredPermission="ViewNotificationAuditHistory" />}
      {state.kind === "error" && <ErrorState title="Could not load the history" action={<Button onClick={load}>Retry</Button>} />}
      {state.kind === "loaded" && state.data.items.length === 0 && <EmptyState title="No notifications" />}
      {state.kind === "loaded" && state.data.items.length > 0 && (
        <table>
          <caption>{state.data.total} notifications</caption>
          <thead><tr><th scope="col">Recipient</th><th scope="col">Kind</th><th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Created</th><th scope="col">Read</th><th scope="col">Hidden</th></tr></thead>
          <tbody>
            {state.data.items.map((h) => (
              <tr key={h.id}><td>{h.recipientName}</td><td>{h.kind}</td><td>{h.priority}</td><td>{h.status}</td><td>{when(h.createdAtUtc)}</td><td>{when(h.readAtUtc)}</td><td>{when(h.deletedAtUtc)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {hasPermission("ViewMessageAuditContent") && <BreakGlassPanel />}
    </>
  );
}

