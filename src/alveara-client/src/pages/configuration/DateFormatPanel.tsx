import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { useNotifications } from "../../components/Notification";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { saveDateFormat } from "../../services/configApi";
import type { PracticeInfo } from "../../services/configApi";
import { DATE_FORMATS, isDateFormat, type DateFormat } from "../../time/dateFormat";

const LABELS: Record<DateFormat, string> = { MDY: "MM/DD/YYYY (for example 03/14/1985)", YMD: "YYYY-MM-DD (for example 1985-03-14)", DMY: "DD/MM/YYYY (for example 14/03/1985)" };
const fromInfo = (info: PracticeInfo): DateFormat => (isDateFormat(info.dateFormat) ? info.dateFormat : "MDY");

/**
 * ALV-N027 slice 8 (PD-37; Amendment 01 A1 and A5): how every screen shows dates, for the whole practice. Printed documents always use "14 Mar 1985" and are
 * not affected. Saved with its own action on the practice row's version (PUT /api/config/practice/date-format); saving the value already set changes nothing.
 * After a successful save the identity is refreshed, so every open screen re-renders in the new format. The parent remounts the panel (key = the practice row
 * version), so the form starts from the saved value. Failure: a stale version shows the shared conflict banner; any other error is shown and nothing changes.
 */
export function DateFormatPanel({ info, onSaved, onReload }: { info: PracticeInfo; onSaved: (info: PracticeInfo) => void; onReload: () => void }) {
  const { notify } = useNotifications();
  const { refresh } = useAuth();
  const [choice, setChoice] = useState<DateFormat>(fromInfo(info));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const dirty = choice !== fromInfo(info);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const saved = await saveDateFormat({ dateFormat: choice, rowVersion: info.rowVersion });
      await refresh();                                   // screens re-render when the identity returns the new format; a failed refresh keeps the old one, so the toast promises only the save (code review R01)
      onSaved(saved);
      notify("success", "Date format saved. Printed documents are unchanged.");
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else setError(err instanceof ApiError ? err.message : "Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="alv-config-panel__form" onSubmit={submit} noValidate aria-label="Date format">
      <h2 className="alv-config-panel__form-title">Date format</h2>
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={onReload} />}
      <fieldset className="alv-config-panel__fields" disabled={saving}>
        <legend className="alv-config-panel__note">How dates appear on every screen, for everyone in the practice. Printed documents always show dates as 14 Mar 1985.</legend>
        {DATE_FORMATS.map((f) => (
          <label key={f} style={{ display: "block" }}>
            <input type="radio" name="practice-date-format" value={f} checked={choice === f} onChange={() => setChoice(f)} />
            {LABELS[f]}
          </label>
        ))}
      </fieldset>
      {error && <p className="alv-form-field__error" role="alert">{error}</p>}
      <div className="alv-config-panel__form-actions">
        <Button type="submit" variant="primary" disabled={!dirty || saving}>Save date format</Button>
        {dirty && <span className="alv-config-panel__dirty">Unsaved changes</span>}
      </div>
    </form>
  );
}
