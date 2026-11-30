import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { FormField } from "../../components/FormField";
import { PageHeader } from "../../components/PageHeader";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { addBlocked, addCategory, editCategory, getSettings, listBlocked, listCategories, problemsOf, removeBlocked, setSizeLimit } from "../../services/documentsApi";
import type { BlockedExtension, CategoryView, DocumentSettings } from "../../services/documentsApi";
import "./Documents.css";

const MB = 1024 * 1024;
type Load = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; categories: CategoryView[]; settings: DocumentSettings; blocked: BlockedExtension[] };
type Field = "name" | "limit" | "extension";

/**
 * STORY-010: the administrator's Document settings: which categories documents can be filed under (renamed or stopped, never deleted; at least one stays in use), the largest file that can be imported, and
 * the file types nobody can import (the built-in ones are shown as locked and offer no way to remove them). Each change is sent as it is made with the version that was read; a refusal is shown where it
 * happened with what was typed kept, and a change made by someone else is explained and reloaded on request. The server decides what is allowed; this screen only draws the controls.
 */
export function DocumentSettingsPage() {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [status, setStatus] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const [limit, setLimit] = useState("");
  const [newType, setNewType] = useState("");
  // ALV-N027 S3-11 (Amendment A4 R03, F5, rows 63, 65): adding a category and blocking a file type open their forms (unchanged) in modal dialogs. A problem with the
  // typed value keeps the dialog open with the message beside the field; any other failure closes it, the page says what happened and focus goes back to the button.
  const [adding, setAdding] = useState<"category" | "type" | null>(null);
  const closeAdding = () => { setAdding(null); setNewCategory(""); setNewType(""); setFieldErrors({}); };

  const reload = useCallback(async () => {
    try {
      const [categories, settings, blocked] = await Promise.all([listCategories(true), getSettings(), listBlocked()]);
      setLoad({ kind: "loaded", categories, settings, blocked });
      setLimit(String(Math.round(settings.maxUploadBytes / MB)));
    } catch {
      setLoad({ kind: "error" });
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  /** Runs one change: clears the old messages, reloads what the server now holds on success, and shows a refusal where it belongs. */
  /** Returns "ok", "field" (a problem with the typed value, shown beside the field) or "failed" (said on the page). */
  async function act(change: () => Promise<string>, field?: Field): Promise<"ok" | "field" | "failed"> {
    if (busy) return "failed";
    setBusy(true);
    setStatus(null);
    setActionError(null);
    setFieldErrors({});
    setConflict(null);
    try {
      const done = await change();
      await reload();
      setStatus(done);
      return "ok";
    } catch (err) {
      if (isConcurrencyConflict(err)) { setConflict(err.body); return "failed"; }
      if (!(err instanceof ApiError)) { setActionError("Could not reach the server. Nothing was changed. Check your connection and try again."); return "failed"; }
      const problem = problemsOf(err)[0];
      if (field && (problem || err.status === 409)) { setFieldErrors({ [field]: problem?.message ?? err.message }); return "field"; }
      setActionError(err.message);
      return "failed";
    } finally {
      setBusy(false);
    }
  }

  if (load.kind === "loading") return <LoadingState label="Loading document settings…" />;
  if (load.kind === "error") return <ErrorState title="Could not load the document settings" action={<Button onClick={() => { setLoad({ kind: "loading" }); void reload(); }}>Retry</Button>} />;

  const { categories, settings, blocked } = load;
  const minMb = Math.round(settings.minAllowedBytes / MB);
  const maxMb = Math.round(settings.maxAllowedBytes / MB);

  function saveLimit() {
    if (!/^\d+$/.test(limit.trim()) || Number(limit) < minMb || Number(limit) > maxMb) {
      setFieldErrors({ limit: `Enter a whole number of megabytes from ${minMb} to ${maxMb}.` });
      return;
    }
    void act(async () => { await setSizeLimit(Number(limit) * MB, settings.rowVersion); return "Size limit saved."; }, "limit");
  }

  async function saveCategory() {
    if (!newCategory.trim()) { setFieldErrors({ name: "Enter a name for the category." }); return; }
    const outcome = await act(async () => { const c = await addCategory(newCategory); setNewCategory(""); return `Added ${c.name}.`; }, "name");
    if (outcome !== "field") closeAdding();
  }

  async function saveType() {
    const outcome = await act(async () => { const added = await addBlocked(newType); setNewType(""); return `Blocked .${added.extension}.`; }, "extension");
    if (outcome !== "field") closeAdding();
  }

  return (
    <div>
      <PageHeader title="Document settings" description="The categories documents are filed under, the largest file that can be imported, and the file types nobody can import." />
      {status && <p className="alv-documents__status" role="status">{status}</p>}
      {actionError && <p className="alv-form-field__error" role="alert">{actionError}</p>}
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => { setConflict(null); setRenaming(null); void reload(); }} />}

      <Section title="Categories" intro="A category is renamed or stopped, never deleted, so documents keep the category they were filed under. At least one category stays in use. Clinical documents can be seen only by staff with access to clinical documentation; a new category is clinical until you change it.">
        <table className="alv-documents__table" aria-label="Categories">
          <thead><tr><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Who may see its documents</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td>
                  {renaming?.id === c.id ? (
                    <FormField label={`New name for ${c.name}`} value={renaming.text} onChange={(e) => setRenaming({ id: c.id, text: e.target.value })} />
                  ) : c.name}
                </td>
                <td>{c.isActive ? "In use" : "Not in use"}</td>
                <td>{c.classification === "NonClinical" ? "Non-clinical: all staff who read documents" : "Clinical: staff with clinical access only"}</td>
                <td className="alv-documents__row-actions">
                  {renaming?.id === c.id ? (
                    <>
                      <Button type="button" variant="primary" disabled={busy} onClick={() => void act(async () => { await editCategory(c.id, { name: renaming.text, rowVersion: c.rowVersion }); setRenaming(null); return `Renamed ${c.name}.`; })}>Save name</Button>
                      <Button type="button" onClick={() => setRenaming(null)}>Cancel</Button>
                    </>
                  ) : (
                    <>
                      <Button type="button" aria-label={`Rename ${c.name}`} onClick={() => setRenaming({ id: c.id, text: c.name })}>Rename</Button>
                      <Button type="button" aria-label={c.isActive ? `Stop using ${c.name}` : `Use ${c.name} again`} disabled={busy}
                        onClick={() => void act(async () => { await editCategory(c.id, { isActive: !c.isActive, rowVersion: c.rowVersion }); return c.isActive ? `${c.name} is no longer in use.` : `${c.name} is in use again.`; })}>
                        {c.isActive ? "Stop using" : "Use again"}
                      </Button>
                      {/* ALV-N026 (PD-24): reclassifying is audited on the server and takes effect at once for everyone */}
                      <Button type="button" aria-label={c.classification === "NonClinical" ? `Make ${c.name} clinical` : `Make ${c.name} non-clinical`} disabled={busy}
                        onClick={() => void act(async () => {
                          const next = c.classification === "NonClinical" ? "Clinical" : "NonClinical";
                          await editCategory(c.id, { classification: next, rowVersion: c.rowVersion });
                          return next === "Clinical" ? `${c.name} is now clinical: only staff with clinical access see its documents.` : `${c.name} is now non-clinical: all staff who read documents see them.`;
                        })}>
                        {c.classification === "NonClinical" ? "Make clinical" : "Make non-clinical"}
                      </Button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button type="button" onClick={() => { setFieldErrors({}); setAdding("category"); }} disabled={busy}>Add category</Button>
        <ModalDialog open={adding === "category"} title="Add category" busy={busy} onClose={closeAdding}>
          {adding === "category" && (
            <form className="alv-documents__inline" aria-label="Add category" noValidate onSubmit={(e) => { e.preventDefault(); void saveCategory(); }}>
              <FormField label="New category name" value={newCategory} error={fieldErrors.name} onChange={(e) => setNewCategory(e.target.value)} />
              <Button type="submit" variant="primary" disabled={busy}>Add category</Button>
              <Button type="button" onClick={() => requestCloseActive(closeAdding)} disabled={busy}>Cancel</Button>
            </form>
          )}
        </ModalDialog>
      </Section>

      <Section title="Largest file" intro="Files larger than this are refused before they are stored.">
        <form className="alv-documents__inline" noValidate onSubmit={(e) => { e.preventDefault(); saveLimit(); }}>
          <FormField label="Largest file (MB)" type="number" value={limit} hint={`Between ${minMb} and ${maxMb} MB.`} error={fieldErrors.limit} onChange={(e) => setLimit(e.target.value)} />
          <Button type="submit" variant="primary" disabled={busy}>Save size limit</Button>
        </form>
      </Section>

      <Section title="Forms and consents" intro="Forms and consents are signed in the patient's file and appear in the library as read-only entries. Their wording and versions are managed with the form templates; a signed copy never changes when a template is edited.">
        <p><Link to="/admin/form-templates" className="alv-documents__link">Manage form templates</Link></p>
      </Section>

      <Section title="Blocked file types" intro="Nobody can import these types. The built-in types protect every installation and cannot be unblocked; you can block more.">
        <ul className="alv-documents__types" aria-label="Blocked file types">
          {blocked.map((b) => (
            <li key={b.extension}>
              <span className="alv-documents__type">.{b.extension}</span>
              {b.isBuiltIn ? <span>Locked (built in)</span> : (
                <Button type="button" aria-label={`Unblock .${b.extension}`} disabled={busy} onClick={() => void act(async () => { await removeBlocked(b.extension); return `Unblocked .${b.extension}.`; })}>Unblock</Button>
              )}
            </li>
          ))}
        </ul>
        <Button type="button" onClick={() => { setFieldErrors({}); setAdding("type"); }} disabled={busy}>Block a file type</Button>
        <ModalDialog open={adding === "type"} title="Block a file type" busy={busy} onClose={closeAdding}>
          {adding === "type" && (
            <form className="alv-documents__inline" aria-label="Block a file type" noValidate onSubmit={(e) => { e.preventDefault(); void saveType(); }}>
              <FormField label="File type to block" value={newType} hint="For example swf" error={fieldErrors.extension} onChange={(e) => setNewType(e.target.value)} />
              <Button type="submit" variant="primary" disabled={busy}>Block file type</Button>
              <Button type="button" onClick={() => requestCloseActive(closeAdding)} disabled={busy}>Cancel</Button>
            </form>
          )}
        </ModalDialog>
      </Section>
    </div>
  );
}

function Section({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section className="alv-documents__section" aria-label={title}>
      <h2 className="alv-workspace__section-title">{title}</h2>
      <p className="alv-workspace__note">{intro}</p>
      {children}
    </section>
  );
}
