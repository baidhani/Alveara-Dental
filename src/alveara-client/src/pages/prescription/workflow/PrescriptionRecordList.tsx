import { useEffect, useId, useRef, useState } from "react";
import type { IssueKind, PrescriptionRecord } from "../../../services/prescriptionWorkflowApi";
import { when } from "../../treatmentplan/treatmentPlanRules";
import { allergyResultWords, doseWords } from "../prescriptionText";
import { quantityWords, statusWords } from "./workflowRules";
import { useDateFormat } from "../../../time/dateFormat";

interface Props {
  records: PrescriptionRecord[];
  /** Whether the signed-in person may change a prescription. It only decides which buttons are drawn (the server checks every call). */
  canPrescribe: boolean;
  /** ALV-N026 S6: opens a server-made PDF - a print (Active only) or a record copy. */
  onPrint: (id: string, kind: IssueKind) => void;
  onAmend: (id: string) => void;
  /** Ends a prescription with a reason. Resolves to a message to show when it was refused, or null when it was recorded. */
  onEnd: (kind: "cancel" | "discontinue", id: string, reason: string) => Promise<string | null>;
  /** ALV-N042: the record to move keyboard focus to once it is listed (the prescription just finalized). */
  focusId?: string | null;
}

/**
 * ALV-016-C01: the patient's finalized prescriptions, newest first, each with its status, what finalizing recorded (instructions, quantity, refills), who prescribed it and when, what the allergy check said at the time
 * and its history. A prescription is never edited or deleted here: it can be printed, amended (a new draft that replaces it when finalized), cancelled or discontinued (each with a reason that is kept).
 * ALV-N026 S6: an Active one prints as a PDF; any one can be issued as a record copy (a new copy dated today with today's status; an ended one is marked "do not dispense").
 * One saved before instructions, quantity and refills were recorded says so, and cannot be printed until it is amended.
 */
export function PrescriptionRecordList({ records, canPrescribe, onPrint, onAmend, onEnd, focusId = null }: Props) {
  useDateFormat();
  const focusTarget = useRef<HTMLHeadingElement>(null);
  const listed = focusId !== null && records.some((r) => r.id === focusId);
  useEffect(() => { if (listed) focusTarget.current?.focus(); }, [listed, focusId]);
  const uid = useId();
  const [ending, setEnding] = useState<{ id: string; kind: "cancel" | "discontinue" } | null>(null);
  const [reason, setReason] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirmEnd() {
    if (!ending) return;
    setBusy(true);
    const refused = await onEnd(ending.kind, ending.id, reason);
    setBusy(false);
    setRefusal(refused);
    if (refused === null) { setEnding(null); setReason(""); }
  }

  if (records.length === 0) return <p className="alv-clinical__meta">No prescription has been recorded for this patient. That means none has been recorded here, not that none was ever given.</p>;
  return (
    <ul className="alv-rx__list" aria-label="Prescriptions on record">
      {records.map((p) => (
        <li key={p.id} className="alv-rx__item" data-status={p.status}>
          <h4 className="alv-rx__medication" ref={p.id === focusId ? focusTarget : undefined} tabIndex={p.id === focusId ? -1 : undefined}>{p.medication}</h4>
          <p>{doseWords(p)} · {p.frequency}</p>
          <p><strong>Status:</strong> {statusWords(p.status)}</p>
          {p.hasDetails ? (
            <>
              <p className="alv-rx__note">{p.instructions}</p>
              <p>Quantity {quantityWords(p.quantityValue, p.quantityUnit)} · Refills {p.refills}</p>
            </>
          ) : <p className="alv-clinical__meta">Saved before instructions, quantity and refills were recorded. Amend it to add them; it cannot be printed until then.</p>}
          {p.supersededByPrescriptionId && <p className="alv-clinical__meta">Replaced by a later amendment (listed above).</p>}
          {p.supersedesPrescriptionId && <p className="alv-clinical__meta">This is an amendment; it replaces an earlier version (listed below).</p>}
          <p className="alv-clinical__meta">Prescribed by {p.prescribedByName ?? "an unnamed user"} on {when(p.prescribedAtUtc)}.</p>
          <p className="alv-clinical__meta">{allergyResultWords(p)}</p>
          {p.reviewNote && <p className="alv-rx__note"><strong>Prescriber&apos;s review:</strong> {p.reviewNote}</p>}
          {p.events.length > 0 && (
            <details>
              <summary>History</summary>
              <ul aria-label={`History of ${p.medication}`}>
                {p.events.map((e, i) => <li key={i}>{e.eventType} by {e.actorName ?? "an unnamed user"} on {when(e.occurredAtUtc)}{e.reason ? `: ${e.reason}` : ""}</li>)}
              </ul>
            </details>
          )}
          <div className="alv-clinical__row-actions">
            {p.hasDetails && p.status === "Active" && <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => onPrint(p.id, "Print")}>Print {p.medication} (PDF)</button>}
            {p.hasDetails && <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => onPrint(p.id, "RecordCopy")}>Record copy of {p.medication} (PDF)</button>}
            {canPrescribe && p.status === "Active" && (
              <>
                <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => onAmend(p.id)}>Amend {p.medication}</button>
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { setEnding({ id: p.id, kind: "cancel" }); setRefusal(null); }}>Cancel {p.medication}</button>
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { setEnding({ id: p.id, kind: "discontinue" }); setRefusal(null); }}>Discontinue {p.medication}</button>
              </>
            )}
          </div>
          {ending?.id === p.id && (
            <div className="alv-rx__end">
              <label htmlFor={`${uid}-${p.id}`}>{ending.kind === "cancel" ? "Why is this prescription being cancelled? (kept with it)" : "Why is this prescription being discontinued? (kept with it)"}</label>
              <textarea id={`${uid}-${p.id}`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              {refusal && <p role="alert" className="alv-rx__error">{refusal}</p>}
              <div className="alv-clinical__row-actions">
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void confirmEnd()}>{ending.kind === "cancel" ? "Confirm cancellation" : "Confirm discontinuation"}</button>
                <button type="button" className="btn btn-outline-secondary btn-sm" disabled={busy} onClick={() => { setEnding(null); setReason(""); setRefusal(null); }}>Keep it active</button>
              </div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
