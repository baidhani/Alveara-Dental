import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { listLibrary } from "../../services/documentsApi";
import { caseErrorMessage, getCaseDocuments, linkCaseDocument, unlinkCaseDocument } from "../../services/externalCasesApi";
import type { CaseDocument, ExternalCase } from "../../services/externalCasesApi";
import { formatDay } from "./externalCaseFormat";
import "../followups/followups.css";
import { useDateFormat } from "../../time/dateFormat";
import { formatDateOnly } from "../../components/dateOnly";

interface Props { c: ExternalCase; canManage: boolean; onChanged: () => void }

/**
 * ALV-009-C02: the documents linked to a case. They are the patient's own library documents shown here by reference, never copies. A link whose document can no longer be shown is listed with the reason (inactive, file
 * missing, failed its integrity check) rather than dropped. People who may manage the case can link another of the patient's active documents or remove a link (the document itself stays in the library). A failed load says it
 * could not load rather than showing an empty list.
 */
export function CaseDocumentsSection({ c, canManage, onChanged }: Props) {
  useDateFormat();
  const [docs, setDocs] = useState<CaseDocument[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [options, setOptions] = useState<{ id: string; title: string; categoryName: string; date: string }[]>([]);   // ALV-N027 slice 8 step 3c (code review R01 pattern): raw parts, the option text built at render
  const [choice, setChoice] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 39): "Link a document" opens the picker (unchanged) in a modal dialog; a refusal is said inside it
  const [picking, setPicking] = useState(false);
  const [linking, setLinking] = useState(false);
  const closePicker = () => { setPicking(false); setChoice(""); setError(null); };
  const open = c.status !== "Completed" && c.status !== "Cancelled";

  const load = useCallback((signal?: AbortSignal) => {
    getCaseDocuments(c.kind, c.id, signal).then((d) => { setDocs(d); setFailed(false); }).catch(() => { if (!signal?.aborted) setFailed(true); });
  }, [c.kind, c.id]);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);

  useEffect(() => {
    if (!canManage || !open) return;
    const controller = new AbortController();
    listLibrary(c.patientId, { status: "Active" }, controller.signal)
      .then((lib) => setOptions(lib.entries.filter((e) => e.kind === "Document" && e.document).map((e) => ({ id: e.document!.id, title: e.title, categoryName: e.categoryName, date: e.date }))))
      .catch(() => { /* the picker simply stays empty; linking is not offered without the library */ });
    return () => controller.abort();
  }, [canManage, open, c.patientId]);

  async function link() {
    if (!choice) return;
    setError(null); setStatus(null); setLinking(true);
    try { await linkCaseDocument(c.kind, c.id, choice); setChoice(""); setPicking(false); setStatus("Document linked."); load(); onChanged(); }
    catch (err) { setError(caseErrorMessage(err)); }
    finally { setLinking(false); }
  }

  async function unlink(d: CaseDocument) {
    setError(null); setStatus(null);
    try { await unlinkCaseDocument(c.kind, c.id, d.documentId); setStatus(`Removed the link to ${d.fileName}. The document is still in the library.`); load(); onChanged(); }
    catch (err) { setError(caseErrorMessage(err)); }
  }

  const linked = new Set((docs ?? []).map((d) => d.documentId));
  return (
    <section aria-labelledby="alv-ec-docs-title" className="alv-fu-docs">
      <h2 id="alv-ec-docs-title">Linked documents</h2>
      <p className="alv-clinical__status" role="status" aria-live="polite">{status ?? ""}</p>
      {error && !picking && <p role="alert" className="alv-fu-error">{error}</p>}
      {failed ? <p role="alert" className="alv-fu-error">Could not load the linked documents. Do not assume there are none.</p>
        : docs === null ? <p>Loading the linked documents…</p>
        : docs.length === 0 ? <p>No documents are linked to this case.</p> : (
          <ul className="alv-fu-list" aria-label="Linked documents">
            {docs.map((d) => (
              <li key={d.documentId}>
                <strong>{d.fileName}</strong> <span className="alv-fu-item__meta">{d.category}, {formatDay(d.documentDate)}{d.description ? `, ${d.description}` : ""}</span>
                {d.broken && <p role="note" className="alv-fu-error">Broken link: {d.brokenReason}</p>}
                {canManage && open && <Button type="button" onClick={() => unlink(d)} aria-label={`Remove the link to ${d.fileName}`}>Remove link</Button>}
              </li>
            ))}
          </ul>
        )}
      {canManage && open && <div className="alv-fu-actions"><Button type="button" onClick={() => { setError(null); setStatus(null); setPicking(true); }}>Link a document</Button></div>}
      <ModalDialog open={canManage && open && picking} title="Link a document" busy={linking} onClose={closePicker}>
        {picking && (<>
        {error && <p role="alert" className="alv-fu-error">{error}</p>}
        <div className="alv-form-field">
          <label htmlFor="alv-ec-doc-pick" className="alv-form-field__label">Link another of this patient&apos;s documents</label>
          <select id="alv-ec-doc-pick" value={choice} onChange={(e) => setChoice(e.target.value)} disabled={linking}>
            <option value="">Choose a document…</option>
            {options.filter((o) => !linked.has(o.id)).map((o) => <option key={o.id} value={o.id}>{`${o.title} (${o.categoryName}, ${formatDateOnly(o.date)})`}</option>)}
          </select>
        </div>
        <div className="alv-fu-actions">
          <Button type="button" variant="primary" onClick={link} disabled={!choice || linking}>Link document</Button>
          <Button type="button" onClick={() => requestCloseActive(closePicker)} disabled={linking}>Cancel</Button>
        </div>
        </>)}
      </ModalDialog>
    </section>
  );
}
