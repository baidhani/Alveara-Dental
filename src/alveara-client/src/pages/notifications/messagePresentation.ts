import type { MessageListItem } from "../../services/notificationsApi";

/** How many names a Sent row shows before "+k" (Addendum 02 §4). */
export const NAMES_SHOWN = 3;

/** The first {@link NAMES_SHOWN} names in the order given, then "+k" for the rest; "" for none. */
export function namesWithMore(names: readonly string[], shown = NAMES_SHOWN): string {
  if (names.length === 0) return "";
  const head = names.slice(0, shown).join(", ");
  return names.length > shown ? `${head} +${names.length - shown}` : head;
}

/**
 * ALV-N027 slice 5 (Addendum 02, review R01): a Sent row's "to ... · read by ..." text, built from the server's recipients (already in name-then-id order).
 * Only names are used; a recipient's id is never shown. "Read" is the server's meaning (Addendum 02 §3).
 */
export function sentRowText(item: Pick<MessageListItem, "recipients" | "recipientCount" | "readCount">): string {
  const recipients = item.recipients ?? [];
  if (recipients.length === 0) return `to ${item.recipientCount}, read by ${item.readCount}`;      // a server without the field: the old counts
  const readers = recipients.filter((r) => r.readAtUtc).map((r) => r.name);
  return `to ${namesWithMore(recipients.map((r) => r.name))} · ${readers.length === 0 ? "read by nobody yet" : `read by ${namesWithMore(readers)}`}`;
}
