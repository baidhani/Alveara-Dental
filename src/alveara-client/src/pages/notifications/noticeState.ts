import { REMINDER_STATE_LABEL } from "../../services/confirmationRemindersApi";
import type { NotificationView } from "../../services/notificationsApi";

const LATE_STATE_LABEL: Record<string, string> = { Open: "Not arrived yet", Rescheduled: "Rescheduled", Resolved: "Resolved" };

/** The state badge's words: a late notice has its own (ALV-N032: Open, Rescheduled, Resolved); every other kind with a state is a confirmation reminder (ALV-N031). */
export const stateLabel = (n: NotificationView): string =>
  (n.kind === "appointment.late" ? LATE_STATE_LABEL[n.reminderState ?? ""] : REMINDER_STATE_LABEL[n.reminderState as keyof typeof REMINDER_STATE_LABEL]) ?? n.reminderState ?? "";
