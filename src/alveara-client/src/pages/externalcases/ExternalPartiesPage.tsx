import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { requestOpen } from "../../components/surface/useSurface";
import { setPartyActive, listParties } from "../../services/externalCasesApi";
import type { ExternalParty } from "../../services/externalCasesApi";
import { caseErrorMessage } from "../../services/externalCasesApi";
import { partyKindLabel } from "./externalCaseFormat";
import { PartyPanel } from "./PartyPanel";
import type { PartyPanelMode } from "./PartyPanel";
import "../followups/followups.css";

const JUST_SAVED_MS = 8000;

/**
 * ALV-009-C02: the list of outside parties (referral providers and lab vendors) the practice sends work to. A party is added once per kind and name, edited with the version the screen showed, and made inactive instead of being
 * deleted, so the cases already sent to it keep it and new ones stop offering it. A change by someone else meanwhile is explained and the list reloaded rather than overwritten; a failed load says it could not load.
 *
 * ALV-N027 S3-11 (Amendment A4 R03, F1, rows 62a/62b): Add and Edit open one side panel (PartyPanel) instead of an always-open form and inline row inputs.
 * Make inactive / Make active stays an immediate row action (row 62c, P-10; U-057).
 */
export function ExternalPartiesPage() {
  const [parties, setParties] = useState<ExternalParty[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState<PartyPanelMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    listParties(undefined, true, signal).then((p) => { setParties(p); setFailed(false); }).catch(() => { if (!signal?.aborted) setFailed(true); });
  }, []);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // D-10: the saved row is brought into view and labelled "Just saved" for a few seconds.
  useEffect(() => {
    if (justSaved) document.getElementById(`alv-party-row-${justSaved}`)?.scrollIntoView?.({ block: "nearest" });
  }, [justSaved, parties]);

  function saved(message: string, id: string | null) {
    setPanel(null); setError(null); setStatus(message); load();
    setJustSaved(id);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setJustSaved(null), JUST_SAVED_MS);
  }

  const open = (mode: PartyPanelMode) => requestOpen(() => { setError(null); setStatus(null); setPanel(mode); });
  const reloadAfterStale = () => { setPanel(null); setStatus("Reloaded the list."); load(); };

  async function toggle(p: ExternalParty) {
    setBusy(true); setError(null); setStatus(null);
    try { await setPartyActive(p.id, !p.isActive, p.rowVersion); setStatus(`${p.name} is now ${p.isActive ? "inactive" : "active"}.`); load(); } catch (err) { setError(caseErrorMessage(err)); } finally { setBusy(false); }
  }

  if (failed && parties === null) return <ErrorState title="Could not load the outside parties" description="Check your connection and reload the page." />;
  if (parties === null) return <LoadingState label="Loading the outside parties…" />;

  return (
    <section className="alv-clinical alv-fu" aria-labelledby="alv-parties-title">
      <div className="alv-fu-actions">
        <h1 id="alv-parties-title" tabIndex={-1} className="alv-workspace__section-title">Outside parties</h1>
        <Button type="button" variant="primary" onClick={() => open({ kind: "add" })}>Add outside party</Button>
      </div>
      <p className="alv-clinical__meta">The referral providers and dental laboratories the practice sends work to. A party is never deleted: make it inactive and it stops being offered for new cases while the cases already sent to it keep it.</p>
      <p className="alv-clinical__status" role="status" aria-live="polite">{status ?? ""}</p>
      {error && <p role="alert" className="alv-fu-error">{error}</p>}

      <div className="alv-table-scroll" role="region" aria-label="Outside parties (table)" tabIndex={0}>{/* ALV-N028 G5 (U-058): the five-column table scrolls inside at a phone width, never the page */}
      <table className="alv-fu-table">
        <caption className="alv-fu-sr">Outside parties</caption>
        <thead><tr><th scope="col">Name</th><th scope="col">Kind</th><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
        <tbody>
          {parties.map((p) => (
            <tr key={p.id} id={`alv-party-row-${p.id}`}>
              <td><strong>{p.name}</strong>{justSaved === p.id && <span className="alv-just-saved">Just saved</span>}</td><td>{partyKindLabel(p.kind)}</td><td>{p.contactDetails ?? "None"}</td><td>{p.isActive ? "Active" : "Inactive"}</td>
              <td className="alv-fu-actions">
                <Button type="button" onClick={() => open({ kind: "edit", party: p })} aria-label={`Edit ${p.name}`}>Edit</Button>
                <Button type="button" onClick={() => toggle(p)} disabled={busy} aria-label={`${p.isActive ? "Make inactive" : "Make active"}: ${p.name}`}>{p.isActive ? "Make inactive" : "Make active"}</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {parties.length === 0 && <p>No outside parties yet. Use "Add outside party" to add the first one.</p>}

      {panel && <PartyPanel mode={panel} onClose={() => setPanel(null)} onSaved={saved} onReload={reloadAfterStale} />}
    </section>
  );
}
