import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { useNotifications } from "../../components/Notification";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { PAUSED_MESSAGE, reminderSummaryWords, saveReminderSettings } from "../../services/confirmationRemindersApi";
import type { ReminderSettings } from "../../services/confirmationRemindersApi";

type Form = Pick<ReminderSettings, "enabled" | "individualEnabled" | "individualDays" | "summaryEnabled" | "summaryDays">;
const pick = (s: ReminderSettings): Form => ({ enabled: s.enabled, individualEnabled: s.individualEnabled, individualDays: s.individualDays, summaryEnabled: s.summaryEnabled, summaryDays: s.summaryDays });
const clampDays = (v: string) => Math.max(1, Math.min(9, Number.parseInt(v, 10) || 1));

/**
 * ALV-N031 (brief rev2 section 2): whether the practice sends confirmation reminders, and how many business days ahead. The result is stated in words.
 * While the practice calendar is not confirmed the screen says reminders are paused, whatever the switches show (the server sends nothing then).
 * Saved on the practice row's version; a stale version shows the shared conflict banner. The server enforces N >= 1, M >= 1, N + M <= 10.
 */
export function ReminderSettingsPanel({ settings, onSaved, onReload }: { settings: ReminderSettings; onSaved: (s: ReminderSettings) => void; onReload: () => void }) {
  const { notify } = useNotifications();
  const [form, setForm] = useState<Form>(pick(settings));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(pick(settings));
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (form.individualDays + form.summaryDays > 10) { setError("The reminder and summary days together can be at most 10 business days."); return; }
    setSaving(true);
    try {
      const saved = await saveReminderSettings({ ...form, rowVersion: settings.rowVersion });
      onSaved(saved);
      notify("success", "Reminder settings saved.");
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else setError(err instanceof ApiError ? err.message : "Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="alv-config-panel__form" onSubmit={submit} noValidate aria-label="Confirmation reminders">
      <h2 className="alv-config-panel__form-title">Confirmation reminders</h2>
      {settings.paused && <p className="alv-form-field__error" role="status">{PAUSED_MESSAGE}</p>}
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={onReload} />}
      <fieldset className="alv-config-panel__fields" disabled={saving}>
        <legend className="alv-config-panel__note">Front-desk staff are reminded to confirm appointments that are not yet confirmed.</legend>
        <label style={{ display: "block" }}><input type="checkbox" checked={form.enabled} onChange={(e) => set({ enabled: e.target.checked })} />Send confirmation reminders</label>
        <label style={{ display: "block" }}><input type="checkbox" checked={form.individualEnabled} disabled={!form.enabled} onChange={(e) => set({ individualEnabled: e.target.checked })} />Reminder for each unconfirmed appointment</label>
        <label style={{ display: "block" }}>Business days before the appointment{" "}
          <input type="number" min={1} max={9} value={form.individualDays} disabled={!form.enabled} onChange={(e) => set({ individualDays: clampDays(e.target.value) })} /></label>
        <label style={{ display: "block" }}><input type="checkbox" checked={form.summaryEnabled} disabled={!form.enabled} onChange={(e) => set({ summaryEnabled: e.target.checked })} />Summary of the upcoming day</label>
        <label style={{ display: "block" }}>Business days before the reminder{" "}
          <input type="number" min={1} max={9} value={form.summaryDays} disabled={!form.enabled} onChange={(e) => set({ summaryDays: clampDays(e.target.value) })} /></label>
      </fieldset>
      <p className="alv-config-panel__note" aria-live="polite">{reminderSummaryWords(form)}</p>
      {error && <p className="alv-form-field__error" role="alert">{error}</p>}
      <div className="alv-config-panel__form-actions">
        <Button type="submit" variant="primary" disabled={!dirty || saving}>Save reminder settings</Button>
        {dirty && <span className="alv-config-panel__dirty">Unsaved changes</span>}
      </div>
    </form>
  );
}
