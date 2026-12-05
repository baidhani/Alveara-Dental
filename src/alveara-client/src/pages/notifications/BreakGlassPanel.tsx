import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ApiError } from "../../services/authApi";
import { breakGlass } from "../../services/notificationsApi";
import type { BreakGlassResult } from "../../services/notificationsApi";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

type Target = "message" | "thread";
interface Opened { target: Target; id: string; result: BreakGlassResult }

const DIALOG_TITLE = "Open a message for review";

/**
 * ALV-N015: the break-glass action that opens ONE message or ONE thread with a written reason and a confirmation. Every attempt is audited by the server,
 * which also checks the reason and the confirmation (nothing is checked only here, so every attempt reaches the audit).
 *
 * ALV-N027 S3-11 (A4 R03 F5 part 14, row 76; owner 2026-11-30): the authorization and justification ask in a modal dialog opened by "Open a message for
 * review…". Anything entered makes closing ask first; while the request runs the dialog cannot close or send again; a refusal is said once, inside, and
 * nothing private is shown. Only after the server authorizes does the dialog close, clear its id, reason and confirmation, and show the opened content on
 * the page under "Opened for review: message …" (focused after that render). A new review replaces the previous one; it is never added to it.
 */
export function BreakGlassPanel() {
  useDateFormat();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<Target>("message");
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [focusResult, setFocusResult] = useState(false);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const dirty = target !== "message" || id !== "" || reason !== "" || confirmed;

  useEffect(() => {
    if (!focusResult || open) return;
    setFocusResult(false);
    resultHeadingRef.current?.focus();
  }, [focusResult, open]);

  const clear = () => { setTarget("message"); setId(""); setReason(""); setConfirmed(false); setError(null); };
  const close = () => { setOpen(false); clear(); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setOpened(null);                                   // the previous review is not kept on the page while a new one is asked for
    try {
      const result = await breakGlass({ ...(target === "message" ? { messageId: id.trim() } : { threadId: id.trim() }), reason, confirmed });
      setOpened({ target, id: id.trim(), result });
      close();
      setFocusResult(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The request could not be completed. Nothing was shown.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="bg-title">
      <h2 id="bg-title">Open a private message (audited)</h2>
      <p>This opens one message or one thread. Your reason and the access are recorded and cannot be removed.</p>
      <Button type="button" variant="danger" onClick={() => setOpen(true)}>Open a message for review…</Button>
      <ModalDialog open={open} title={DIALOG_TITLE} description="Your reason and the access are recorded and cannot be removed." dirty={dirty} busy={busy} onClose={close}>
        <FocusFirstError>
          <form onSubmit={submit} noValidate aria-label={DIALOG_TITLE}>
            {error && <p role="alert">{error}</p>}
            <label>Open one{" "}
              <select value={target} onChange={(e) => setTarget(e.target.value as Target)} disabled={busy}><option value="message">message</option><option value="thread">thread</option></select>
            </label>
            <FormField label={target === "message" ? "Message id" : "Thread id"} value={id} onChange={(e) => setId(e.target.value)} disabled={busy} />
            <FormField label="Reason (required)" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} disabled={busy} />
            <label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={busy} /> I confirm I am opening private messages</label>
            <div className="alv-config-panel__form-actions">
              <Button type="submit" variant="danger" disabled={busy}>{busy ? "Opening…" : "Open"}</Button>
              <Button type="button" onClick={() => requestCloseActive(close)} disabled={busy}>Cancel</Button>
            </div>
          </form>
        </FocusFirstError>
      </ModalDialog>
      {opened && (
        <section aria-labelledby="bg-result-title">
          <h3 id="bg-result-title" ref={resultHeadingRef} tabIndex={-1}>Opened for review: {opened.target} {opened.id}</h3>
          {opened.result.messages.map((m) => (
            <article key={m.id} aria-label={`Message from ${m.senderName}`}>
              <p><strong>{m.subject ?? "(no subject)"}</strong> from {m.senderName} to {m.recipientNames.join(", ")} <small>{m.sentAtUtc ? showInstant(m.sentAtUtc) : ""}</small></p>
              <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
