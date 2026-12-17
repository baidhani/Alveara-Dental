import { useState } from "react";
import { Button } from "../../components/Button";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { useRoutedDialog } from "../../components/surface/dialogMessageRouting";
import { focusHeadingIfLost } from "../../components/surface/focusTrap";
import { JustSavedLabel } from "../../components/surface/JustSavedLabel";
import { justSavedRowId } from "../../components/surface/useJustSaved";
import { attachClearanceDocument, cancelClearance, receiveClearance, resolveClearance } from "../../services/safetyApi";
import type { Clearance, SafetyContext } from "../../services/safetyApi";
import { DocumentPicker } from "./DocumentPicker";
import { ReasonForm } from "./SafetyForms";
import type { SaveResult } from "./SafetyForms";
import { SafetyHistory } from "./SafetyHistory";
import { when } from "./safetyText";
import "./Safety.css";
import { useDateFormat } from "../../time/dateFormat";
import { formatDateOnly } from "../../components/dateOnly";

type Mode = "view" | "receive" | "resolve" | "cancel" | "document";

const STATUS_WORDS: Record<Clearance["status"], string> = { Requested: "Requested - waiting", Received: "Received - not yet resolved", Resolved: "Resolved", Cancelled: "Cancelled" };

interface Props {
  /** ALV-N022 A3: whose documents the picker offers. */
  patientId: string;
  clearance: Clearance;
  canWrite: boolean;
  busy: boolean;
  run: (change: () => Promise<SafetyContext>, savedText: string) => Promise<SaveResult>;
}

/**
 * ALV-N011: one clearance and its workflow. Requested -> Received -> Resolved (or Cancelled), each step with who, when and why. RECEIVED IS NOT RESOLVED: a received clearance stays
 * open and is said to be "not yet resolved" until someone resolves it with a reason; a clearance still waiting offers no resolve at all. The supporting document may not be
 * available yet - the clearance can be received without it, says "document not yet attached" in words, and the reference can be attached later (documents are a later story, so
 * the reference is just text).
 */
export function ClearanceCard({ patientId, clearance: c, canWrite, busy, run, justSaved = false }: Props & { justSaved?: boolean }) {
  useDateFormat();
  const [mode, setMode] = useState<Mode>("view");
  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 106): receive, attach, resolve and cancel are modal dialogs; the safety panel routes their messages while one is open
  useRoutedDialog(mode !== "view");
  const label = `${c.kind} clearance: ${c.reason}`;
  const open = c.status === "Requested" || c.status === "Received";

  return (
    <li className="alv-safety__entry alv-safety__entry--clearance" id={justSavedRowId(c.id)}>
      <div className="alv-safety__entry-main">
        <p className="alv-safety__entry-title">
          {c.kind} clearance <span className={`alv-clinical__badge alv-clinical__badge--${open ? "draft" : "finalized"}`}>{STATUS_WORDS[c.status]}</span>
        {justSaved && <JustSavedLabel />}</p>
        <p className="alv-clinical__entry-details">{c.reason}</p>
        <p className="alv-clinical__meta">
          Requested {when(c.requestedAtUtc)} by {c.requestedByName ?? "a staff member"}{c.requestedFrom ? ` from ${c.requestedFrom}` : ""}
          {c.receivedAtUtc ? ` · Received ${when(c.receivedAtUtc)} by ${c.receivedByName ?? "a staff member"}${c.receivedNote ? `: ${c.receivedNote}` : ""}` : ""}
        </p>
        {c.closedAtUtc && <p className="alv-clinical__meta">{c.status === "Resolved" ? "Resolved" : "Cancelled"} {when(c.closedAtUtc)} by {c.closedByName ?? "a staff member"}: {c.closingReason}</p>}
        {c.documentId && <p className="alv-clinical__meta">Supporting document: {c.documentFileName && c.documentDate ? `${c.documentFileName} (${formatDateOnly(c.documentDate)})` : c.documentName ?? "a document of this patient"}</p>}
        {c.documentReference && <p className="alv-clinical__meta">Free-text reference (legacy): {c.documentReference}</p>}{/* ALV-N022 A3 (D-1 B): kept, shown as legacy */}
        {c.documentPending && <p className="alv-clinical__note" role="note">Supporting document not yet attached.{canWrite ? " Attach the reference when it arrives." : ""}</p>}
        <SafetyHistory kind="clearance" id={c.id} name={label} version={c.rowVersion} />

        <ModalDialog open={mode !== "view"} title={mode === "view" ? label : ({ receive: `Mark as received: ${label}`, document: `${c.documentReference ? "Replace" : "Attach"} document: ${label}`, resolve: `Resolve: ${label}`, cancel: `Cancel: ${label}` })[mode]} busy={busy} onClose={() => setMode("view")} returnFocusTo="alv-safety-clearances">
        <FocusFirstError>
        {mode === "receive" && (
          <ReasonForm
            label="Note (optional)"
            hint="Leave the document blank if it has not arrived yet; you can attach it later."
            required={false}
            submitLabel="Mark as received"
            ariaLabel={`Receive ${label}`}
            busy={busy}
            onCancel={() => requestCloseActive(() => setMode("view"))}
            onSubmit={async (note, extra) => {
              const refused = await run(() => receiveClearance(c.id, note, extra.documentId || null, c.rowVersion), "Clearance marked as received.");
              if (!refused) { setMode("view"); focusHeadingIfLost("alv-safety-clearances"); }
              return refused;
            }}
          >
            {(extra, set, errors) => <DocumentPicker patientId={patientId} label="Supporting document (optional)" optional value={extra.documentId ?? ""} error={errors.documentId ?? errors.documentReference} onChange={(v) => set("documentId", v)} />}
          </ReasonForm>
        )}
        {mode === "document" && (
          <ReasonForm
            label="Note (optional)"
            required={false}
            submitLabel="Attach document"
            ariaLabel={`Attach document to ${label}`}
            busy={busy}
            onCancel={() => requestCloseActive(() => setMode("view"))}
            onSubmit={async (_note, extra) => {
              const refused = await run(() => attachClearanceDocument(c.id, extra.documentId ?? "", c.rowVersion), "Document attached.");
              if (!refused) { setMode("view"); focusHeadingIfLost("alv-safety-clearances"); }
              return refused;
            }}
          >
            {(extra, set, errors) => <DocumentPicker patientId={patientId} label="Supporting document" value={extra.documentId ?? ""} error={errors.documentId ?? errors.documentReference} onChange={(v) => set("documentId", v)} />}
          </ReasonForm>
        )}
        {mode === "resolve" && (
          <ReasonForm
            label="Why is this clearance resolved?"
            hint="For example: cleared for treatment with the physician's conditions. This is kept with who resolved it."
            required
            submitLabel="Resolve clearance"
            ariaLabel={`Resolve ${label}`}
            busy={busy}
            onCancel={() => requestCloseActive(() => setMode("view"))}
            onSubmit={async (reason) => {
              const refused = await run(() => resolveClearance(c.id, reason, c.rowVersion), "Clearance resolved.");
              if (!refused) { setMode("view"); focusHeadingIfLost("alv-safety-clearances"); }
              return refused;
            }}
          />
        )}
        {mode === "cancel" && (
          <ReasonForm
            label="Why is this clearance no longer needed?"
            required
            submitLabel="Cancel clearance"
            ariaLabel={`Cancel ${label}`}
            busy={busy}
            onCancel={() => requestCloseActive(() => setMode("view"))}
            onSubmit={async (reason) => {
              const refused = await run(() => cancelClearance(c.id, reason, c.rowVersion), "Clearance cancelled.");
              if (!refused) { setMode("view"); focusHeadingIfLost("alv-safety-clearances"); }
              return refused;
            }}
          />
        )}
        {mode !== "view" && busy && <p className="alv-clinical__meta">Saving…</p>}
        </FocusFirstError>
        </ModalDialog>
      </div>
      {canWrite && c.status !== "Cancelled" && (
        <div className="alv-clinical__row-actions">
          {c.status === "Requested" && <Button type="button" onClick={() => setMode("receive")} disabled={busy} aria-label={`Mark as received: ${label}`}>Mark as received</Button>}
          {c.status === "Received" && <Button type="button" onClick={() => setMode("resolve")} disabled={busy} aria-label={`Resolve: ${label}`}>Resolve</Button>}
          {(c.status === "Received" || c.status === "Resolved") && <Button type="button" onClick={() => setMode("document")} disabled={busy} aria-label={`${c.documentReference ? "Replace" : "Attach"} document: ${label}`}>{c.documentReference ? "Replace document" : "Attach document"}</Button>}
          {open && <Button type="button" onClick={() => setMode("cancel")} disabled={busy} aria-label={`Cancel: ${label}`}>Cancel clearance</Button>}
        </div>
      )}
    </li>
  );
}
