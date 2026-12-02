import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { ApiError } from "../../services/authApi";
import { findRecipients, problemsOf, sendMessage } from "../../services/notificationsApi";
import type { MessageView, Priority, Problem, RecipientChoice } from "../../services/notificationsApi";

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(16).slice(2)}`);

interface Person { userId: string; name: string }

/**
 * ALV-N015: write a message, or a reply (which joins the thread). Plain text only. The idempotency key is made once per attempt and kept for a retry after a
 * failure, so pressing Send again cannot send it twice; changing the form starts a new attempt.
 *
 * ALV-N027 slice 5 (F-140, Addendum 02): a reply to someone else's message starts addressed to its sender (a reply to one's own message starts empty). The
 * people chosen are listed under "Selected", by name only (an id is used to identify a person and in the request, never shown), each with Remove. The
 * pre-filled sender always belongs to the CURRENT reply target: a new target replaces it, and closing the reply discards it. Once the person has changed the
 * selection themselves, a pre-fill that comes later never overwrites it. The server still decides who can receive a message (a disabled sender is refused
 * beside To, as before).
 */
export function ComposeMessage({ reply, onSent }: { reply?: { message: MessageView }; onSent: (m: MessageView) => void }) {
  const [people, setPeople] = useState<RecipientChoice[]>([]);
  const [chosen, setChosen] = useState<Person[]>([]);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState(reply?.message.subject ? `Re: ${reply.message.subject}`.slice(0, 120) : "");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<Priority>("Normal");
  const [problems, setProblems] = useState<Problem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());
  const changed = () => { key.current = newKey(); };
  const touched = useRef(false);                           // the person has changed the selection themselves
  const prefilled = useRef<string | null>(null);           // the id the current pre-fill added, while it is still the pre-fill's

  const target = reply?.message;
  const prefillId = target && !target.isFromMe ? target.senderUserId : null;
  const prefillName = target && !target.isFromMe ? target.senderName : null;
  useEffect(() => {
    // the pre-fill follows the current reply target only: the previous target's pre-filled person goes, the new one comes in unless the person has already
    // made their own selection
    setChosen((cur) => {
      const kept = prefilled.current ? cur.filter((p) => p.userId !== prefilled.current) : cur;
      prefilled.current = null;
      if (touched.current || !prefillId || !prefillName || kept.some((p) => p.userId === prefillId)) return kept;
      prefilled.current = prefillId;
      return [{ userId: prefillId, name: prefillName }, ...kept];
    });
  }, [target?.id, prefillId, prefillName]);

  useEffect(() => {
    let live = true;
    findRecipients(search).then((p) => { if (live) setPeople(p); }).catch(() => { if (live) setPeople([]); });
    return () => { live = false; };
  }, [search]);

  function choose(person: Person, on: boolean) {
    changed();
    touched.current = true;
    if (prefilled.current === person.userId) prefilled.current = null;        // the person now owns that choice
    setChosen((cur) => (on ? (cur.some((p) => p.userId === person.userId) ? cur : [...cur, person]) : cur.filter((p) => p.userId !== person.userId)));
  }

  const problem = (field: string) => problems.find((p) => p.field.toLowerCase() === field.toLowerCase())?.message;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setProblems([]);
    try {
      const result = await sendMessage({ recipientUserIds: chosen.map((p) => p.userId), subject, body, priority, inReplyToMessageId: reply?.message.id ?? null }, key.current);
      key.current = newKey();
      onSent(result.message);
    } catch (err) {
      setProblems(problemsOf(err));
      setError(err instanceof ApiError ? err.message : "The message could not be sent. Try again; it will not be sent twice.");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} aria-label={reply ? "Reply" : "New message"} noValidate>
      {error && <p role="alert">{error}</p>}
      <fieldset>
        <legend>To</legend>
        {problem("recipientUserIds") && <p role="alert">{problem("recipientUserIds")}</p>}
        {chosen.length > 0 && (
          <ul aria-label="Selected" className="alv-msg-selected">
            {chosen.map((p) => (
              <li key={p.userId}>
                {p.name}{" "}
                <Button type="button" onClick={() => choose(p, false)} aria-label={`Remove ${p.name}`}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
        <FormField label="Find a person" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul>
          {people.map((p) => (
            <li key={p.userId}>
              <label>
                <input type="checkbox" checked={chosen.some((c) => c.userId === p.userId)} onChange={(e) => choose({ userId: p.userId, name: p.name }, e.target.checked)} />
                {p.name} ({p.role})
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <FormField label="Subject" value={subject} maxLength={120} error={problem("subject")} onChange={(e) => { changed(); setSubject(e.target.value); }} />
      <div className="alv-form-field">
        <label htmlFor="msg-body" className="alv-form-field__label">Message (plain text, up to 2000 characters)</label>
        <textarea id="msg-body" rows={6} maxLength={2000} value={body} aria-invalid={problem("body") ? true : undefined}
          onChange={(e) => { changed(); setBody(e.target.value); }} />
        {problem("body") && <p role="alert">{problem("body")}</p>}
      </div>
      <div className="alv-form-field">
        <label htmlFor="msg-priority" className="alv-form-field__label">Priority</label>
        <select id="msg-priority" value={priority} onChange={(e) => { changed(); setPriority(e.target.value as Priority); }}>
          <option>Normal</option><option>Important</option><option>Urgent</option>
        </select>
      </div>
      <Button type="submit" variant="primary" disabled={busy}>{busy ? "Sending…" : "Send"}</Button>
    </form>
  );
}
