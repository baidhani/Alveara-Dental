import { useEffect, useId, useState } from "react";
import { ApiError } from "../../services/authApi";
import { isNetworkFailure } from "../../services/clinicalApi";
import { PERIO_LINK_LABELS, PERIO_LINK_TYPES, linkPerioChart, perioProblemsOf } from "../../services/perioApi";
import { listDiagnoses } from "../../services/diagnosisApi";
import type { Diagnosis } from "../../services/diagnosisApi";
import type { PerioChart } from "../../services/perioApi";
import { displayTooth, toothName } from "../odontogram/toothNumbering";
import type { NumberingSystem } from "../odontogram/toothNumbering";
import { showInstant } from "../../time/practiceTime";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { useDateFormat } from "../../time/dateFormat";

/** What a saved chart records about whole teeth: mobility, furcation, and teeth not charted. Blank means not assessed, in words. */
export function PerioToothRecords({ chart, numbering }: { chart: PerioChart; numbering: NumberingSystem }) {
  const teeth = chart.teeth ?? [];
  if (teeth.length === 0) return null;
  return (
    <div className="alv-perio__arch">
      <table className="alv-perio__table">
        <caption className="alv-perio__sr">Whole-tooth records in this chart</caption>
        <thead><tr><th scope="col">Tooth</th><th scope="col">Mobility (grade)</th><th scope="col">Furcation (grade)</th><th scope="col">Charted</th></tr></thead>
        <tbody>
          {teeth.map((t) => (
            <tr key={t.toothKey}>
              <th scope="row" title={toothName(t.toothKey)}>{displayTooth(t.toothKey, numbering)}</th>
              <td>{t.mobility ?? "not assessed"}</td><td>{t.furcation ?? "not assessed"}</td><td>{t.excluded ? "Not charted" : "Yes"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface LinksProps {
  chart: PerioChart;
  canWrite: boolean;
  /** Called with the chart as the server now holds it, so the list shows the new link at once. */
  onChanged: (chart: PerioChart) => void;
  /** ALV-N027 F5 (row 101): words that tell this chart apart from the others on the page (when, by whom, which of how many); defaults to when and by whom. */
  label?: string;
}

const when = (iso: string) => showInstant(iso);

/**
 * The records a chart is linked to (a diagnosis, treatment plan, encounter or history entry) by reference. A link is added, never edited or removed; adding the same one again changes nothing. The
 * records themselves may not exist yet, so the reference is plain text. A refused or failed link says so and keeps what was typed.
 * ALV-N027 S3-11 (A4 F5, row 101): a link is added in a modal dialog opened by this chart's own "Link…" button, named after the chart. A failure is said once, inside the
 * dialog, and focused; a change makes closing ask first; after a link is added the dialog closes, "Linked." shows beside the chart and focus returns to the button.
 */
export function PerioChartLinks({ chart, canWrite, onChanged, label }: LinksProps) {
  useDateFormat();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const links = chart.links ?? [];
  const name = `Link the chart of ${label ?? `${when(chart.recordedAtUtc)} by ${chart.recordedByName}`}`;
  return (
    <div className="alv-perio__links">
      <h4>Linked records</h4>
      {links.length === 0
        ? <p className="alv-clinical__meta">This chart is not linked to a diagnosis, treatment plan, encounter or history entry.</p>
        : <ul aria-label="Linked records">{links.map((l) => <li key={`${l.linkType}:${l.reference}`}>{PERIO_LINK_LABELS[l.linkType] ?? l.linkType}: <strong>{l.diagnosisId ? (l.diagnosisLabel ?? "a diagnosis of this patient") : l.reference}</strong>{l.linkType === "Diagnosis" && !l.diagnosisId ? <span className="alv-clinical__meta"> (free-text reference, legacy)</span> : null} <span className="alv-clinical__meta">(linked by {l.linkedByName ?? "a staff member"}, {when(l.linkedAtUtc)})</span></li>)}</ul>}
      {canWrite && <button type="button" className="btn btn-outline-secondary" aria-label={name} onClick={() => { setNote(null); setOpen(true); }}>Link…</button>}
      {note && <p className="alv-clinical__meta" role="status">{note}</p>}
      {canWrite && open && <PerioLinkDialog chart={chart} title={name} onClose={() => setOpen(false)} onLinked={(c) => { onChanged(c); setOpen(false); setNote("Linked."); }} />}
    </div>
  );
}

/** The link form, in its dialog. It is mounted only while open, so every opening starts clean (no message from an earlier attempt). */
function PerioLinkDialog({ chart, title, onClose, onLinked }: { chart: PerioChart; title: string; onClose: () => void; onLinked: (chart: PerioChart) => void }) {
  const [type, setType] = useState<string>(PERIO_LINK_TYPES[0]);
  const [reference, setReference] = useState("");
  const [diagnosisId, setDiagnosisId] = useState("");
  const diagnosisFieldId = useId();   // an explicit label, so the select is named "Diagnosis" alone (a wrapping label adds the chosen option to its name)
  const [diagnoses, setDiagnoses] = useState<Diagnosis[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isDiagnosis = type === "Diagnosis";
  const dirty = type !== PERIO_LINK_TYPES[0] || reference !== "" || diagnosisId !== "";
  // ALV-N022 A3 (F-098, D-1 B): a diagnosis link names one of THIS patient's diagnoses (withdrawn ones are not offered); the server and the database refuse any other
  useEffect(() => {
    if (!isDiagnosis || diagnoses !== null) return;
    const controller = new AbortController();
    listDiagnoses(chart.patientId, {}, controller.signal).then((r) => setDiagnoses(r.diagnoses.filter((d) => d.status !== "Withdrawn"))).catch(() => { if (!controller.signal.aborted) setDiagnoses([]); });
    return () => controller.abort();
  }, [isDiagnosis, diagnoses, chart.patientId]);

  async function add() {
    if (busy) return;   // one call per press, however often it is pressed
    setBusy(true);
    setFailure(null);
    let linked: PerioChart;
    try {
      linked = await linkPerioChart(chart.id, type, reference, isDiagnosis ? diagnosisId : undefined);
    } catch (err) {
      const problems = perioProblemsOf(err);
      setFailure(isNetworkFailure(err) ? "Not linked: the connection dropped. What you typed is still here; try again." : problems.length > 0 ? `Not linked: ${problems.map((p) => p.message).join(" ")}` : `Not linked: ${err instanceof ApiError ? err.message : "something went wrong."}`);
      setBusy(false);
      return;
    }
    setBusy(false);
    onLinked(linked);
  }

  return (
    <ModalDialog open title={title} busy={busy} dirty={dirty} onClose={onClose}>
      <FocusFirstError>
        <form className="alv-perio__linkform" aria-label="Link this chart" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          {failure && <p className="alv-perio__fielderror" role="alert">{failure}</p>}
          <label>Link this chart to
            <select value={type} onChange={(e) => setType(e.target.value)} disabled={busy}>{PERIO_LINK_TYPES.map((t) => <option key={t} value={t}>{PERIO_LINK_LABELS[t]}</option>)}</select>
          </label>
          {isDiagnosis ? (
            <>
              <label htmlFor={diagnosisFieldId}>Diagnosis</label>
              <select id={diagnosisFieldId} value={diagnosisId} onChange={(e) => setDiagnosisId(e.target.value)} disabled={busy}>
                <option value="">{diagnoses === null ? "Loading this patient's diagnoses…" : diagnoses.length === 0 ? "This patient has no diagnosis to link" : "Choose a diagnosis"}</option>
                {(diagnoses ?? []).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </>
          ) : (
            <label>Reference
              <input type="text" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} disabled={busy} />
            </label>
          )}
          <div className="alv-clinical__row-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || (isDiagnosis ? diagnosisId === "" : reference.trim() === "")}>Add link</button>
            <button type="button" className="btn btn-outline-secondary" onClick={() => requestCloseActive(onClose)} disabled={busy}>Cancel</button>
          </div>
          {busy && <p className="alv-clinical__meta">Saving…</p>}
        </form>
      </FocusFirstError>
    </ModalDialog>
  );
}
