import { useCallback, useEffect, useState } from "react";
import { Button } from "../../../components/Button";
import { ConcurrencyConflictBanner } from "../../../components/ConcurrencyConflictBanner";
import { SafeLink } from "../../../components/SafeLink";
import { EmptyState, ErrorState, LoadingState } from "../../../components/StatePatterns";
import { useAuth } from "../../../contexts/AuthContext";
import { ApiError, isConcurrencyConflict } from "../../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../../services/authApi";
import { clinicalFieldErrorsOf, isNetworkFailure } from "../../../services/clinicalApi";
import { NOTE_LABELS, createTemplate, listTemplates, setTemplateActive, updateTemplate } from "../../../services/clinicalNotesApi";
import type { NoteTemplate, TemplateInput } from "../../../services/clinicalNotesApi";
import { TemplateForm } from "./TemplateForm";
import { SidePanel } from "../../../components/surface/SidePanel";
import { SurfaceFeedbackProvider } from "../../../components/surface/SurfaceFeedback";
import { JustSavedLabel } from "../../../components/surface/JustSavedLabel";
import { justSavedRowId, useJustSaved } from "../../../components/surface/useJustSaved";
import { useJustSavedNew } from "../../../components/surface/useJustSavedNew";
import { requestCloseActive } from "../../../components/surface/useSurface";
import "../Clinical.css";

type Mode = { kind: "list" } | { kind: "new" } | { kind: "edit"; id: string };
type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; text: string } | { kind: "failed"; text: string };

const sectionsOf = (t: NoteTemplate) => t.sections.map((s) => `${NOTE_LABELS[s.section]}${s.required ? " (required)" : ""}`).join(", ");

/**
 * ALV-005-C01: the clinical note templates - which note sections a note has, which must be written before it can be signed, and optional starter text. They belong to the
 * clinical-documentation domain and are configured with their own permission (ManageClinicalTemplates); everyone who may read clinical documentation can see them. A template
 * is taken out of use, never deleted, and changing one never changes an encounter that already used it. A stale edit shows the shared conflict banner and a reload that
 * refreshes in place, so the form stays mounted.
 */
export function TemplatesPage({ backTo }: { backTo: string | null }) {
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission("ManageClinicalTemplates");
  const [templates, setTemplates] = useState<NoteTemplate[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const justSaved = useJustSaved();
  const fresh = useJustSavedNew((templates ?? []).map((t) => t.id), justSaved.mark);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const list = await listTemplates(true, signal);
    setTemplates(list);
    setConflict(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [refresh]);

  const busy = status.kind === "saving";

  async function run(change: () => Promise<unknown>, savedText: string): Promise<Record<string, string> | null> {
    setStatus({ kind: "saving" });
    try {
      await change();
      await refresh();
      setStatus({ kind: "saved", text: savedText });
      return null;
    } catch (err) {
      if (isConcurrencyConflict(err)) {
        setConflict(err.body);
        setStatus({ kind: "failed", text: "Not saved: someone else changed this template." });
      } else if (isNetworkFailure(err)) setStatus({ kind: "failed", text: "Not saved: the connection dropped. What you typed is still here; try again." });
      else setStatus({ kind: "failed", text: `Not saved: ${err instanceof ApiError ? err.message : "something went wrong."}` });
      return clinicalFieldErrorsOf(err);
    }
  }

  if (failed) return <ErrorState title="Could not load the note templates" description="Check your connection and reload the page." />;
  if (templates === null) return <LoadingState label="Loading the note templates…" />;
  const editing = mode.kind === "edit" ? templates.find((t) => t.id === mode.id) : undefined;
  const toList = () => setMode({ kind: "list" });
  // ALV-N027 S3-11 (A4 P-4): the page's failure line and conflict banner are repeated inside an open panel
  const conflictBanner = conflict
    ? <ConcurrencyConflictBanner problem={conflict} onReload={() => void refresh().then(() => setStatus({ kind: "idle" })).catch(() => setStatus({ kind: "failed", text: "Could not reload. Check your connection and try again." }))} />
    : null;
  const feedback = status.kind === "failed" || conflict ? <>{status.kind === "failed" && <p className="alv-form-field__error" role="alert">{status.text}</p>}{conflictBanner}</> : null;

  return (
    <SurfaceFeedbackProvider value={feedback}>
    <section className="alv-clinical" aria-labelledby="alv-templates-title">
      {backTo && <SafeLink to={backTo} className="alv-workspace__link alv-clinical__back">Back to clinical documentation</SafeLink>}
      <h2 id="alv-templates-title" className="alv-workspace__section-title" tabIndex={-1}>Note templates</h2>
      <p className="alv-clinical__meta">A template names the sections of a note, which of them must be written before the note can be signed, and optional starter text.</p>
      <p className="alv-clinical__status" role="status" aria-live="polite">
        {status.kind === "saving" ? "Saving…" : status.kind === "idle" ? (canConfigure ? "Changes are saved when you save the template." : "You can read the templates but your role cannot change them.") : status.text}
      </p>
      {conflictBanner}

      {canConfigure && mode.kind === "list" && <div className="alv-clinical__start"><Button type="button" variant="primary" onClick={() => setMode({ kind: "new" })} disabled={busy}>New template</Button></div>}

      {/* ALV-N027 S3-11 (Amendment A4 R03, F3c, row 67): a new or changed template is edited in a wide side panel (the form unchanged); the saved one is marked */}
      <SidePanel open={mode.kind === "new"} title="New template" width="wide" busy={busy} onClose={toList} returnFocusTo="alv-templates-title">
        {mode.kind === "new" && (
          <TemplateForm
            busy={busy}
            onCancel={() => requestCloseActive(toList)}
            onSubmit={async (input: TemplateInput) => {
              fresh.arm();
              const refused = await run(() => createTemplate(input), `Template ${input.name.trim()} created.`);
              if (!refused) toList(); else fresh.disarm();
              return refused;
            }}
          />
        )}
      </SidePanel>
      <SidePanel open={mode.kind === "edit" && !!editing} title={editing ? `Change template ${editing.name}` : "Change template"} width="wide" busy={busy} onClose={toList} returnFocusTo="alv-templates-title">
        {mode.kind === "edit" && editing && (
          <TemplateForm
            template={editing}
            busy={busy}
            onCancel={() => requestCloseActive(toList)}
            onSubmit={async (input) => {
              const refused = await run(() => updateTemplate(editing.id, input, editing.rowVersion), `Template ${input.name.trim()} saved.`);
              if (!refused) { toList(); justSaved.mark(editing.id); }
              return refused;
            }}
          />
        )}
      </SidePanel>

      {templates.length === 0 ? (
        <EmptyState title="No note templates yet" description={canConfigure ? "Create one to give notes their sections and starter text." : "A dentist or administrator can create templates."} />
      ) : (
        <ul className="alv-clinical__list">
          {templates.map((t) => (
            <li key={t.id} className="alv-clinical__list-item" id={justSavedRowId(t.id)}>
              <span className="alv-clinical__list-link">{t.name}</span>{justSaved.is(t.id) && <JustSavedLabel />}
              <span className={`alv-clinical__badge alv-clinical__badge--${t.isActive ? "finalized" : "draft"}`}>{t.isActive ? "In use" : "Out of use"}</span>
              <span className="alv-clinical__meta">{sectionsOf(t)}{t.description ? ` · ${t.description}` : ""}</span>
              {canConfigure && mode.kind === "list" && (
                <span className="alv-clinical__row-actions">
                  <Button type="button" onClick={() => setMode({ kind: "edit", id: t.id })} disabled={busy} aria-label={`Change template ${t.name}`}>Change</Button>
                  <Button type="button" onClick={() => void run(() => setTemplateActive(t.id, !t.isActive, t.rowVersion), `Template ${t.name} ${t.isActive ? "taken out of use" : "put back in use"}.`)} disabled={busy} aria-label={`${t.isActive ? "Take out of use" : "Put back in use"}: ${t.name}`}>
                    {t.isActive ? "Take out of use" : "Put back in use"}
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
    </SurfaceFeedbackProvider>
  );
}
