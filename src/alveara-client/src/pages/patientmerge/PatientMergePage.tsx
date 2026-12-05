import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { briefName, getMergeLog, listDismissals, mergeErrorMessage, restoreDismissal, scanDuplicates } from "../../services/patientMergesApi";
import { DismissPairDialog } from "./DismissPairDialog";
import type { Dismissal, DuplicatePair, DuplicateScan, MergeLogEntry, MergeResult, PatientBrief, UnmergePreview, UnmergeResult } from "../../services/patientMergesApi";
import { MergeReview } from "./MergeReview";
import { UnmergeReview } from "./UnmergeReview";
import "../followups/followups.css";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";
import { formatDateOnly } from "../../components/dateOnly";

interface Done { result: MergeResult; source: PatientBrief; survivor: PatientBrief }

/**
 * STORY-017: the administrator's duplicate review. The scan lists pairs of patients who may be the same person, strongest first, each with the reasons in words and a suggested record to keep; choosing one opens the
 * side-by-side review (the administrator decides which record carries on and can swap them). After a merge the page says what happened and links to the record that carries on; the merge log underneath shows every
 * merge with who and when. Nothing here changes a record until the review is confirmed.
 */
export function PatientMergePage() {
  useDateFormat();
  const [scan, setScan] = useState<DuplicateScan | null>(null);
  const [log, setLog] = useState<MergeLogEntry[] | null>(null);
  const [dismissals, setDismissals] = useState<Dismissal[] | null>(null);
  const [dismissing, setDismissing] = useState<DuplicatePair | null>(null);
  /** the pair just dismissed: once the dialog is closed and the pair has left the list, focus goes to the list heading (one time, then cleared) */
  const [focusAfterDismiss, setFocusAfterDismiss] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pair, setPair] = useState<{ sourceId: string; survivorId: string } | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const load = useCallback((signal?: AbortSignal) => {
    Promise.all([scanDuplicates(signal), getMergeLog(signal), listDismissals(signal)]).then(([s, l, d]) => { setScan(s); setLog(l); setDismissals(d); setFailed(false); }).catch(() => { if (!signal?.aborted) setFailed(true); });
  }, []);
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [load]);

  // ALV-N027 F5 row 16 focus correction: runs after React has committed the closed dialog and the removed row (the dialog's own focus restore has already run),
  // so the heading wins deterministically; no timer. Falls back to the page heading if the list heading is not on screen.
  useEffect(() => {
    if (!focusAfterDismiss || dismissing || !scan) return;
    if (scan.pairs.some((x) => `${x.first.id}-${x.second.id}` === focusAfterDismiss)) return;
    (document.getElementById("alv-merge-pairs-title") ?? document.getElementById("alv-merge-page-title"))?.focus();
    setFocusAfterDismiss(null);
  }, [focusAfterDismiss, dismissing, scan]);

  const review = (p: DuplicatePair) => {
    const survivorId = p.suggestedSurvivorId;
    setDone(null);
    setPair({ sourceId: survivorId === p.first.id ? p.second.id : p.first.id, survivorId });
  };

  if (failed && scan === null) return <ErrorState title="Could not load the duplicate review" description="Check your connection and reload the page." />;
  const pairKey = (p: DuplicatePair) => `${p.first.id}-${p.second.id}`;

  // ALV-N027 S3-11 (A4 F5, row 16): the reason is asked in DismissPairDialog; the page only says the outcome
  function dismissed(p: DuplicatePair) {
    // the stored pair leaves the list at once (the reload then confirms the list); its opener goes with it, so focus moves to the list heading
    setScan((s) => (s ? { ...s, pairs: s.pairs.filter((x) => pairKey(x) !== pairKey(p)) } : s));
    setDismissing(null);
    setFocusAfterDismiss(pairKey(p));
    setNotice(`${briefName(p.first)} and ${briefName(p.second)} are no longer suggested.`);
    load();
  }

  async function restore(d: Dismissal) {
    setBusy(true); setError(null); setNotice(null);
    try { await restoreDismissal(d.id); setNotice(`${briefName(d.first)} and ${briefName(d.second)} are suggested again.`); load(); }
    catch (err) { setError(mergeErrorMessage(err)); } finally { setBusy(false); }
  }

  if (scan === null || log === null || dismissals === null) return <LoadingState label="Looking for possible duplicates…" />;

  return (
    <section className="alv-clinical alv-fu" aria-labelledby="alv-merge-page-title">
      <h1 id="alv-merge-page-title" tabIndex={-1} className="alv-workspace__section-title">Duplicate patient records</h1>
      <p className="alv-clinical__meta">Pairs of patients who may be the same person: they share a date of birth and a name, phone number or email. Review a pair to merge the two records. A merged record is never deleted.</p>

      <p className="alv-clinical__status" role="status" aria-live="polite">{notice ?? ""}</p>
      {error && <p role="alert" className="alv-fu-error">{error}</p>}

      {done && (
        <div role="status" className="alv-clinical__status">
          Merged {briefName(done.source)} into {briefName(done.survivor)}. {done.result.moves.reduce((n, m) => n + m.rows, 0)} rows moved{done.result.resolutions.some((r) => r.kind === "Record") ? ", and some records stayed with the retired record" : ""}.{" "}
          <Link to={`/patients/${done.survivor.id}`}>Open the record that carries on</Link>
        </div>
      )}

      {undoing ? (
        <UnmergeReview
          mergeId={undoing}
          onCancel={() => setUndoing(null)}
          onDone={(result: UnmergeResult, preview: UnmergePreview) => { setUndoing(null); setNotice(`Undid the merge of ${briefName(preview.source)} into ${briefName(preview.survivor)}: ${result.rowsMovedBack} rows moved back, and ${briefName(preview.source)} is active again.`); load(); }}
        />
      ) : pair ? (
        <MergeReview
          sourceId={pair.sourceId}
          survivorId={pair.survivorId}
          onSwap={() => setPair({ sourceId: pair.survivorId, survivorId: pair.sourceId })}
          onCancel={() => setPair(null)}
          onMerged={(result, source, survivor) => { setPair(null); setDone({ result, source, survivor }); load(); }}
        />
      ) : (
        <>
          <h2 id="alv-merge-pairs-title" tabIndex={-1}>Possible duplicates{scan.truncated ? " (strongest 200 shown)" : ""}</h2>
          <p className="alv-clinical__meta">Compare a pair to decide whether to merge the records. Nothing is merged until you review and confirm.</p>
          {dismissing && <DismissPairDialog pair={dismissing} returnFocusTo="alv-merge-pairs-title" onClose={() => setDismissing(null)} onDismissed={dismissed} />}
          {scan.pairs.length === 0 ? <p>No possible duplicates found among {scan.patientsConsidered} patients who share a birth date.</p> : (
            <table className="alv-fu-table">
              <caption className="alv-fu-sr">Possible duplicate patient records</caption>
              <thead><tr><th scope="col">Patients</th><th scope="col">Date of birth</th><th scope="col">Why</th><th scope="col">Match</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {scan.pairs.map((p) => (
                  <tr key={pairKey(p)}>
                    <td><strong>{briefName(p.first)}</strong> and <strong>{briefName(p.second)}</strong>{p.sameHousehold && <div className="alv-clinical__meta">Same household: could be twins or relatives.</div>}</td>
                    <td>{formatDateOnly(p.first.dateOfBirth)}</td>
                    <td>{p.reasons.join("; ")}</td>
                    <td>{p.score}%</td>
                    <td className="alv-fu-actions">
                      {/* ALV-N027 U-025 (owner wording 2026-11-30): a neutral "Compare records…" (nothing is merged until the review is confirmed) and "Mark as not duplicates" */}
                      <Button type="button" onClick={() => review(p)} aria-label={`Compare records for ${briefName(p.first)} and ${briefName(p.second)}`}>Compare records…</Button>
                      <Button type="button" disabled={busy} onClick={() => { setDismissing(p); setError(null); setNotice(null); }} aria-label={`Mark ${briefName(p.first)} and ${briefName(p.second)} as not duplicates`}>Mark as not duplicates</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>Dismissed as not a duplicate ({dismissals.length})</h2>
          {dismissals.length === 0 ? <p>No pairs have been dismissed.</p> : (
            <table className="alv-fu-table">
              <caption className="alv-fu-sr">Pairs dismissed as not a duplicate</caption>
              <thead><tr><th scope="col">Patients</th><th scope="col">Why</th><th scope="col">By</th><th scope="col">When</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {dismissals.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{briefName(d.first)}</strong> and <strong>{briefName(d.second)}</strong></td>
                    <td>{d.reason}</td><td>{d.dismissedByName || d.dismissedByUserId}</td><td>{showInstant(d.dismissedAtUtc)}</td>
                    <td className="alv-fu-actions"><Button type="button" disabled={busy} onClick={() => restore(d)} aria-label={`Suggest ${briefName(d.first)} and ${briefName(d.second)} again`}>Suggest again</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>Merge log</h2>
          {log.length === 0 ? <p>No records have been merged yet.</p> : (
            <table className="alv-fu-table">
              <caption className="alv-fu-sr">Merges made</caption>
              <thead><tr><th scope="col">When</th><th scope="col">Merged away</th><th scope="col">Into</th><th scope="col">By</th><th scope="col">Reason</th><th scope="col">Rows moved</th><th scope="col">Stayed behind</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                {log.map((m) => (
                  <tr key={m.mergeId}>
                    <td>{showInstant(m.mergedAtUtc)}</td>
                    <td>{briefName(m.source)}</td>
                    <td><Link to={`/patients/${m.survivor.id}`}>{briefName(m.survivor)}</Link></td>
                    <td>{m.mergedByName || m.mergedByUserId}</td>
                    <td>{m.reason}</td>
                    <td>{m.rowsMoved}</td>
                    <td>{m.recordsLeftBehind}</td>
                    <td>{m.undoneAtUtc ? `Undone ${showInstant(m.undoneAtUtc, "date")} by ${m.undoneByName || "an administrator"}` : "In force"}</td>
                    <td className="alv-fu-actions">{m.canUndo && <Button type="button" onClick={() => { setUndoing(m.mergeId); setNotice(null); setError(null); }} aria-label={`Undo the merge of ${briefName(m.source)} into ${briefName(m.survivor)}`}>Undo</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
