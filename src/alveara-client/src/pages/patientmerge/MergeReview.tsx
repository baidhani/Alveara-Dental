import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { briefName, isStaleMerge, mergeErrorMessage, mergePatients, newMergeKey, previewMerge, REASON_MAX } from "../../services/patientMergesApi";
import type { FieldChoice, MergePreview, MergeResult, PatientBrief } from "../../services/patientMergesApi";
import { fieldLabel, reviewRows } from "./mergeReviewRows";
import type { ReviewRow } from "./mergeReviewRows";
import "./merge.css";
import { useDateFormat } from "../../time/dateFormat";

interface Props {
  sourceId: string;
  survivorId: string;
  onSwap: () => void;
  onCancel: () => void;
  onMerged: (result: MergeResult, source: PatientBrief, survivor: PatientBrief) => void;
}

/**
 * STORY-017: the side-by-side review of one merge. ALV-N027 slice 6 Part D (U-027): one table holds both records and the answer to every field that differs (see mergeReviewRows.ts). The retired record and the one that carries on sit next to each other; every field the two fill in differently needs an answer (keep the surviving record's value or take
 * the retired record's); what would move, what has to stay and anything that stops the merge are shown before anything is changed; the merge needs a reason and an explicit confirmation. A record changed meanwhile is explained
 * and the review reloaded rather than merged over. The retired record is never deleted: it stays in place, marked merged.
 */
export function MergeReview({ sourceId, survivorId, onSwap, onCancel, onMerged }: Props) {
  useDateFormat();
  const [preview, setPreview] = useState<MergePreview | null>(null);
  const [failed, setFailed] = useState(false);
  const [choices, setChoices] = useState<Record<string, FieldChoice>>({});
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [sameAnyway, setSameAnyway] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [key, setKey] = useState(newMergeKey);

  useEffect(() => {
    const controller = new AbortController();
    setPreview(null); setFailed(false); setChoices({}); setConfirmed(false); setSameAnyway(false); setError(null); setStale(false);
    previewMerge(sourceId, survivorId, controller.signal).then(setPreview).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [sourceId, survivorId, attempt]);

  const moving = useMemo(() => preview?.moves.reduce((n, m) => n + m.rows, 0) ?? 0, [preview]);
  const unanswered = preview ? preview.conflicts.filter((c) => !choices[c.field]).length : 0;
  const reasonText = reason.trim();
  const reasonOk = reasonText.length > 0 && reasonText.length <= REASON_MAX;
  const identityOk = !preview || preview.identityConflicts.length === 0 || sameAnyway;
  const ready = !!preview && preview.canMerge && unanswered === 0 && reasonOk && identityOk && confirmed && !busy;

  const choose = (field: string, value: FieldChoice) => { setChoices((c) => ({ ...c, [field]: value })); setKey(newMergeKey()); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || !preview) return;
    setBusy(true); setError(null);
    try {
      const result = await mergePatients({ sourcePatientId: sourceId, survivorPatientId: survivorId, reason: reasonText, sourceRowVersion: preview.sourceRowVersion, survivorRowVersion: preview.survivorRowVersion, fieldChoices: choices, confirmed: true, confirmIdentityDifference: sameAnyway && preview.identityConflicts.length > 0 }, key);
      onMerged(result, preview.source, preview.survivor);
    } catch (err) {
      setError(mergeErrorMessage(err)); setStale(isStaleMerge(err));
    } finally { setBusy(false); }
  }

  if (failed) return <ErrorState title="Could not load the review" description="Check your connection and go back to the list." />;
  if (!preview) return <LoadingState label="Loading the review…" />;

  const { source, survivor } = preview;
  return (
    <form className="alv-fu-form alv-merge" onSubmit={submit} aria-labelledby="alv-merge-title" noValidate>
      <h2 id="alv-merge-title" className="alv-workspace__section-title">Merge {briefName(source)} into {briefName(survivor)}</h2>
      <p className="alv-clinical__meta">The record on the right carries on. The record on the left stays in place, marked merged and inactive, and is never deleted. Everything recorded for it moves to the record that carries on.</p>
      {error && <p role="alert" className="alv-fu-error">{error}</p>}
      {stale && <Button type="button" onClick={() => setAttempt((a) => a + 1)}>Reload the review</Button>}

      {preview.conflicts.length > 0 && <p className="alv-clinical__meta" data-testid="merge-choices-count">Choose a value for each detail that differs ({unanswered} still to answer).</p>}
      <table className="alv-fu-table alv-merge__table">
        <caption className="alv-fu-sr">The two records side by side, with a choice for each detail that differs</caption>
        <colgroup><col className="alv-merge__col-detail" /><col /><col /></colgroup>
        <thead><tr><th scope="col">Detail</th><th scope="col">Merged away (retired)</th><th scope="col">Carries on (kept)</th></tr></thead>
        <tbody>{reviewRows(preview).map((r) => <ReviewTableRow key={r.key} row={r} choice={r.field ? choices[r.field] : undefined} onChoose={choose} />)}</tbody>
      </table>
      <div className="alv-fu-actions"><Button type="button" onClick={onSwap}>Keep the other record instead</Button></div>

      {preview.blockers.length > 0 && (
        <div role="alert" className="alv-fu-error">
          <strong>This merge cannot go ahead yet.</strong>
          <ul>{preview.blockers.map((b) => <li key={b.message}>{b.message}</li>)}</ul>
        </div>
      )}

      {/* ALV-N025 (Q-5cb; owner decision MRG-1): name and date of birth are never merge choices - the retired record keeps its unique name-and-birth-date key */}
      {(briefName(source) !== briefName(survivor) || source.dateOfBirth !== survivor.dateOfBirth) && (
        <p className="alv-workspace__note" data-testid="merge-identity-rule">
          The surviving record keeps its own name and date of birth. If the other record has the correct identity, use "Keep the other record instead" to make it the surviving record.
        </p>
      )}

      {/* U-026: the warning alone is the red alert; the confirmation is an ordinary checkbox on its own line below it */}
      {preview.identityConflicts.length > 0 && (
        <>
          <div role="alert" className="alv-fu-error alv-merge__identity">
            <strong>These records may be different people.</strong> They differ in {preview.identityConflicts.join(" and ")}. Merging two people into one chart is hard to undo.
          </div>
          <label className="alv-merge__confirm alv-merge__identity-confirm"><input type="checkbox" checked={sameAnyway} onChange={(e) => setSameAnyway(e.target.checked)} /> I have checked, and I confirm they are the same person despite these differences.</label>
        </>
      )}

      {preview.autoFills.length > 0 && (
        <p className="alv-clinical__meta">Filled in from the retired record, because the kept record had nothing: {preview.autoFills.map((f) => `${fieldLabel(f.field)} (${f.sourceValue})`).join(", ")}.</p>
      )}

      <h3>What moves</h3>
      <p>{moving} {moving === 1 ? "row moves" : "rows move"} to the record that carries on.</p>
      <details>
        <summary>Show where they are</summary>
        <ul>{preview.moves.filter((m) => m.rows > 0).map((m) => <li key={`${m.table}.${m.column}`}>{m.table}: {m.rows}</li>)}</ul>
      </details>
      {preview.leftBehind.length > 0 && (
        <p className="alv-clinical__meta">{preview.leftBehind.length} {preview.leftBehind.length === 1 ? "record stays" : "records stay"} with the retired record, because the kept record already has its own (or depends on one that does). They remain reachable from the merge log.</p>
      )}

      <div className="alv-form-field">
        <label htmlFor="alv-merge-reason" className="alv-form-field__label">Reason for the merge *</label>
        <input id="alv-merge-reason" className="alv-form-field__input" value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} autoComplete="off" />
      </div>
      <label className="alv-merge__confirm">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        {" "}I have compared the two records. I understand that the retired record stays in place but is marked merged and cannot be edited, and that this cannot be undone from this screen.
      </label>
      <div className="alv-fu-actions">
        <Button type="submit" variant="primary" disabled={!ready}>Merge the records</Button>
        <Button type="button" onClick={onCancel}>Back to the list</Button>
      </div>
      {!ready && !busy && preview.canMerge && <p className="alv-clinical__meta" role="status">{unanswered > 0 ? "Answer every field that differs." : !reasonOk ? "Write the reason." : !identityOk ? "Confirm that these are the same person." : !confirmed ? "Confirm that you have compared the records." : ""}</p>}
    </form>
  );
}

/**
 * One row of the review table. A field that differs is a fieldset named after it (its legend) spanning both record columns, so the two radios keep one group name and the browser's arrow-key
 * movement; the retired record's answer sits under the retired column and the kept record's under the kept column. Nothing is chosen until the user answers (owner decision D4).
 */
function ReviewTableRow({ row, choice, onChoose }: { row: ReviewRow; choice: FieldChoice | undefined; onChoose: (field: string, value: FieldChoice) => void }) {
  if (row.kind === "choice" && row.field) {
    const field = row.field;
    return (
      <tr className="alv-merge__choice-row">
        <th scope="row">{row.label}</th>
        <td colSpan={2}>
          <fieldset className="alv-merge__choice">
            <legend className="alv-fu-sr">{row.label}</legend>
            <label><input type="radio" name={`choice-${field}`} checked={choice === "Source"} onChange={() => onChoose(field, "Source")} /> Take the retired record's: {row.source}</label>
            <label><input type="radio" name={`choice-${field}`} checked={choice === "Survivor"} onChange={() => onChoose(field, "Survivor")} /> Keep the kept record's: {row.survivor}</label>
          </fieldset>
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <th scope="row">{row.label}</th>
      <td>{row.source}</td>
      <td>{row.survivor}{row.kind === "filled" && <span className="alv-merge__filled"> Filled in with the retired record's value.</span>}</td>
    </tr>
  );
}
