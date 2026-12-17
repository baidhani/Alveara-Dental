/**
 * ALV-N015: typed client for the notification center and internal messages (Controllers/NotificationsController, docs/NOTIFICATIONS.md).
 *
 * - The bell reads `summary` (counts only); a failed read is reported as a failure, never as zero.
 * - A message is sent with an `Idempotency-Key`; the same key is reused for a retry of the same attempt, so a retry can never send it twice.
 * - A list never carries a patient identifier: `hasPatientLink` says a link exists and `patientLink` asks the server to resolve it (a refusal reveals nothing).
 * - Every refusal carries a stable `error` code and, for wrong details, `problems` naming each field.
 */
import { ApiError, fetchCsrfToken, request, requestWithCsrf } from "./authApi";

export type Priority = "Normal" | "Important" | "Urgent";

export interface NotificationSummary { unread: number; unreadImportant: number; unreadUrgent: number; newestBannerAtUtc: string | null }
export interface NotificationView {
  id: string; kind: string; priority: Priority; createdAtUtc: string; readAtUtc: string | null;
  messageId: string | null; senderName: string | null; hasPatientLink: boolean;
  /** ALV-N027 slice 5 Part B: set only in the hidden list. */
  hiddenAtUtc?: string | null;
  /** ALV-N031: the priority to show (a confirmation reminder that is no longer Open shows as Normal); absent on older servers, so fall back to priority. */
  displayPriority?: Priority;
  /** ALV-N031: set on confirmation reminders - Open, Confirmed or NoLongerDue; ALV-N032: on late notices - Open, Rescheduled or Resolved. Worked out when read. */
  reminderState?: "Open" | "Confirmed" | "NoLongerDue" | "Rescheduled" | "Resolved" | null;
  /** ALV-N031: true for confirmation reminders and summaries; open via GET /api/notifications/{id}/confirmation-link. */
  hasConfirmationLink?: boolean;
  /** ALV-N032 R02 (brief 5.1): a late notice's appointment start in practice time (HH:mm), from the start stored on the notice - never the appointment's current time. */
  appointmentTime?: string | null;
  /** ALV-N032 R02: true for a late notice; open via GET /api/notifications/{id}/board-link (needs ViewSchedule). */
  hasBoardLink?: boolean;
}
export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number }
export interface MessageRecipientView { userId: string; name: string; readAtUtc: string | null }
export interface MessageView {
  id: string; threadId: string; inReplyToMessageId: string | null; senderName: string; isFromMe: boolean; subject: string | null; body: string;
  priority: Priority; sentAtUtc: string; hasPatientLink: boolean; recipients: MessageRecipientView[]; myReadAtUtc: string | null;
  /** ALV-N027 slice 5 (Addendum 02): the sender's account id, for addressing a reply; used for selection and requests only, never shown. */
  senderUserId: string;
}
export interface MessageListItem {
  id: string; threadId: string; senderName: string; isFromMe: boolean; subject: string | null; priority: Priority; sentAtUtc: string;
  recipientCount: number; readCount: number; isUnread: boolean;
  /** ALV-N027 slice 5 (Addendum 02): who a SENT message went to and when each read it, in name-then-id order; always empty in the inbox. */
  recipients: MessageRecipientView[];
}
export interface RecipientChoice { userId: string; name: string; role: string }
export interface Problem { field: string; code: string; message: string }
export interface SendMessageInput { recipientUserIds: string[]; subject: string; body: string; priority: Priority; relatedPatientId?: string | null; inReplyToMessageId?: string | null }
export interface HistoryItem {
  id: string; recipientName: string; kind: string; priority: Priority; status: "Unread" | "Read" | "Hidden"; createdAtUtc: string;
  readAtUtc: string | null; deletedAtUtc: string | null; sourceKey: string | null; messageId: string | null;
}
export interface BreakGlassMessage { id: string; senderName: string; subject: string | null; body: string; priority: Priority; sentAtUtc: string; recipientNames: string[] }
export interface BreakGlassResult { messageId: string | null; threadId: string | null; messages: BreakGlassMessage[] }

/** The wrong details of a refused request, if the server named any. */
export function problemsOf(err: unknown): Problem[] {
  return err instanceof ApiError && Array.isArray(err.body.problems) ? (err.body.problems as Problem[]) : [];
}

export const getSummary = () => request<NotificationSummary>("/api/notifications/summary");
export type NotificationStatus = "unread" | "history" | "hidden";
export const listNotifications = (status: NotificationStatus, page = 1) => request<Paged<NotificationView>>(`/api/notifications?status=${status}&page=${page}`);
export const markRead = (id: string) => requestWithCsrf<{ changed: number }>(`/api/notifications/${id}/read`, "POST");
export const markAllRead = () => requestWithCsrf<{ changed: number }>("/api/notifications/read-all", "POST");
export const hideNotification = (id: string) => requestWithCsrf<{ changed: number }>(`/api/notifications/${id}`, "DELETE");
/** ALV-N027 slice 5 Part B (Addendum 03): shows one of the caller's own hidden notices again. */
export const unhideNotification = (id: string) => requestWithCsrf<{ changed: number }>(`/api/notifications/${id}/unhide`, "POST");
export const clearHistory = () => requestWithCsrf<{ changed: number }>("/api/notifications/history", "DELETE");
/** ALV-N032 R02: the Visit board for the practice day of a late notice's stored start; 403 without ViewSchedule, 404 when not the caller's late notice. */
export const notificationBoardLink = (id: string) => request<{ path: string; date: string }>(`/api/notifications/${id}/board-link`);
export const notificationPatientLink = (id: string) => request<{ path: string }>(`/api/notifications/${id}/patient-link`);
export const messagePatientLink = (id: string) => request<{ path: string }>(`/api/messages/${id}/patient-link`);

/** ALV-N027 Amendment A3 R02 (CR-2): `unread` (inbox only) makes `total` the exact unread count; without options the request is exactly as before. */
export interface ListMessagesOptions { unread?: boolean; pageSize?: number; signal?: AbortSignal }
export const listMessages = (box: "inbox" | "sent", page = 1, options: ListMessagesOptions = {}) =>
  request<Paged<MessageListItem>>(
    `/api/messages?box=${box}${options.unread ? "&unread=true" : ""}&page=${page}${options.pageSize ? `&pageSize=${options.pageSize}` : ""}`,
    options.signal ? { signal: options.signal } : undefined,
  );
export const getMessage = (id: string) => request<MessageView>(`/api/messages/${id}`);
export const getThread = (threadId: string) => request<MessageView[]>(`/api/messages/threads/${threadId}`);
export const findRecipients = (search: string) => request<RecipientChoice[]>(`/api/messages/recipients?search=${encodeURIComponent(search)}`);

/** `key` stays the same for a retry of the same attempt (the caller keeps it until the send succeeds or the form changes). */
export async function sendMessage(input: SendMessageInput, key: string): Promise<{ message: MessageView; replayed: boolean }> {
  const csrf = await fetchCsrfToken();
  return request("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key },
    body: JSON.stringify(input),
  });
}

export const adminHistory = (status: string, page = 1) => request<Paged<HistoryItem>>(`/api/admin/notifications/history?page=${page}${status ? `&status=${status}` : ""}`);
export const breakGlass = (body: { messageId?: string; threadId?: string; reason: string; confirmed: boolean }) =>
  requestWithCsrf<BreakGlassResult>("/api/admin/messages/break-glass", "POST", body);
