import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { CATEGORY_LABELS, listTemplates } from "../../services/formsApi";
import type { TemplateSummary } from "../../services/formsApi";
import "./Forms.css";

/** ALV-N027 F6 (row 60): what the editor page hands back to the list (navigation state): where focus goes, and what to say. */
export interface TemplateListReturn {
  focus: { kind: "row"; id: string } | { kind: "new" };
  notice?: string;
}

const NEW_ID = "alv-template-new";
const rowId = (id: string) => `alv-template-row-${id}`;

/**
 * ALV-N010: form/consent template administration (needs ManageFormTemplates). Lists every template; "New template" and each template open
 * the editor on its own page (ALV-N027 S3-11, A4 R03 F6 row 60: /admin/form-templates/new and /admin/form-templates/:templateId). Editing
 * never changes a version that was already published. Coming back from the editor, the list says what happened and focuses, once it has
 * rendered: the saved (or cancelled) template's row; "New template" after cancelling a new one; the page heading when there is no such row
 * or the list was opened directly.
 */
export function FormTemplatesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const back = (location.state ?? null) as TemplateListReturn | null;
  const [templates, setTemplates] = useState<TemplateSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice] = useState<string | null>(back?.notice ?? null);
  const [pendingFocus, setPendingFocus] = useState<TemplateListReturn["focus"] | null>(back?.focus ?? null);

  const refresh = useCallback(async () => {
    try {
      setTemplates(await listTemplates());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listTemplates(controller.signal)
      .then(setTemplates)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  // the returned-to focus, applied once the list is on screen (no timer); then the navigation state is dropped so a refresh does not repeat it
  useEffect(() => {
    if (!pendingFocus || (templates === null && !failed)) return;
    const target = (pendingFocus.kind === "new" ? document.getElementById(NEW_ID) : document.getElementById(rowId(pendingFocus.id)))
      ?? document.querySelector<HTMLElement>(".alv-page-header__title");
    if (target && target.tagName === "H1" && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target?.focus();
    setPendingFocus(null);
    navigate(".", { replace: true, state: null });
  }, [pendingFocus, templates, failed, navigate]);

  return (
    <>
      <PageHeader title="Form templates" description="Versioned forms and consents. Editing a template publishes a new version; forms already signed keep the version they were signed on." />
      <p className={notice ? "alv-workspace__saved" : "alv-workspace__saved-slot"} role="status">{notice}</p>
      {failed && <ErrorState title="Could not load the form templates" action={<Button onClick={() => void refresh()}>Retry</Button>} />}
      {templates === null && !failed && <LoadingState label="Loading templates…" />}
      {templates !== null && (
        <nav aria-label="Form templates">
          <div style={{ marginBottom: "var(--space-3)" }}>
            <Button id={NEW_ID} variant="primary" onClick={() => navigate("/admin/form-templates/new")}>New template</Button>
          </div>
          {templates.length === 0 ? (
            <EmptyState title="No templates yet" description="Create the first form or consent template." />
          ) : (
            <ul className="alv-template-list">
              {templates.map((t) => (
                <li key={t.id}>
                  <button type="button" id={rowId(t.id)} className="alv-template-list__item" onClick={() => navigate(`/admin/form-templates/${encodeURIComponent(t.id)}`)}>
                    {t.current?.title ?? t.key}
                    <br />
                    <span className="alv-workspace__note">{CATEGORY_LABELS[t.category] ?? t.category} · v{t.current?.versionNumber ?? 0} · {t.isActive ? "Active" : "Inactive"}{t.requiredAtCheckIn ? " · Required at check-in" : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
      )}
    </>
  );
}
