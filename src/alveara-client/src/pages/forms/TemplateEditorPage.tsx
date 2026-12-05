import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { useUnsavedChangesRegistry } from "../../contexts/unsavedChangesStore";
import { ApiError } from "../../services/authApi";
import { getTemplate } from "../../services/formsApi";
import type { TemplateDetail } from "../../services/formsApi";
import { showInstant } from "../../time/practiceTime";
import { TemplateEditor } from "./TemplateEditor";
import type { TemplateSaveKind } from "./TemplateEditor";
import type { TemplateListReturn } from "./FormTemplatesPage";
import "./Forms.css";
import { useDateFormat } from "../../time/dateFormat";

const LIST = "/admin/form-templates";
/** A template's address carries its server id (letters, digits and hyphens); anything else - a path, a query - is not a template and is never sent. */
const TEMPLATE_ID = /^[A-Za-z0-9-]{1,64}$/;

type Load = { kind: "loading" } | { kind: "ready"; detail: TemplateDetail | null } | { kind: "missing" } | { kind: "failed" };

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 60; owner 2026-11-30): the form template editor as its own page - /admin/form-templates/new and
 * /admin/form-templates/:templateId, under the list's ManageFormTemplates guard. A deep link or a refresh loads the template from the server.
 * Create and Publish return to the list, which says what happened and focuses the saved template's row; Cancel returns too (the row, or
 * "New template" for a new one). Unsaved typing is protected by the editor's own unsaved-changes registration (the router guard asks before
 * Cancel, a shell link or Back discards it). Inactivate, Require at check-in and a conflict's Reload stay on this page.
 */
export function TemplateEditorPage() {
  useDateFormat();
  const { templateId } = useParams();
  const creating = templateId === undefined;
  const navigate = useNavigate();
  const unsaved = useUnsavedChangesRegistry();
  const [load, setLoad] = useState<Load>(creating ? { kind: "ready", detail: null } : { kind: "loading" });
  const [notice, setNotice] = useState<string | null>(null);
  // after Create or Publish the editor is removed first; the list is opened only once nothing is left unsaved, so the leave question never asks
  const [leaving, setLeaving] = useState<TemplateListReturn | null>(null);

  const read = useCallback(async (id: string, signal?: AbortSignal) => {
    try {
      setLoad({ kind: "ready", detail: await getTemplate(encodeURIComponent(id), signal) });
    } catch (err) {
      if (signal?.aborted) return;
      setLoad(err instanceof ApiError && (err.status === 404 || err.status === 400) ? { kind: "missing" } : { kind: "failed" });
    }
  }, []);

  useEffect(() => {
    if (creating || !templateId) return;
    if (!TEMPLATE_ID.test(templateId)) { setLoad({ kind: "missing" }); return; }
    const controller = new AbortController();
    setLoad({ kind: "loading" });
    void read(templateId, controller.signal);
    return () => controller.abort();
  }, [creating, templateId, read]);

  useEffect(() => {
    if (leaving && !(unsaved?.anyDirty ?? false)) navigate(LIST, { state: leaving });
  }, [leaving, unsaved?.anyDirty, navigate]);

  function saved(detail: TemplateDetail, message: string | undefined, kind: TemplateSaveKind) {
    if (kind === "saved") { setLeaving({ focus: { kind: "row", id: detail.template.id }, notice: message }); return; }
    setNotice(message ?? null);
    void read(detail.template.id);   // a setting changed or a conflict: show the server's current version here
  }

  const cancel = () => navigate(LIST, { state: { focus: creating ? { kind: "new" } : { kind: "row", id: templateId! } } satisfies TemplateListReturn });
  const detail = load.kind === "ready" ? load.detail : null;
  const title = creating ? "New template" : detail ? `Edit ${detail.template.key}` : "Form template";

  return (
    <>
      <PageHeader title={title} description="Versioned forms and consents. Editing a template publishes a new version; forms already signed keep the version they were signed on." />
      <p><Button type="button" onClick={cancel}>Back to form templates</Button></p>
      {load.kind === "loading" && <LoadingState label="Loading the template…" />}
      {load.kind === "missing" && (
        <ErrorState title="This template is not available" description="It may have been removed, or the address is not a template's address."
          action={<Button type="button" onClick={cancel}>Return to form templates</Button>} />
      )}
      {load.kind === "failed" && <ErrorState title="Could not load the template" action={<Button onClick={() => { if (templateId) { setLoad({ kind: "loading" }); void read(templateId); } }}>Retry</Button>} />}
      {load.kind === "ready" && !leaving && (
        <>
          <p className={notice ? "alv-workspace__saved" : "alv-workspace__saved-slot"} role="status">{notice}</p>
          <TemplateEditor key={detail?.template.id ?? "new"} detail={detail} onSaved={saved} onCancel={cancel} showTitle={false} />
          {detail && (
            <section aria-labelledby="alv-template-versions" style={{ marginTop: "var(--space-5, 24px)" }}>
              <h2 id="alv-template-versions" className="alv-workspace__subtitle">Version history</h2>
              <table className="alv-workspace__table">
                <caption className="alv-workspace__caption">Published versions, newest first. Published versions are never edited.</caption>
                <thead><tr><th scope="col">Version</th><th scope="col">Published</th><th scope="col">Title</th><th scope="col">What changed</th></tr></thead>
                <tbody>
                  {detail.versions.map((v) => (
                    <tr key={v.id}>
                      <td>{v.versionNumber}{v.id === detail.template.current?.id ? " (current)" : ""}</td>
                      <td>{showInstant(v.createdAtUtc)}</td>
                      <td>{v.title}</td>
                      <td>{v.changeNote ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}
