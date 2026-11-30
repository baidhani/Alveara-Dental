import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { SidePanel } from "../../components/surface/SidePanel";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { useJustSaved } from "../../components/surface/useJustSaved";
import { requestCloseActive } from "../../components/surface/useSurface";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { contentUrl, listCategories, listDocumentEncounters, listLibrary, problemsOf, reactivateDocument } from "../../services/documentsApi";
import type { CategoryView, DocumentLibrary, EncounterChoice, LibraryFilter } from "../../services/documentsApi";
import type { PatientDetail } from "../../services/patientsApi";
import { documentProblemMessage, downloadDocument, openDocument } from "../../services/documentContent";
import { DocumentDetailsPanel } from "./DocumentDetailsPanel";
import { DocumentEditForm } from "./DocumentEditForm";
import { DocumentFilters } from "./DocumentFilters";
import type { FilterErrors } from "./documentFilter";
import { DocumentGrid, DocumentTable } from "./DocumentEntries";
import type { EntryHandlers } from "./DocumentEntries";
import { DocumentImportForm } from "./DocumentImportForm";
import { DocumentInactivateForm } from "./DocumentInactivateForm";
import "./Documents.css";

const FILTER_FIELDS: Record<string, keyof FilterErrors> = { category: "category", encounter: "encounter", toothKey: "toothKey", regionKey: "regionKey", from: "from", to: "to", text: "text", status: "status" };

/**
 * STORY-010 and ALV-010-C01: the patient workspace's Documents tab - imported documents and signed forms in one library, each labelled for what it is. The library can be filtered (category, encounter, tooth or
 * region, dates, status, a word), shown as a list or as thumbnails, and each document can be previewed (pictures), opened or downloaded, read (its history, with every inactivation and its reason) and, by staff
 * who may import, edited, made inactive (never deleted) and reactivated. Signed forms are read-only entries that link to the form. Wording and states are truthful: a failed load is an error, never an empty list.
 */
export function DocumentsPanel({ patient, canImport, canManage }: { patient: PatientDetail; canImport: boolean; canManage: boolean }) {
  const [library, setLibrary] = useState<DocumentLibrary | null>(null);
  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [encounters, setEncounters] = useState<EncounterChoice[]>([]);
  const [filter, setFilter] = useState<LibraryFilter>({});
  const [filterErrors, setFilterErrors] = useState<FilterErrors>({});
  const [view, setView] = useState<"list" | "grid">("list");
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [inactivating, setInactivating] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);   // ALV-N027 S3-11 (A4 F2h, row 123): the import form is in a side panel
  const [saving, setSaving] = useState(false);
  // ALV-N027 S3-11 (A4 F5, row 126; owner 2026-11-29): after an inactivation, once the list has reloaded, focus goes to the row's "More" trigger when the row is still
  // listed (inactive documents shown), else to the Documents heading
  const [inactivatingBusy, setInactivatingBusy] = useState(false);
  const [focusAfter, setFocusAfter] = useState<string | null>(null);
  const justSaved = useJustSaved();

  useEffect(() => {
    const controller = new AbortController();
    listCategories(true, controller.signal).then(setCategories).catch(() => { if (!controller.signal.aborted) setCategories([]); });
    listDocumentEncounters(patient.id, controller.signal).then((e) => setEncounters(Array.isArray(e) ? e : [])).catch(() => { if (!controller.signal.aborted) setEncounters([]); });
    return () => controller.abort();
  }, [patient.id]);

  useEffect(() => {
    const controller = new AbortController();
    listLibrary(patient.id, filter, controller.signal)
      .then((l) => { setLibrary(l); setFailed(false); setFilterErrors({}); })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const problems = err instanceof ApiError && err.code === "metadata_invalid" ? problemsOf(err) : [];
        if (problems.length > 0) { setFilterErrors(Object.fromEntries(problems.filter((p) => FILTER_FIELDS[p.field]).map((p) => [FILTER_FIELDS[p.field], p.message]))); return; }
        setFailed(true);
      });
    return () => controller.abort();
  }, [patient.id, filter, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    if (focusAfter === null || library === null) return;
    const id = focusAfter;
    setFocusAfter(null);
    const timer = window.setTimeout(() => (document.getElementById(`alv-doc-more-${id}`) ?? document.getElementById("alv-documents-title"))?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [library]);   // eslint-disable-line react-hooks/exhaustive-deps -- runs when the reloaded list arrives
  const find = (id: string | null) => (id ? library?.entries.find((e) => e.id === id && e.document) ?? null : null);
  const editingEntry = find(editing);
  const inactivatingEntry = find(inactivating);
  const previewEntry = find(previewing);

  async function reactivate(id: string) {
    const entry = find(id);
    if (!entry?.document) return;
    setMessage(null); setError(null); setConflict(null);
    try {
      await reactivateDocument(id, entry.document.rowVersion);
      setMessage(`${entry.title} is active again.`);
      reload();
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else setError(err instanceof ApiError ? err.message : "Could not reach the server. Nothing was changed. Check your connection and try again.");
    }
  }

  /**
   * ALV-N026 (F-131), ALV-N027 (U-023): opening and downloading both go through the one content path (services/documentContent), which handles the real content response.
   * A file lost at any point, or any other refusal, is explained here, naming who can help; the browser never shows a raw error page.
   */
  async function openChecked(id: string, title: string) {
    setMessage(null); setError(null);
    try { await openDocument(id, title); } catch (err) { setError(documentProblemMessage(title, err, "opened")); }
  }

  async function downloadChecked(id: string, title: string) {
    setMessage(null); setError(null);
    try { await downloadDocument(id, title); } catch (err) { setError(documentProblemMessage(title, err, "downloaded")); }
  }

  const filtered = Object.values(filter).some((v) => v !== undefined && v !== null && v !== "");

  const open = (set: (id: string | null) => void, id: string) => { setMessage(null); setEditing(null); setInactivating(null); setPreviewing(null); setDetails(null); set(id); };
  const handlers: EntryHandlers = {
    canEdit: canManage,   // ALV-N026 (PD-24): editing, inactivating and reactivating need ManageDocuments; importing no longer implies it
    isJustSaved: justSaved.is,
    onEdit: (id) => open(setEditing, id),
    onInactivate: (id) => open(setInactivating, id),
    onReactivate: (id) => void reactivate(id),
    onPreview: (id) => open(setPreviewing, id),
    onDetails: (id) => open(setDetails, id),
    onOpen: (id, title) => void openChecked(id, title),
    onDownload: (id, title) => void downloadChecked(id, title),
  };

  return (
    <section aria-labelledby="alv-documents-title">
      <h2 id="alv-documents-title" className="alv-workspace__section-title" tabIndex={-1}>Documents</h2>
      {failed && <ErrorState title="Could not load the documents" action={<Button onClick={reload}>Retry</Button>} />}
      {!failed && library === null && <LoadingState label="Loading documents…" />}
      {library && !failed && (
        <>
          {canImport && <div className="alv-clinical__section-actions"><Button type="button" variant="primary" onClick={() => { setMessage(null); setImporting(true); }}>Import a document</Button></div>}
          <SidePanel open={canImport && importing} title="Import a document" busy={saving} onClose={() => setImporting(false)} returnFocusTo="alv-documents-title">
            {canImport && importing && (
              <DocumentImportForm patientId={patient.id} categories={categories.filter((c) => c.isActive && c.readable !== false)} encounters={encounters} maxBytes={library.maxUploadBytes}
                onImported={(name, id) => { setImporting(false); setMessage(`Imported ${name}.`); justSaved.mark(id); reload(); }}
                onCancel={() => requestCloseActive(() => setImporting(false))} onBusyChange={setSaving} />
            )}
          </SidePanel>
          <DocumentFilters categories={categories} encounters={encounters} errors={filterErrors} onApply={(f) => { setFilterErrors({}); setFilter(f); }} />
          <fieldset className="alv-documents__view" role="radiogroup" aria-label="View">
            <legend className="alv-documents__view-legend">View</legend>
            <label><input type="radio" name="alv-documents-view" checked={view === "list"} onChange={() => setView("list")} /> List</label>
            <label><input type="radio" name="alv-documents-view" checked={view === "grid"} onChange={() => setView("grid")} /> Thumbnails</label>
          </fieldset>
          <p className="alv-workspace__note">PDFs open in your browser's own viewer in a new tab; pictures can also be previewed here. Other files are downloaded.</p>
          {message && <p className="alv-documents__status" role="status">{message}</p>}
          {error && <p className="alv-form-field__error" role="alert">{error}</p>}
          {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => { setConflict(null); reload(); }} />}
          {/* ALV-N027 S3-11 (A4 F2h, row 125): Edit opens the form (unchanged; it shows its own conflict banner) in a side panel */}
          <SidePanel open={!!editingEntry?.document} title={editingEntry ? `Edit ${editingEntry.title}` : "Edit document"} busy={saving} onClose={() => setEditing(null)} returnFocusTo="alv-documents-title">
            {editingEntry?.document && (
              <DocumentEditForm
                key={editingEntry.document.id + editingEntry.document.rowVersion}
                document={editingEntry.document}
                categories={categories}
                encounters={encounters}
                onSaved={() => { setMessage(`Saved changes to ${editingEntry.title}.`); justSaved.mark(editingEntry.id); setEditing(null); reload(); }}
                onCancel={() => requestCloseActive(() => setEditing(null))}
                onReload={() => { setEditing(null); reload(); }}
                onBusyChange={setSaving}
              />
            )}
          </SidePanel>
          <ModalDialog open={!!inactivatingEntry?.document} title={inactivatingEntry?.document ? `Making ${inactivatingEntry.document.originalFileName} inactive` : "Make a document inactive"}
            busy={inactivatingBusy} onClose={() => setInactivating(null)} returnFocusTo="alv-documents-title">
          {inactivatingEntry?.document && (
            <DocumentInactivateForm
              key={inactivatingEntry.document.id + inactivatingEntry.document.rowVersion}
              document={inactivatingEntry.document}
              onBusyChange={setInactivatingBusy}
              onDone={() => { setMessage(`${inactivatingEntry.title} is now inactive.`); setFocusAfter(inactivatingEntry.id); setInactivating(null); reload(); }}
              onCancel={() => setInactivating(null)}
              onReload={() => { setInactivating(null); reload(); }}
            />
          )}
          </ModalDialog>
          {previewEntry && (
            <section className="alv-documents__preview" aria-label={`Preview of ${previewEntry.title}`}>
              <div className="alv-documents__actions"><h3 className="alv-documents__details-title">{previewEntry.title}</h3><Button type="button" onClick={() => setPreviewing(null)}>Close preview</Button></div>
              <img src={contentUrl(previewEntry.id)} alt={previewEntry.title} className="alv-documents__preview-image" />
            </section>
          )}
          {details && library.entries.find((e) => e.id === details) && (
            <DocumentDetailsPanel documentId={details} title={library.entries.find((e) => e.id === details)!.title} onClose={() => setDetails(null)} />
          )}
          {library.entries.length === 0 ? (
            filtered
              ? <EmptyState title="No documents match this filter" description="Change the filters, or use Clear filters above to see every document." />
              : <EmptyState title="No documents yet" description="Imported documents and signed forms for this patient appear here." />
          ) : view === "list" ? (
            <DocumentTable entries={library.entries} patientId={patient.id} encounters={encounters} handlers={handlers} />
          ) : (
            <DocumentGrid entries={library.entries} patientId={patient.id} encounters={encounters} handlers={handlers} />
          )}
        </>
      )}
    </section>
  );
}
